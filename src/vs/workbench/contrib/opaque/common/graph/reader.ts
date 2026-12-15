/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { Graph } from './graph.js';
import type { LanguageTable } from './languages.js';
import { buildGraph } from './reader/functionGraph.js';
import { buildScriptGraph } from './reader/scriptGraph.js';

/**
 * Returns the load of `grammar` cached in `loadedLanguages`, else starts `load` and caches it.
 * Language.load mutates process-global WASM state, so each grammar loads once.
 */
export function loadCachedLanguage(loadedLanguages: Map<string, Promise<TreeSitter.Language>>, grammar: string, load: () => Promise<TreeSitter.Language>): Promise<TreeSitter.Language> {
	const cached = loadedLanguages.get(grammar);
	if (cached) {
		return cached;
	}
	const loading = load();
	loadedLanguages.set(grammar, loading);
	// A failed load is not cached, so a grammar fetched later still loads.
	loading.catch(() => loadedLanguages.delete(grammar));
	return loading;
}

/**
 * Reads the graph of the function containing `offset`, or of the first function in the file.
 * `offset` is not inside any function when it is before the first one or between functions.
 */
export function readGraph(parserClass: typeof TreeSitter.Parser, source: string, language: TreeSitter.Language, table: LanguageTable, offset: number): Graph | undefined {
	// The graph is plain data, so the tree can be deleted once it is built.
	return withTree(parserClass, source, language, root => buildScriptGraph(root, table, offset) ?? buildGraph(root, table, offset));
}

/**
 * Parses `source` and runs `use` on the tree's root node; undefined when parsing is not possible.
 * The parser and the tree are deleted afterwards, so `use` must finish its work on the tree.
 */
export function withTree<T>(parserClass: typeof TreeSitter.Parser, source: string, language: TreeSitter.Language, use: (root: TreeSitter.Node) => T): T | undefined {
	const parser = new parserClass();
	try {
		parser.setLanguage(language);
		const tree = parser.parse(source);
		if (!tree) {
			return undefined;
		}
		try {
			return use(tree.rootNode);
		} finally {
			tree.delete();
		}
	} finally {
		parser.delete();
	}
}
