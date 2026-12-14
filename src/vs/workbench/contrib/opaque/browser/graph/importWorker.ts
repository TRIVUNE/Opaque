/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import { IWebWorkerServerRequestHandler } from '../../../../../base/common/worker/webWorker.js';
import { FileParts, readFileParts } from '../../common/graph/fileParts.js';
import { GrammarManifest, grammarFor, tableFor } from '../../common/graph/languages.js';
import { loadCachedLanguage, withTree } from '../../common/graph/reader.js';

/** What a worker needs to find Tree-sitter and the grammars: browser URLs of the folders that hold them. */
export interface ImportWorkerSetup {
	/** The folder of `tree-sitter.js` and `tree-sitter.wasm`. */
	treeSitterDir: string;
	/** The folders searched for a grammar, in order. */
	grammarDirs: string[];
	manifest: GrammarManifest;
}

/** Reads files with Tree-sitter off the window thread. */
export interface IImportWorker {
	$setup(setup: ImportWorkerSetup): Promise<void>;
	/** Parses `text`; undefined when parsing is not possible. Rejects when no grammar for the language loads. */
	$read(text: string, languageId: string, fileName: string): Promise<FileParts | undefined>;
}

export function create(): IWebWorkerServerRequestHandler {
	return new ImportWorker();
}

class ImportWorker implements IWebWorkerServerRequestHandler, IImportWorker {

	_requestHandlerBrand: void = undefined;

	private _setup: ImportWorkerSetup | undefined;
	private _treeSitter: Promise<typeof TreeSitter> | undefined;
	private readonly _languages = new Map<string, Promise<TreeSitter.Language>>();

	async $setup(setup: ImportWorkerSetup): Promise<void> {
		this._setup = setup;
		await this._loadTreeSitter();
	}

	async $read(text: string, languageId: string, fileName: string): Promise<FileParts | undefined> {
		const setup = this._setup;
		if (!setup) {
			throw new Error('The import worker has no setup.');
		}
		const treeSitter = await this._loadTreeSitter();
		const grammar = grammarFor(setup.manifest.grammars, languageId, fileName);
		const language = await loadCachedLanguage(this._languages, grammar, async () => treeSitter.Language.load(await this._readGrammar(`tree-sitter-${grammar}.wasm`)));
		const table = tableFor(setup.manifest.grammars, languageId, language, fileName);
		return withTree(treeSitter.Parser, text, language, root => readFileParts(root, table));
	}

	private _loadTreeSitter(): Promise<typeof TreeSitter> {
		return this._treeSitter ??= (async () => {
			const dir = this._setup!.treeSitterDir;
			// tree-sitter.js finds its own address through `document.currentScript`, which a worker does not have.
			const scope = globalThis as { document?: unknown; Parser?: typeof TreeSitter };
			scope.document = { currentScript: { src: `${dir}/tree-sitter.js` } };
			try {
				await import(`${dir}/tree-sitter.js`);
			} finally {
				delete scope.document;
			}
			// The script is a UMD module that, loaded as a module, puts its exports on the global scope.
			const treeSitter = scope.Parser!;
			await treeSitter.Parser.init({ locateFile: () => `${dir}/tree-sitter.wasm` });
			return treeSitter;
		})();
	}

	/** The bytes of the grammar file from the first folder that has it. */
	private async _readGrammar(fileName: string): Promise<Uint8Array> {
		for (const dir of this._setup!.grammarDirs) {
			const response = await fetch(`${dir}/${fileName}`);
			if (response.ok) {
				return new Uint8Array(await response.arrayBuffer());
			}
		}
		throw new Error(`No grammar file ${fileName}.`);
	}
}
