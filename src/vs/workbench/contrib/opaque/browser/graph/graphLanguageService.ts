/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type { Language, Node } from '@vscode/tree-sitter-wasm';
import { importAMDNodeModule } from '../../../../../amdX.js';
import { VSBuffer } from '../../../../../base/common/buffer.js';
import { Lazy } from '../../../../../base/common/lazy.js';
import { builtinExtensionsPath, FileAccess } from '../../../../../base/common/network.js';
import { URI } from '../../../../../base/common/uri.js';
import { ITreeSitterLibraryService } from '../../../../../editor/common/services/treeSitter/treeSitterLibraryService.js';
import { IEnvironmentService } from '../../../../../platform/environment/common/environment.js';
import { IFileService } from '../../../../../platform/files/common/files.js';
import { InstantiationType, registerSingleton } from '../../../../../platform/instantiation/common/extensions.js';
import { createDecorator } from '../../../../../platform/instantiation/common/instantiation.js';
import { getModuleLocation } from '../../../../services/treeSitter/browser/treeSitterLibraryService.js';
import { Graph } from '../../common/graph/graph.js';
import { GrammarManifest, grammarFor, LanguageTable, tableFor } from '../../common/graph/languages.js';
import { loadCachedLanguage, readGraph, withTree } from '../../common/graph/reader.js';
import type { ImportWorkerSetup } from './importWorker.js';

export const IGraphLanguageService = createDecorator<IGraphLanguageService>('opaqueGraphLanguageService');

/**
 * Loads the Tree-sitter grammars of the graph view and reads graphs with them.
 */
export interface IGraphLanguageService {
	readonly _serviceBrand: undefined;

	/**
	 * Reads the graph of the function containing `offset`, or of the first function in `source`; undefined when there is none.
	 * Rejects when no grammar for the language loads.
	 */
	readGraph(source: string, languageId: string, fileName: string, offset: number): Promise<Graph | undefined>;

	/**
	 * Parses `source` and runs `use` on the tree's root node and the language's table; undefined when parsing is not possible.
	 * The tree is deleted afterwards, so `use` must finish its work on it. Rejects when no grammar for the language loads.
	 */
	withTree<T>(source: string, languageId: string, fileName: string, use: (root: Node, table: LanguageTable) => T): Promise<T | undefined>;

	/** What a worker needs to load the same Tree-sitter and grammars. */
	workerSetup(): Promise<ImportWorkerSetup>;
}

class GraphLanguageService implements IGraphLanguageService {

	declare readonly _serviceBrand: undefined;

	/** The folders searched for a grammar, in order: VS Code's own Tree-sitter grammars, then the opaque-graph extension's. */
	private readonly _wasmDirs: URI[];

	private readonly _manifest: Lazy<Promise<GrammarManifest>>;

	private readonly _loadedLanguages = new Map<string, Promise<Language>>();

	constructor(
		@ITreeSitterLibraryService private readonly _treeSitterLibraryService: ITreeSitterLibraryService,
		@IFileService private readonly _fileService: IFileService,
		@IEnvironmentService environmentService: IEnvironmentService,
	) {
		const extensionDir = URI.joinPath(FileAccess.asFileUri(builtinExtensionsPath), 'opaque-graph');
		this._wasmDirs = [FileAccess.asFileUri(getModuleLocation(environmentService)), URI.joinPath(extensionDir, 'grammars')];
		this._manifest = new Lazy(async () => {
			const content = await this._fileService.readFile(URI.joinPath(extensionDir, 'grammars.json'));
			return JSON.parse(content.value.toString());
		});
	}

	async readGraph(source: string, languageId: string, fileName: string, offset: number): Promise<Graph | undefined> {
		const { language, table } = await this._language(languageId, fileName);
		const parserClass = await this._treeSitterLibraryService.getParserClass();
		return readGraph(parserClass, source, language, table, offset);
	}

	async withTree<T>(source: string, languageId: string, fileName: string, use: (root: Node, table: LanguageTable) => T): Promise<T | undefined> {
		const { language, table } = await this._language(languageId, fileName);
		const parserClass = await this._treeSitterLibraryService.getParserClass();
		return withTree(parserClass, source, language, root => use(root, table));
	}

	async workerSetup(): Promise<ImportWorkerSetup> {
		const toUrl = (dir: URI): string => FileAccess.uriToBrowserUri(dir).toString(true);
		return { treeSitterDir: toUrl(this._wasmDirs[0]), grammarDirs: this._wasmDirs.map(toUrl), manifest: await this._manifest.value };
	}

	private async _language(languageId: string, fileName: string): Promise<{ language: Language; table: LanguageTable }> {
		const { grammars } = await this._manifest.value;
		const grammar = grammarFor(grammars, languageId, fileName);
		const language = await loadCachedLanguage(this._loadedLanguages, grammar, () => this._loadGrammar(grammar));
		return { language, table: tableFor(grammars, languageId, language, fileName) };
	}

	private async _loadGrammar(grammar: string): Promise<Language> {
		// The library service initializes Tree-sitter, which Language.load needs; the import is the module instance it initialized.
		await this._treeSitterLibraryService.getParserClass();
		const treeSitter = await importAMDNodeModule<typeof import('@vscode/tree-sitter-wasm')>('@vscode/tree-sitter-wasm', 'wasm/tree-sitter.js');
		const grammarWasm = await this._readFirst(`tree-sitter-${grammar}.wasm`);
		return treeSitter.Language.load(grammarWasm.buffer);
	}

	/** Reads the file from the first grammar folder that has it, else from the first folder, so the error names that one. */
	private async _readFirst(fileName: string): Promise<VSBuffer> {
		for (const dir of this._wasmDirs) {
			const candidate = URI.joinPath(dir, fileName);
			if (await this._fileService.exists(candidate)) {
				return (await this._fileService.readFile(candidate)).value;
			}
		}
		return (await this._fileService.readFile(URI.joinPath(this._wasmDirs[0], fileName))).value;
	}
}

registerSingleton(IGraphLanguageService, GraphLanguageService, InstantiationType.Delayed);
