/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { runWhenWindowIdle } from '../../../../../base/browser/dom.js';
import { mainWindow } from '../../../../../base/browser/window.js';
import { timeout } from '../../../../../base/common/async.js';
import { CancellationToken } from '../../../../../base/common/cancellation.js';
import { CancellationError } from '../../../../../base/common/errors.js';
import { Disposable, DisposableStore } from '../../../../../base/common/lifecycle.js';
import { basename, extUri } from '../../../../../base/common/resources.js';
import { URI } from '../../../../../base/common/uri.js';
import { VSBuffer } from '../../../../../base/common/buffer.js';
import { ILanguageService } from '../../../../../editor/common/languages/language.js';
import { IEnvironmentService } from '../../../../../platform/environment/common/environment.js';
import { IFileService } from '../../../../../platform/files/common/files.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { QueryBuilder } from '../../../../services/search/common/queryBuilder.js';
import { ISearchService } from '../../../../services/search/common/search.js';
import { decodeCache, encodeCache, FileEntry, ModuleImport } from '../../common/graph/fileCache.js';
import { Graph } from '../../common/graph/graph.js';
import { ModulePaths } from '../../common/graph/languages.js';
import { FileParts, readFileParts } from '../../common/graph/fileParts.js';
import { readmePurpose } from '../../common/graph/purpose.js';
import { README_NAME, workspaceGraph, workspaceGraphSteps } from '../../common/graph/workspace.js';
import { IWebWorkerService } from '../../../../../platform/webWorker/browser/webWorkerService.js';
import { IGraphLanguageService } from './graphLanguageService.js';
import { ImportWorkers } from './importWorkers.js';

// shortcut: a folder with more files than this is drawn in part, upgrade by listing a sub-folder when it is opened
/** How many files a folder lists at most. */
const MAX_FILES = 100_000;

/** How many files are read between two idle moments of the window. */
const BATCH_SIZE = 20;

/** Files over this many bytes are drawn as boxes without imports. */
const MAX_FILE_SIZE = 1_000_000;

// shortcut: the graph does not redraw when files change, upgrade with a file watcher
/**
 * Reads a workspace folder into a graph: lists its files with the search service, then reads each file's imports
 * and purpose in batches while the window is idle. Files read before keep their entry until their modification time changes.
 */
export class WorkspaceGraphReader extends Disposable {

	private readonly _queryBuilder: QueryBuilder;

	private readonly _entries = new Map<string, FileEntry>();

	private readonly _workers: ImportWorkers;

	/** The cache file of this workspace, read once. */
	private _loading: Promise<void> | undefined;

	/** Whether an entry was added or replaced since the cache file was last written. */
	private _dirty = false;

	constructor(
		@ISearchService private readonly _searchService: ISearchService,
		@IFileService private readonly _fileService: IFileService,
		@ILanguageService private readonly _languageService: ILanguageService,
		@IGraphLanguageService private readonly _graphLanguageService: IGraphLanguageService,
		@IInstantiationService instantiationService: IInstantiationService,
		@IEnvironmentService private readonly _environmentService: IEnvironmentService,
		@IWorkspaceContextService private readonly _workspaceContextService: IWorkspaceContextService,
		@IWebWorkerService webWorkerService: IWebWorkerService,
	) {
		super();
		this._workers = this._register(new ImportWorkers(webWorkerService, () => this._graphLanguageService.workerSetup()));
		this._queryBuilder = instantiationService.createInstance(QueryBuilder);
	}

	/**
	 * Reads the graph of `folder`: one box per file, and a cord for each import that names another file of the folder.
	 * Reading takes minutes on a large folder, so `onListed` first gets the same boxes without any cord.
	 * Rejects with a `CancellationError` when `token` is cancelled before the graph is ready.
	 */
	async read(folder: URI, token: CancellationToken, onListed: (graph: Graph) => void): Promise<Graph> {
		const uris = await this._listFiles(folder, token);

		// Step 1: sort the files into boxes without imports and files to read.
		const files: { path: string; imports: ModuleImport[]; purpose?: string }[] = [];
		const readable: { uri: URI; path: string; languageId: string }[] = [];
		for (const uri of uris) {
			const path = extUri.relativePath(folder, uri);
			if (path === undefined) {
				continue;
			}
			const languageId = this._languageService.guessLanguageIdByFilepathOrFirstLine(uri);
			if (README_NAME.test(basename(uri))) {
				readable.push({ uri, path, languageId: 'plaintext' });
			} else if (languageId === null || languageId === 'plaintext') {
				files.push({ path, imports: [] });
			} else {
				readable.push({ uri, path, languageId });
			}
		}

		onListed(workspaceGraph([...files, ...readable.map(file => ({ path: file.path, imports: [] }))], () => undefined, basename(folder)));

		// Step 2: read the imports of the readable files, a batch at a time, while the window is idle.
		const rulesByPath = new Map<string, ModulePaths>();
		await (this._loading ??= this._load());
		try {
			for (let start = 0; start < readable.length; start += BATCH_SIZE) {
				if (token.isCancellationRequested) {
					throw new CancellationError();
				}
				await this._waitForIdle(token);
				// The files of a batch are read together, since most of the time goes to waiting for the disk.
				const batch = await Promise.all(readable.slice(start, start + BATCH_SIZE).map(async file => {
					// A file deleted or unreadable while the folder is read is a box without imports.
					const entry = await this._entry(file.uri, file.languageId).catch((): FileEntry => ({ mtime: -1, imports: [] }));
					return { file, entry };
				}));
				for (const { file, entry } of batch) {
					files.push({ path: file.path, imports: entry.imports, purpose: entry.purpose });
					if (entry.rules) {
						rulesByPath.set(file.path, entry.rules);
					}
				}
			}
		} finally {
			await this._save();
		}

		// The graph is built in steps, so the window can draw between them.
		const steps = workspaceGraphSteps(files, path => rulesByPath.get(path), basename(folder));
		let step = steps.next();
		while (!step.done) {
			await timeout(0);
			if (token.isCancellationRequested) {
				throw new CancellationError();
			}
			step = steps.next();
		}
		return step.value;
	}

