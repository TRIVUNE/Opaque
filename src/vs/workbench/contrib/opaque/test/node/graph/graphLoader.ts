/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/** What the browser's graph language service does, with `fs`, for the tests: load grammars and read graphs with them. */

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from '../../../../../../base/common/path.js';
import { FileAccess } from '../../../../../../base/common/network.js';
import type { Graph } from '../../../common/graph/graph.js';
import { grammarFor as manifestGrammarFor, tableFor as manifestTableFor, type GrammarManifest, type LanguageTable } from '../../../common/graph/languages.js';
import { loadCachedLanguage, readGraph as parserReadGraph, withTree as parserWithTree } from '../../../common/graph/reader.js';

/** extensions/opaque-graph/grammars.json; the tests and the coverage scripts run from the repository root. */
export const manifest: GrammarManifest = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'extensions/opaque-graph/grammars.json'), 'utf8'));

let parserClass: typeof TreeSitter.Parser | undefined;

let parserInitialization: Promise<void> | undefined;

const loadedLanguages = new Map<string, Promise<TreeSitter.Language>>();

/**
 * Initializes the Tree-sitter parser once and loads a grammar from the first folder in `wasmDirs` that has it.
 * Parser.init and Language.load mutate process-global WASM state, so both are cached by grammar.
 */
export function loadLanguage(wasmDirs: string[], grammar: string): Promise<TreeSitter.Language> {
	return loadCachedLanguage(loadedLanguages, grammar, () => loadGrammar(wasmDirs, grammar));
}

async function loadGrammar(wasmDirs: string[], grammar: string): Promise<TreeSitter.Language> {
	const { default: TreeSitterRuntime } = await import('@vscode/tree-sitter-wasm');
	parserClass ??= TreeSitterRuntime.Parser;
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

/** The common readGraph with the parser loaded here; undefined before the first grammar loads. */
export function readGraph(source: string, language: TreeSitter.Language, table: LanguageTable, offset: number): Graph | undefined {
	return parserClass ? parserReadGraph(parserClass, source, language, table, offset) : undefined;
}

/** The common withTree with the parser loaded here; undefined before the first grammar loads. */
export function withTree<T>(source: string, language: TreeSitter.Language, use: (root: TreeSitter.Node) => T): T | undefined {
	return parserClass ? parserWithTree(parserClass, source, language, use) : undefined;
}

/** The common grammarFor with grammars.json. */
export function grammarFor(languageId: string, fileName?: string): string {
	return manifestGrammarFor(manifest.grammars, languageId, fileName);
}

/** The common tableFor with grammars.json. */
export function tableFor(languageId: string, language: TreeSitter.Language, fileName?: string): LanguageTable {
	return manifestTableFor(manifest.grammars, languageId, language, fileName);
}

/**
 * Runs a compiled script of this folder in its own Node process with --liftoff-only and returns what it prints.
 * V8 flags cannot change once a process has started, and optimizing the huge lexers of many grammars in one process runs V8 out of memory.
 */
export function runLiftoffOnly(script: string): string {
	const scriptPath = FileAccess.asFileUri(`vs/workbench/contrib/opaque/test/node/graph/${script}`).fsPath;
	return execFileSync(process.execPath, ['--liftoff-only', scriptPath], { encoding: 'utf8', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
}
