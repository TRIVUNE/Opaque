/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Graph } from './graph.ts';
import type { LanguageTable } from './languages.ts';
import { buildGraph } from './reader/functionGraph.ts';

let parserConstructor: typeof TreeSitter.Parser | undefined;

let parserInitialization: Promise<void> | undefined;

const loadedLanguages = new Map<string, Promise<TreeSitter.Language>>();

/**
 * Initializes the Tree-sitter parser once and loads a grammar from the first folder in `wasmDirs` that has it.
 * Parser.init and Language.load mutate process-global WASM state, so both are cached by grammar.
 */
export async function loadLanguage(wasmDirs: string[], grammar: string): Promise<TreeSitter.Language> {
	const cached = loadedLanguages.get(grammar);
	if (cached) {
		return cached;
	}
	const loading = loadGrammar(wasmDirs, grammar);
	loadedLanguages.set(grammar, loading);
	// A failed load is not cached, so a grammar fetched later still loads.
	loading.catch(() => loadedLanguages.delete(grammar));
	return loading;
}

async function loadGrammar(wasmDirs: string[], grammar: string): Promise<TreeSitter.Language> {
	const { default: TreeSitterRuntime } = await import('@vscode/tree-sitter-wasm');
	parserConstructor ??= TreeSitterRuntime.Parser;
	parserInitialization ??= TreeSitterRuntime.Parser.init({
		locateFile: () => path.join(wasmDirs[0], 'tree-sitter.wasm')
	});
	await parserInitialization;
	const grammarPath = await resolveGrammarPath(wasmDirs, grammar);
	const grammarWasm = await fs.promises.readFile(grammarPath);
	return TreeSitterRuntime.Language.load(new Uint8Array(grammarWasm.buffer, grammarWasm.byteOffset, grammarWasm.byteLength));
}

async function resolveGrammarPath(wasmDirs: string[], grammar: string): Promise<string> {
	for (const dir of wasmDirs) {
		const candidate = path.join(dir, `tree-sitter-${grammar}.wasm`);
		try {
			await fs.promises.access(candidate);
			return candidate;
		} catch {
			// try next folder
		}
	}
	return path.join(wasmDirs[0], `tree-sitter-${grammar}.wasm`);
}

/**
 * Reads the graph of the function containing `offset`, or of the first function in the file.
 * `offset` is not inside any function when it is before the first one or between functions.
 */
export function readGraph(source: string, language: TreeSitter.Language, table: LanguageTable, offset: number): Graph | undefined {
	if (!parserConstructor) {
		return undefined;
	}
	const parser = new parserConstructor();
	try {
		parser.setLanguage(language);
		const tree = parser.parse(source);
		if (!tree) {
			return undefined;
		}
		return buildGraph(tree.rootNode, table, offset);
	} finally {
		parser.delete();
	}
}

/**
 * Parses `source` and runs `use` on the tree's root node; undefined when parsing is not possible.
 * The parser and the tree are deleted afterwards, so `use` must finish its work on the tree.
 */
export function withTree<T>(source: string, language: TreeSitter.Language, use: (root: TreeSitter.Node) => T): T | undefined {
	if (!parserConstructor) {
		return undefined;
	}
	const parser = new parserConstructor();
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
