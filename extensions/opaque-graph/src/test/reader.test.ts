/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import type { Graph } from '../graph.ts';
import { guessTable } from '../guess.ts';
import { grammarFor, languages, tableFor } from '../languages.ts';
import { loadLanguage, readGraph } from '../reader.ts';

const vsCodeWasmDir = path.resolve('node_modules/@vscode/tree-sitter-wasm/wasm');
const grammarsDir = path.resolve('extensions/opaque-graph/grammars');
const wasmDirs = [vsCodeWasmDir, grammarsDir];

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
	const cppSource = `auto checkout(int cartId) {
	auto items = loadItems(cartId);
	auto sum = total(items, 0.2);
	return render(sum);
}`;
	const rustSource = `fn checkout(cartId: i32) -> i32 {
    let items = loadItems(cartId);
    let sum = total(items, 0.2);
    render(sum)
}`;
	const goSource = `package main
func checkout(cartId int) int {
	items := loadItems(cartId)
	sum := total(items, 0.2)
	return render(sum)
}`;
	const javaSource = `class A {
	int checkout(int cartId) {
		var items = loadItems(cartId);
		var sum = total(items, 0.2);
		return render(sum);
	}
}`;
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

	const typescriptGraph = readGraph(typescriptSource, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);
	const pythonGraph = readGraph(pythonSource, await loadLanguage(wasmDirs, 'python'), languages.python, 0);
	const cppGraph = readGraph(cppSource, await loadLanguage(wasmDirs, 'cpp'), languages.cpp, 0);
	const rustGraph = readGraph(rustSource, await loadLanguage(wasmDirs, 'rust'), languages.rust, 0);
	const goGraph = readGraph(goSource, await loadLanguage(wasmDirs, 'go'), languages.go, 0);
	const javaGraph = readGraph(javaSource, await loadLanguage(wasmDirs, 'java'), languages.java, 0);

	assert.ok(typescriptGraph);
	assert.ok(pythonGraph);
	assert.ok(cppGraph);
	assert.ok(rustGraph);
	assert.ok(goGraph);
	assert.ok(javaGraph);
	assert.deepStrictEqual(withoutRanges(pythonGraph), withoutRanges(typescriptGraph));
	assert.deepStrictEqual(withoutRanges(cppGraph), expected);
	assert.deepStrictEqual(withoutRanges(rustGraph), expected);
	assert.deepStrictEqual(withoutRanges(goGraph), expected);
	assert.deepStrictEqual(withoutRanges(javaGraph), expected);
	assert.deepStrictEqual(withoutRanges(typescriptGraph), expected);
});

test('carries a reassigned variable through each write', async () => {
	const source = 'function f(a) { let x = a; x = x + 1; return x; }';
	const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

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
	const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, source.indexOf('return q'));

	assert.strictEqual(graph?.name, 'b');
});

test('returns undefined when the file has no function', async () => {
	const graph = readGraph('const answer = 42;', await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

	assert.strictEqual(graph, undefined);
});

test('reads Go parameters with several names', async () => {
	const source = 'package main\nfunc f(a, b int) int { return a + b }';
	const graph = readGraph(source, await loadLanguage(wasmDirs, 'go'), languages.go, 0);

	assert.ok(graph);
	assert.deepStrictEqual(graph.boxes[0].outlets, ['a', 'b']);
});

test('reads the same graph from Lua and Haskell', async () => {
	const luaSource = `function checkout(cartId)
  local items = loadItems(cartId)
  local sum = total(items, 0.2)
  return render(sum)
end`;
	const haskellSource = `checkout cartId = do
  let items = loadItems cartId
  let sum = total items 0.2
  render sum`;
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

	const luaGraph = readGraph(luaSource, await loadLanguage(wasmDirs, 'lua'), languages.lua, 0);
	const haskellGraph = readGraph(haskellSource, await loadLanguage(wasmDirs, 'haskell'), languages.haskell, 0);

	assert.ok(luaGraph);
	assert.ok(haskellGraph);
	assert.deepStrictEqual(withoutRanges(luaGraph), expected);
	assert.deepStrictEqual(withoutRanges(haskellGraph), expected);
});

test('reads the same graph from Bash with numbered parameters', async () => {
	const bashSource = `checkout() {
	local items=$(loadItems "$1")
	local sum=$(total "$items" 0.2)
	render "$sum"
}`;
	const expected = {
		name: 'checkout',
		boxes: [
			{ id: 0, label: 'in', inlets: [], outlets: ['1'] },
			{ id: 1, label: 'loadItems', inlets: ['1'], outlets: ['items'] },
			{ id: 2, label: 'total', inlets: ['items'], outlets: ['sum'] },
			{ id: 3, label: 'render', inlets: ['sum'], outlets: [] },
		],
		cords: [
			{ from: 0, to: 1, name: '1' },
			{ from: 1, to: 2, name: 'items' },
			{ from: 2, to: 3, name: 'sum' },
		],
	};

	const bashGraph = readGraph(bashSource, await loadLanguage(wasmDirs, 'bash'), languages.shellscript, 0);

	assert.ok(bashGraph);
	assert.deepStrictEqual(withoutRanges(bashGraph), expected);
});

test('builds the same graph for Ruby, C# and PHP from their grammars', async () => {
	const rubySource = `def checkout(cartId)
  items = loadItems(cartId)
  sum = total(items, 0.2)
  return render(sum)
end`;
	const csharpSource = `class A {
	int checkout(int cartId) {
		var items = loadItems(cartId);
		var sum = total(items, 0.2);
		return render(sum);
	}
}`;
	const phpSource = `<?php
function checkout($cartId) {
	$items = loadItems($cartId);
	$sum = total($items, 0.2);
	return render($sum);
}`;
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
	const phpExpected = {
		name: 'checkout',
		boxes: [
			{ id: 0, label: 'in', inlets: [], outlets: ['$cartId'] },
			{ id: 1, label: 'loadItems', inlets: ['$cartId'], outlets: ['$items'] },
			{ id: 2, label: 'total', inlets: ['$items'], outlets: ['$sum'] },
			{ id: 3, label: 'render', inlets: ['$sum'], outlets: [] },
		],
		cords: [
			{ from: 0, to: 1, name: '$cartId' },
			{ from: 1, to: 2, name: '$items' },
			{ from: 2, to: 3, name: '$sum' },
		],
	};

	for (const { languageId, source, expected: wanted } of [
		{ languageId: 'ruby', source: rubySource, expected },
		{ languageId: 'csharp', source: csharpSource, expected },
		{ languageId: 'php', source: phpSource, expected: phpExpected },
	]) {
		const language = await loadLanguage(wasmDirs, grammarFor(languageId));
		const graph = readGraph(source, language, tableFor(languageId, language), 0);
		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), wanted);
	}
});

