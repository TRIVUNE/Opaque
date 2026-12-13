/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { runWhenWindowIdle } from '../../../../../base/browser/dom.js';
import { mainWindow } from '../../../../../base/browser/window.js';
import { CancellationToken } from '../../../../../base/common/cancellation.js';
import { CancellationError } from '../../../../../base/common/errors.js';
import { Disposable, DisposableStore } from '../../../../../base/common/lifecycle.js';
import { basename, extUri } from '../../../../../base/common/resources.js';
import { URI } from '../../../../../base/common/uri.js';
import { ILanguageService } from '../../../../../editor/common/languages/language.js';
import { IFileService } from '../../../../../platform/files/common/files.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { QueryBuilder } from '../../../../services/search/common/queryBuilder.js';
import { ISearchService } from '../../../../services/search/common/search.js';
import { Graph } from '../../common/graph/graph.js';
import { ImportRef, readImports } from '../../common/graph/imports.js';
import { ModulePaths } from '../../common/graph/languages.js';
import { filePurpose, readmePurpose } from '../../common/graph/purpose.js';
import { README_NAME, workspaceGraph } from '../../common/graph/workspace.js';
import { IGraphLanguageService } from './graphLanguageService.js';

// shortcut: a folder with more files than this is drawn in part, upgrade by listing a sub-folder when it is opened
/** How many files a folder lists at most. */
const MAX_FILES = 100_000;

/** How many files are read between two idle moments of the window. */
const BATCH_SIZE = 20;

/** Files over this many bytes are drawn as boxes without imports. */
const MAX_FILE_SIZE = 1_000_000;

/** What the reader keeps of one file: its imports, its module rules when its language has them, and its purpose. */
interface FileEntry {
	mtime: number;
	imports: ImportRef[];
	rules?: ModulePaths;
	purpose?: string;
}

// shortcut: the graph does not redraw when files change, upgrade with a file watcher
/**
 * Reads a workspace folder into a graph: lists its files with the search service, then reads each file's imports
 * and purpose in batches while the window is idle. Files read before keep their entry until their modification time changes.
 */
export class WorkspaceGraphReader extends Disposable {

	private readonly _queryBuilder: QueryBuilder;

	private readonly _entries = new Map<string, FileEntry>();

	constructor(
		@ISearchService private readonly _searchService: ISearchService,
		@IFileService private readonly _fileService: IFileService,
		@ILanguageService private readonly _languageService: ILanguageService,
		@IGraphLanguageService private readonly _graphLanguageService: IGraphLanguageService,
		@IInstantiationService instantiationService: IInstantiationService,
	) {
		super();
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
		const files: { path: string; imports: ImportRef[]; purpose?: string }[] = [];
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

		return workspaceGraph(files, path => rulesByPath.get(path), basename(folder));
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
		return entry;
	}

	/** Parses a file with its language's grammar. A file whose grammar fails to load or parse has no imports. */
	private async _parse(uri: URI, languageId: string, mtime: number): Promise<FileEntry> {
		const text = (await this._fileService.readFile(uri)).value.toString();
		if (README_NAME.test(basename(uri))) {
			return { mtime, imports: [], purpose: readmePurpose(text) };
		}
		try {
			const parsed = await this._graphLanguageService.withTree(text, languageId, basename(uri), (root, table) => ({
				imports: readImports(root, table),
				rules: table.modulePaths,
				purpose: filePurpose(root),
			}));
			return { mtime, imports: parsed?.imports ?? [], rules: parsed?.rules, purpose: parsed?.purpose };
		} catch {
			return { mtime, imports: [] };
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
