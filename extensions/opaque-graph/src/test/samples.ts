/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/** What the coverage levers (coverage.ts, editCoverage.ts) share: loading the `mix` sample of a language, and reading its graph. */

import * as fs from 'node:fs';
import * as path from 'node:path';
import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import manifest from '../../grammars.json' with { type: 'json' };
import type { TextEdit } from '../edit.ts';
import type { Box, Graph } from '../graph.ts';
import { grammarFor, tableFor, type LanguageTable } from '../languages.ts';
import { loadLanguage, readGraph, withTree } from '../reader.ts';

const wasmDirs = [path.resolve('node_modules/@vscode/tree-sitter-wasm/wasm'), path.resolve('extensions/opaque-graph/grammars')];
export const samplesDir = path.join(import.meta.dirname, 'fixtures/coverage-samples');

/** One sample file, loaded: its grammar name, text, language, table, and whether the text parses without error. */
export interface Sample {
	grammar: string;
	source: string;
	language: TreeSitter.Language;
	table: LanguageTable;
	parses: boolean;
}

/** The sample files, sorted by name. */
export function sampleFiles(): string[] {
	return fs.readdirSync(samplesDir).filter(file => file !== 'expected.json').sort();
}

export async function loadSample(file: string): Promise<Sample> {
	const grammar = file.split('.')[0];
	const entry = manifest.grammars.find(candidate => candidate.name === grammar);
	if (!entry) {
		throw new Error(`coverage-samples/${file}: no grammar '${grammar}' in grammars.json`);
	}
	const source = fs.readFileSync(path.join(samplesDir, file), 'utf8').replace(/\r\n/g, '\n');
	// The language id a VS Code language extension would give the file; the hand-written table wins when there is one.
	const languageId = entry.languageIds[0] ?? grammar;
	const language = await loadLanguage(wasmDirs, grammarFor(languageId, file));
	const table = tableFor(languageId, language, file);
	const parses = withTree(source, language, root => !root.hasError) ?? false;
	return { grammar, source, language, table, parses };
}

/** The graph of `mix` in `text`, with the cursor where a user starts reading: on the first statement, which names `sum`. */
export function readMix(text: string, language: TreeSitter.Language, table: LanguageTable): Graph | undefined {
	return readGraph(text, language, table, Math.max(0, text.search(/sum/i)));
}

/** Applies edits that do not overlap, from the last to the first so earlier offsets stay valid. */
export function applyEdits(source: string, edits: TextEdit[]): string {
	let result = source;
	for (const edit of edits.toSorted((first, second) => second.start - first.start)) {
		result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
	}
	return result;
}

/** A box that a fact may describe, with where it sits. */
export interface Candidate {
	box: Box;
	isParameters: boolean;
	isLast: boolean;
}

export function collectCandidates(graph: Graph, isFunction: boolean): Candidate[] {
	return graph.boxes.flatMap((box, index) => index === 0 && !isFunction ? [] : [
		{ box, isParameters: isFunction && index === 0, isLast: index === graph.boxes.length - 1 },
		...(box.branches ?? []).flatMap(branch => collectCandidates(branch.graph, false)),
	]);
}

function variable(name: string): string {
	return name.replace(/^[$@%&*]+/, '').toLowerCase();
}

/** Whether `names` include all of `wanted`, whatever the language's case and sigils: `Sum`, `$sum` and `@sum` all match `sum`. */
export function includesAll(names: string[], wanted: string[]): boolean {
	const present = names.map(variable);
	return wanted.every(name => present.includes(variable(name)));
}
