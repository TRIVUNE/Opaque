/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import type { Graph } from '../graph.ts';
import { languages } from '../languages.ts';
import { loadLanguage, readGraph } from '../reader.ts';

const wasmDir = path.resolve('node_modules/@vscode/tree-sitter-wasm/wasm');

const withoutRanges = (graph: Graph) => ({
	name: graph.name,
	boxes: graph.boxes.map(box => ({ id: box.id, label: box.label, inlets: box.inlets, outlets: box.outlets })),
	cords: graph.cords,
});

test('reads the same graph from TypeScript and Python', async () => {
	const typescriptSource = `function checkout(cartId: string) {
	const items = loadItems(cartId);
	const sum = total(items, 0.2);
	return render(sum);
}`;
	const pythonSource = `def checkout(cartId):
	items = loadItems(cartId)
	sum = total(items, 0.2)
	return render(sum)`;
	const expected = {
		name: 'checkout',
		boxes: [
			{ id: 0, label: 'in', inlets: [], outlets: ['cartId'] },
			{ id: 1, label: 'loadItems', inlets: ['cartId'], outlets: ['items'] },
			{ id: 2, label: 'total', inlets: ['items'], outlets: ['sum'] },
			{ id: 3, label: 'render', inlets: ['sum'], outlets: [] },
		],
		cords: [
			{ from: 0, to: 1, name: 'cartId' },
			{ from: 1, to: 2, name: 'items' },
			{ from: 2, to: 3, name: 'sum' },
		],
	};

	const typescriptGraph = readGraph(typescriptSource, await loadLanguage(wasmDir, 'typescript'), languages.typescript, 0);
	const pythonGraph = readGraph(pythonSource, await loadLanguage(wasmDir, 'python'), languages.python, 0);

	assert.ok(typescriptGraph);
	assert.ok(pythonGraph);
	assert.deepStrictEqual(withoutRanges(pythonGraph), withoutRanges(typescriptGraph));
	assert.deepStrictEqual(withoutRanges(typescriptGraph), expected);
});

test('carries a reassigned variable through each write', async () => {
	const source = 'function f(a) { let x = a; x = x + 1; return x; }';
	const graph = readGraph(source, await loadLanguage(wasmDir, 'typescript'), languages.typescript, 0);

	assert.ok(graph);
	assert.deepStrictEqual(graph.boxes.map(box => ({ id: box.id, inlets: box.inlets, outlets: box.outlets })), [
		{ id: 0, inlets: [], outlets: ['a'] },
		{ id: 1, inlets: ['a'], outlets: ['x'] },
		{ id: 2, inlets: ['x'], outlets: ['x'] },
		{ id: 3, inlets: ['x'], outlets: [] },
	]);
	assert.deepStrictEqual(graph.cords, [
		{ from: 0, to: 1, name: 'a' },
		{ from: 1, to: 2, name: 'x' },
		{ from: 2, to: 3, name: 'x' },
	]);
});

test('uses the offset to pick the function', async () => {
	const source = 'function a(p) { return p; }\nfunction b(q) { return q; }';
	const graph = readGraph(source, await loadLanguage(wasmDir, 'typescript'), languages.typescript, source.indexOf('return q'));

	assert.strictEqual(graph?.name, 'b');
});

test('returns undefined when the file has no function', async () => {
	const graph = readGraph('const answer = 42;', await loadLanguage(wasmDir, 'typescript'), languages.typescript, 0);

	assert.strictEqual(graph, undefined);
});