	/** The files of a folder, as the search service lists them. */
	private async _listFiles(folder: URI, token: CancellationToken): Promise<URI[]> {
		const query = this._queryBuilder.file([folder], { maxResults: MAX_FILES });
		const result = await this._searchService.fileSearch(query, token);
		return result.results.map(match => match.resource);
	}

	/** The imports of a file: the cached entry when its modification time is unchanged, else a new read of the file. */
	private async _entry(uri: URI, languageId: string): Promise<FileEntry> {
		const key = uri.toString();
		const stat = await this._fileService.stat(uri);
		const cached = this._entries.get(key);
		if (cached?.mtime === stat.mtime) {
			return cached;
		}
		const entry = stat.size > MAX_FILE_SIZE ? { mtime: stat.mtime, imports: [] } : await this._parse(uri, languageId, stat.mtime);
		this._entries.set(key, entry);
		this._dirty = true;
		return entry;
	}

	/** Where the entries of this workspace are kept on disk. */
	private get _cacheFile(): URI {
		return URI.joinPath(this._environmentService.workspaceStorageHome, this._workspaceContextService.getWorkspace().id, 'opaque-graph-cache.json.gz');
	}

	/** Fills the entries from the cache file. A missing or unreadable file leaves them empty. */
	private async _load(): Promise<void> {
		try {
			const compressed = (await this._fileService.readFile(this._cacheFile)).value.buffer;
			const text = await new Response(new Blob([Uint8Array.from(compressed)]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
			for (const [key, entry] of decodeCache(text)) {
				this._entries.set(key, entry);
			}
		} catch {
			// No cache yet, or an unreadable one: every file is read once.
		}
	}

	/** Writes the entries to the cache file when a read changed them. A write that fails costs only the next open a full read. */
	private async _save(): Promise<void> {
		if (!this._dirty) {
			return;
		}
		this._dirty = false;
		try {
			const compressed = await new Response(new Blob([encodeCache(this._entries)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
			await this._fileService.writeFile(this._cacheFile, VSBuffer.wrap(new Uint8Array(compressed)));
		} catch {
			// The cache is only a speed-up.
		}
	}

	/** Parses a file with its language's grammar. A file whose grammar fails to load or parse has no imports. */
	private async _parse(uri: URI, languageId: string, mtime: number): Promise<FileEntry> {
		const text = (await this._fileService.readFile(uri)).value.toString();
		if (README_NAME.test(basename(uri))) {
			return { mtime, imports: [], purpose: readmePurpose(text) };
		}
		try {
			const parsed = await this._readParts(text, languageId, basename(uri));
			return { mtime, imports: parsed?.imports ?? [], rules: parsed?.rules, purpose: parsed?.purpose };
		} catch {
			return { mtime, imports: [] };
		}
	}

	/** The parts of a file: read by a worker, or on the window thread when the workers do not run. */
	private async _readParts(text: string, languageId: string, fileName: string): Promise<FileParts | undefined> {
		try {
			return await this._workers.read(text, languageId, fileName);
		} catch {
			return this._graphLanguageService.withTree(text, languageId, fileName, readFileParts);
		}
	}

	/** Resolves when the window is idle, or rejects with a `CancellationError` when `token` is cancelled first. */
	private _waitForIdle(token: CancellationToken): Promise<void> {
		return new Promise<void>((resolve, reject) => {
			const store = new DisposableStore();
			store.add(token.onCancellationRequested(() => {
				store.dispose();
				reject(new CancellationError());
			}));
			// The timeout matters: a window that is never idle (hidden, or always drawing) would stall the read.
			store.add(runWhenWindowIdle(mainWindow, () => {
				store.dispose();
				resolve();
			}, 100));
		});
	}
}
