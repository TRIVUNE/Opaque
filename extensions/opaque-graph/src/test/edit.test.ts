/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import { addArgument, deleteBox, insertCall, removeArgument, renameInlet, type TextEdit } from '../edit.ts';
import type { Box, Graph } from '../graph.ts';
import type { LanguageTable } from '../languages.ts';
import { languages } from '../languages.ts';
import { loadLanguage, readGraph, withTree } from '../reader.ts';

const vsCodeWasmDir = path.resolve('node_modules/@vscode/tree-sitter-wasm/wasm');
const grammarsDir = path.resolve('extensions/opaque-graph/grammars');
const wasmDirs = [vsCodeWasmDir, grammarsDir];

const typescriptSource = `function mix(input: number[], gain: number) {
	const sum = total(input);
	const y = scale(sum, 2);
	return y;
}`;

const pythonSource = `def mix(input, gain):
    sum = total(input)
    y = scale(sum, 2)
    return y`;

const haskellSource = `mix input gain = f y
  where
    y = scale input gain`;

/** Applies edits that do not overlap, from the last to the first so earlier offsets stay valid. */
function applyEdits(source: string, edits: TextEdit[]): string {
	let result = source;
	for (const edit of edits.toSorted((first, second) => second.start - first.start)) {
		result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
	}
	return result;
}

function findBox(graph: Graph, label: string): Box | undefined {
	for (const box of graph.boxes) {
		if (box.label === label) {
			return box;
		}
		for (const branch of box.branches ?? []) {
			const found = findBox(branch.graph, label);
			if (found) {
				return found;
			}
		}
	}
	return undefined;
}

async function readTestGraph(source: string, languageId: string, table: LanguageTable): Promise<{ language: TreeSitter.Language; graph: Graph }> {
	const language = await loadLanguage(wasmDirs, languageId);
	const graph = readGraph(source, language, table, 0);
	assert.ok(graph);
	return { language, graph };
}

test('renames an inlet in a call argument', async () => {
	const { language, graph } = await readTestGraph(typescriptSource, 'typescript', languages.typescript);
	const box = findBox(graph, 'scale');
	assert.ok(box);

	const edits = withTree(typescriptSource, language, root => renameInlet(root, languages.typescript, box, 'sum', 'gain')) ?? [];
	assert.deepStrictEqual(applyEdits(typescriptSource, edits), `function mix(input: number[], gain: number) {
	const sum = total(input);
	const y = scale(gain, 2);
	return y;
}`);
});

test('adds a last argument to a call', async () => {
	const { language, graph } = await readTestGraph(typescriptSource, 'typescript', languages.typescript);
	const box = findBox(graph, 'total');
	assert.ok(box);

	const edits = withTree(typescriptSource, language, root => addArgument(root, languages.typescript, box, 'gain')) ?? [];
	assert.deepStrictEqual(applyEdits(typescriptSource, edits), `function mix(input: number[], gain: number) {
	const sum = total(input, gain);
	const y = scale(sum, 2);
	return y;
}`);
});

test('removes a first argument with the separator after it', async () => {
	const { language, graph } = await readTestGraph(typescriptSource, 'typescript', languages.typescript);
	const box = findBox(graph, 'scale');
	assert.ok(box);

	const edits = withTree(typescriptSource, language, root => removeArgument(root, languages.typescript, box, 'sum')) ?? [];
	assert.deepStrictEqual(applyEdits(typescriptSource, edits), `function mix(input: number[], gain: number) {
	const sum = total(input);
	const y = scale(2);
	return y;
}`);
});

test('deletes a box that is the whole statement of its line', async () => {
	const source = `function mix(input: number[], gain: number) {
	const sum = total(input);
	scale(sum, 2);
	return y;
}`;
	const { language, graph } = await readTestGraph(source, 'typescript', languages.typescript);
	const box = findBox(graph, 'scale');
	assert.ok(box);

	assert.deepStrictEqual(applyEdits(source, withTree(source, language, root => deleteBox(source, root, languages.typescript, box)) ?? []), `function mix(input: number[], gain: number) {
	const sum = total(input);
	return y;
}`);
});