test('guesses function and call node types from the TypeScript grammar', async () => {
	const table = guessTable(await loadLanguage(wasmDirs, 'typescript'), 'typescript');

	assert.ok(table.functions.includes('function_declaration'));
	assert.ok(table.functions.includes('arrow_function'));
	assert.ok(table.calls.includes('call_expression'));
});

test('makes a box for each nested call', async () => {
	const source = 'function f(a) { const x = outer(inner(a)); return x; }';
	const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

	assert.ok(graph);
	assert.deepStrictEqual(withoutRanges(graph), {
		name: 'f',
		boxes: [
			{ id: 0, label: 'in', inlets: [], outlets: ['a'] },
			{ id: 1, label: 'inner', inlets: ['a'], outlets: ['inner(a)'] },
			{ id: 2, label: 'outer', inlets: ['inner(a)'], outlets: ['x'] },
			{ id: 3, label: 'return x;', inlets: ['x'], outlets: [] },
		],
		cords: [
			{ from: 0, to: 1, name: 'a' },
			{ from: 1, to: 2, name: 'inner(a)' },
			{ from: 2, to: 3, name: 'x' },
		],
	});
});

test('keeps an expression box when two calls share a statement', async () => {
	const source = 'function f(a, b) { const y = p(a) + q(b); return y; }';
	const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

	assert.ok(graph);
	assert.deepStrictEqual(withoutRanges(graph), {
		name: 'f',
		boxes: [
			{ id: 0, label: 'in', inlets: [], outlets: ['a', 'b'] },
			{ id: 1, label: 'p', inlets: ['a'], outlets: ['p(a)'] },
			{ id: 2, label: 'q', inlets: ['b'], outlets: ['q(b)'] },
			{ id: 3, label: 'const y = p(a) + q(b);', inlets: ['p(a)', 'q(b)'], outlets: ['y'] },
			{ id: 4, label: 'return y;', inlets: ['y'], outlets: [] },
		],
		cords: [
			{ from: 0, to: 1, name: 'a' },
			{ from: 0, to: 2, name: 'b' },
			{ from: 1, to: 3, name: 'p(a)' },
			{ from: 2, to: 3, name: 'q(b)' },
			{ from: 3, to: 4, name: 'y' },
		],
	});
});

test('keeps an expression box when a call meets a literal', async () => {
	const source = 'function f(a) { const z = g(a) + 1; return z; }';
	const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

	assert.ok(graph);
	assert.deepStrictEqual(withoutRanges(graph), {
		name: 'f',
		boxes: [
			{ id: 0, label: 'in', inlets: [], outlets: ['a'] },
			{ id: 1, label: 'g', inlets: ['a'], outlets: ['g(a)'] },
			{ id: 2, label: 'const z = g(a) + 1;', inlets: ['g(a)'], outlets: ['z'] },
			{ id: 3, label: 'return z;', inlets: ['z'], outlets: [] },
		],
		cords: [
			{ from: 0, to: 1, name: 'a' },
			{ from: 1, to: 2, name: 'g(a)' },
			{ from: 2, to: 3, name: 'z' },
		],
	});
});

test('gives a call statement one box carrying the call result', async () => {
	const source = 'function f(a) { log(a); }';
	const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

	assert.ok(graph);
	assert.deepStrictEqual(withoutRanges(graph), {
		name: 'f',
		boxes: [
			{ id: 0, label: 'in', inlets: [], outlets: ['a'] },
			{ id: 1, label: 'log', inlets: ['a'], outlets: [] },
		],
		cords: [
			{ from: 0, to: 1, name: 'a' },
		],
	});
});