test('deletes the whole statement whose value is the box, and refuses a call inside another call', async () => {
	const { language, graph } = await readTestGraph(typescriptSource, 'typescript', languages.typescript);
	const box = findBox(graph, 'scale');
	assert.ok(box);
	const nestedSource = `function mix(input: number[]) {
	print(total(input));
}`;
	const nested = await readTestGraph(nestedSource, 'typescript', languages.typescript);
	const inner = findBox(nested.graph, 'total');
	assert.ok(inner);

	assert.deepStrictEqual([
		applyEdits(typescriptSource, withTree(typescriptSource, language, root => deleteBox(typescriptSource, root, languages.typescript, box)) ?? []),
		withTree(nestedSource, language, root => deleteBox(nestedSource, root, languages.typescript, inner)),
	], [`function mix(input: number[], gain: number) {
	const sum = total(input);
	return y;
}`, undefined]);
});

test('inserts a call as a new line with a copied write shape', async () => {
	const { language, graph } = await readTestGraph(typescriptSource, 'typescript', languages.typescript);
	const after = findBox(graph, 'total');
	assert.ok(after);

	const edits = withTree(typescriptSource, language, root => insertCall(typescriptSource, root, languages.typescript, after, undefined, 'clamp', ['sum'], 'z')) ?? [];
	assert.deepStrictEqual(applyEdits(typescriptSource, edits), `function mix(input: number[], gain: number) {
	const sum = total(input);
	const z = clamp(sum);
	const y = scale(sum, 2);
	return y;
}`);
});

test('inserts a call before the first statement for the parameters box', async () => {
	const { language, graph } = await readTestGraph(typescriptSource, 'typescript', languages.typescript);
	const parameters = findBox(graph, 'in');
	const firstStatement = findBox(graph, 'total');
	assert.ok(parameters);
	assert.ok(firstStatement);

	const edits = withTree(typescriptSource, language, root => insertCall(typescriptSource, root, languages.typescript, parameters, firstStatement, 'clamp', ['sum'], 'z')) ?? [];
	assert.deepStrictEqual(applyEdits(typescriptSource, edits), `function mix(input: number[], gain: number) {
	const z = clamp(sum);
	const sum = total(input);
	const y = scale(sum, 2);
	return y;
}`);
});

test('inserts a Python call as a new line with a copied write shape', async () => {
	const { language, graph } = await readTestGraph(pythonSource, 'python', languages.python);
	const after = findBox(graph, 'total');
	assert.ok(after);

	const edits = withTree(pythonSource, language, root => insertCall(pythonSource, root, languages.python, after, undefined, 'clamp', ['sum'], 'z')) ?? [];
	assert.deepStrictEqual(applyEdits(pythonSource, edits), `def mix(input, gain):
    sum = total(input)
    z = clamp(sum)
    y = scale(sum, 2)
    return y`);
});

test('adds a last argument to a space-separated call', async () => {
	const { language, graph } = await readTestGraph(haskellSource, 'haskell', languages.haskell);
	const box = findBox(graph, 'scale');
	assert.ok(box);

	const edits = withTree(haskellSource, language, root => addArgument(root, languages.haskell, box, '1')) ?? [];
	assert.deepStrictEqual(applyEdits(haskellSource, edits), `mix input gain = f y
  where
    y = scale input gain 1`);
});

test('removes a space-separated argument with the space before it', async () => {
	const { language, graph } = await readTestGraph(haskellSource, 'haskell', languages.haskell);
	const box = findBox(graph, 'scale');
	assert.ok(box);

	const edits = withTree(haskellSource, language, root => removeArgument(root, languages.haskell, box, 'input')) ?? [];
	assert.deepStrictEqual(applyEdits(haskellSource, edits), `mix input gain = f y
  where
    y = scale gain`);
});

test('copies a plain assignment, not a compound one, for the new statement', async () => {
	const source = `function mix(input: number[], gain: number) {
	gain += 1;
	const sum = total(input);
}`;
	const { language, graph } = await readTestGraph(source, 'typescript', languages.typescript);
	const after = findBox(graph, 'total');
	assert.ok(after);

	const edits = withTree(source, language, root => insertCall(source, root, languages.typescript, after, undefined, 'clamp', ['sum'], 'z')) ?? [];
	assert.deepStrictEqual(applyEdits(source, edits), `function mix(input: number[], gain: number) {
	gain += 1;
	const sum = total(input);
	const z = clamp(sum);
}`);
});
