/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import * as path from '../../../../../../base/common/path.js';
import type { Graph } from '../../../common/graph/graph.js';
import { guessTable } from '../../../common/graph/guess.js';
import { languages } from '../../../common/graph/languages.js';
import { normalType } from '../../../common/graph/reader/types.js';
import { grammarFor, loadLanguage, readGraph, tableFor } from './graphLoader.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

const vsCodeWasmDir = path.join(process.cwd(), 'node_modules/@vscode/tree-sitter-wasm/wasm');
const grammarsDir = path.join(process.cwd(), 'extensions/opaque-graph/grammars');
const wasmDirs = [vsCodeWasmDir, grammarsDir];

const withoutRanges = (graph: Graph) => ({
	name: graph.name,
	boxes: graph.boxes.map(box => {
		const plain: Record<string, unknown> = { id: box.id, label: box.label, inlets: box.inlets, outlets: box.outlets };
		if (box.kind) {
			plain.kind = box.kind;
		}
		if (box.exit) {
			plain.exit = box.exit;
		}
		if (box.exits) {
			plain.exits = box.exits;
		}
		if (box.branches) {
			plain.branches = box.branches.map(branch => ({ name: branch.name, graph: withoutRanges(branch.graph) }));
		}
		return plain;
	}),
	cords: graph.cords,
});

suite('Opaque - Graph reader', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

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

	test('a box shows its whole line, a call box shows the call as written', async () => {
		const typescript = await loadLanguage(wasmDirs, 'typescript');
		const python = await loadLanguage(wasmDirs, 'python');
		const longIf = `if (a > 10 && ${'b'.repeat(76)}) {`;
		const longStatement = `const y = ${'z'.repeat(90)};`;
		const source = `function main(a: number, b: number) {
	const total = compute(a, b);
	if (a > 10 && b < 20 || a === b || b === 99) {
		log(total);
	}
	${longIf}
		log(a);
	}
	${longStatement}
	return total;
}`;
		const graph = readGraph(source, typescript, languages.typescript, 0);
		const pythonGraph = readGraph('def g(a, b):\n    x = f(a, b)\n    return x\n', python, languages.python, 0);

		assert.ok(graph);
		assert.ok(pythonGraph);
		const shown = (index: number) => ({ text: graph.boxes[index].text, full: graph.boxes[index].full });
		assert.deepStrictEqual({
			call: { label: graph.boxes[1].label, ...shown(1) },
			shortControl: shown(2),
			longControl: shown(3),
			longStatement: shown(4),
			python: pythonGraph.boxes[1].text,
		}, {
			call: { label: 'compute', text: 'compute(a, b)', full: undefined },
			shortControl: { text: 'if (a > 10 && b < 20 || a === b || b === 99) {', full: undefined },
			longControl: { text: `${longIf.slice(0, 71)}…`, full: longIf },
			longStatement: { text: `${longStatement.slice(0, 71)}…`, full: longStatement },
			python: 'f(a, b)',
		});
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

	test('marks the inlet that names what a call box calls', async () => {
		const typescript = await loadLanguage(wasmDirs, 'typescript');
		const callBox = (source: string, call: string) => readGraph(source, typescript, languages.typescript, 0)?.boxes.find(box => source.slice(box.start, box.end) === call);

		const direct = callBox('function main() { const f = () => 1; const v = 2; f(v); }', 'f(v)');
		const method = callBox('function main() { const cart = []; const v = 2; cart.push(v); }', 'cart.push(v)');
		const global = callBox('function main() { const v = 2; Math.round(v); }', 'Math.round(v)');

		assert.deepStrictEqual(
			[direct?.callee, direct?.inlets, method?.callee, global?.callee],
			['f', ['f', 'v'], 'cart', undefined],
		);
	});

	test('uses the offset to pick the function', async () => {
		const source = 'function a(p) { return p; }\nfunction b(q) { return q; }';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, source.indexOf('return q'));

		assert.strictEqual(graph?.name, 'b');
	});

	test('returns undefined when the file has no function', async () => {
		const graph = readGraph("import fs from 'fs';", await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

		assert.strictEqual(graph, undefined);
	});

	test('writes a type in one normal form', () => {
		assert.deepStrictEqual(['  : number | undefined', 'int *', 'unsigned  int', 'Array< number >', '"int"', '-> str'].map(normalType),
			['number|undefined', 'int*', 'unsigned int', 'Array<number>', 'int', 'str']);
	});

	test('reads the declared type of each variable, in one form for every language', async () => {
		const types = async (grammar: string, table: keyof typeof languages, source: string) =>
			readGraph(source, await loadLanguage(wasmDirs, grammar), languages[table], 0)?.types;

		assert.deepStrictEqual(await types('typescript', 'typescript', 'function f(a: number, b?: string, c: number | undefined) { const x: Array< number > = []; let y = 2; const p = (q: number) => q; }'),
			{ a: 'number', b: 'string', c: 'number|undefined', x: 'Array<number>' });
		assert.deepStrictEqual(await types('python', 'python', 'def f(self, a: int, b: "str", c=1):\n    x: list[int] = []\n    return a'),
			{ a: 'int', b: 'str', x: 'list[int]' });
		assert.deepStrictEqual(await types('cpp', 'cpp', 'int f(int a, const char *s, int &r) { unsigned int n = 0; int *p = &a; return n; }'),
			{ a: 'int', s: 'char*', r: 'int&', n: 'unsigned int', p: 'int*' });
		assert.deepStrictEqual(await types('go', 'go', 'package main\nfunc f(x, y int) int { var z float64 = 1; return x }'),
			{ x: 'int', y: 'int', z: 'float64' });
		// A cast or a type argument names a type but declares nothing.
		assert.deepStrictEqual(await types('typescript', 'typescript', 'function f(v: number) { const w = v as string; const o = new Foo<number>(); g<number>(v); }'), { v: 'number' });
		assert.deepStrictEqual(await types('rust', 'rust', 'fn f(a: i32, b: &str) -> i32 { let x: Vec<u8> = vec![]; let y = a as u8; a }'), { a: 'i32', b: '&str', x: 'Vec<u8>' });
		assert.deepStrictEqual(await types('java', 'java', 'class A { int f(int a, String b) { List<Integer> xs = new ArrayList<>(); return a; } }'), { a: 'int', b: 'String', xs: 'List<Integer>' });
		assert.deepStrictEqual(await types('c', 'c', 'int f(int a) { long x = (long)b; return a; }'), { a: 'int', x: 'long' });
		assert.strictEqual(await types('typescript', 'typescript', 'function f(a) { return a; }'), undefined);
	});

	/** The marked cords of `main`, at any depth, as `variable > expected type`. */
	async function markedCords(id: string, source: string): Promise<string[]> {
		const language = await loadLanguage(wasmDirs, grammarFor(id));
		const marked = (graph: Graph): string[] => [
			...graph.cords.filter(cord => cord.expected !== undefined).map(cord => `${cord.name} > ${cord.expected}`),
			...graph.boxes.flatMap(box => box.branches ?? []).flatMap(branch => marked(branch.graph)),
		];
		return marked(readGraph(source, language, tableFor(id, language), source.indexOf('main'))!);
	}

	test('marks a cord that carries a text into a number parameter, or a number into a text one', async () => {
		assert.deepStrictEqual({
			typescript: await markedCords('typescript', 'function f(n: string, m: number) {}\nfunction main(a: number, s: string) { f(a, a); f(s, s); }'),
			branch: await markedCords('typescript', 'function f(n: string) {}\nfunction main(a: number) { if (a) { f(a); } }'),
			method: await markedCords('typescript', 'class A { f(n: string) {} main(a: number) { this.f(a); } }'),
			python: await markedCords('python', 'class A:\n    def f(self, n: str): pass\n    def main(self, a: int):\n        self.f(a)\n'),
			rust: await markedCords('rust', 'fn f(n: &str, m: i32) {}\nfn main(a: i32) { f(a, a); }'),
			go: await markedCords('go', 'package m\nfunc f(a, b string, c int) {}\nfunc main(x int, y string) { f(y, x, x) }'),
			java: await markedCords('java', 'class A { void f(String n) {} void main(int a) { f(a); } }'),
			csharp: await markedCords('csharp', 'class A { void f(string n) {} void main(int a) { f(a); } }'),
		}, {
			typescript: ['a > string', 's > number'], branch: ['a > string'], method: ['a > string'], python: ['a > str'],
			rust: ['a > &str'], go: ['x > string'], java: ['a > String'], csharp: ['a > string'],
		});
	});

	test('never marks a cord whose types differ in code that can be right', async () => {
		const right: [id: string, source: string][] = [
			['typescript', 'type N = number;\nfunction f(a: N) {}\nfunction main(x: number) { f(x); }'],
			['typescript', 'function f<T>(a: T, b: string | undefined, c: any) {}\nfunction main(x: string) { f(x, x, x); }'],
			['typescript', 'function f(...a: string[]) {}\nfunction main(x: string) { f(x); }'],
			['typescript', 'function f({ a, b }: P, c: string, n: number) {}\nfunction main(p: P, c: string, n: number) { f(p, c, n); }'],
			['typescript', 'function f(a: string, n: number) {}\nfunction main(r: [string], n: number) { f(...r, n); }'],
			['typescript', 'class A { f(a: string) {} main(x: number) { f(x); } }'],
			['typescript', 'class A { f(a: string) {} main(x: number, o: B) { o.f(x); } }'],
			['typescript', 'function f(a: string) {}\nfunction main(f: (n: number) => void, x: number) { f(x); }'],
			['python', 'def f(n: int): pass\ndef main(a: str):\n    a = int(a)\n    f(a)\n'],
			['python', 'def f(*names: str, n: int = 0): pass\ndef main(a: str, b: str):\n    f(a, b)\n'],
			['rust', 'fn f(n: usize) {}\nfn main(x: String) { let x = x.len(); f(x); }'],
			['cpp', 'void f(const std::string& a, double b) {}\nvoid main(std::string x, int y) { f(x, y); }'],
			['cpp', 'void f(int a) {}\nvoid f(std::string a) {}\nvoid main(std::string x) { f(x); }'],
			['java', 'class A { void f(long a, Object b) {} void main(int x, String y, B o) { f(x, y); o.f(y, x); } }'],
			['php', '<?php function f(string $a) {} function main(int $x) { f($x); }'],
		];
		const marked = [];
		for (const [id, source] of right) {
			marked.push(...(await markedCords(id, source)).map(cord => `${id}: ${cord} in ${source}`));
		}
		assert.deepStrictEqual(marked, []);
	});

	test('gives no type to a variable declared twice with different types, or with a word that infers it', async () => {
		const types = async (id: string, source: string) => {
			const language = await loadLanguage(wasmDirs, grammarFor(id));
			return readGraph(source, language, tableFor(id, language), source.indexOf('main'))?.types;
		};
		assert.deepStrictEqual({
			rust: await types('rust', 'fn main(a: i32) { let x: String = s(); let x: usize = x.len(); }'),
			csharp: await types('csharp', 'class A { void main(int a) { var b = a; } }'),
			cpp: await types('cpp', 'void main(int a) { auto b = a; const auto& c = a; }'),
		}, { rust: { a: 'i32' }, csharp: { a: 'int' }, cpp: { a: 'int' } });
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
		// Offset 0 is on the signature, whose function type must not be taken for the function.
		const haskellSource = `checkout :: Int -> IO ()
checkout cartId = do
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

	test('reads C# `this` where it was written before', async () => {
		const source = `class A {
	int f(int y) {
		this.x = y;
		var z = this.x + 1;
		return z;
	}
}`;
		const language = await loadLanguage(wasmDirs, grammarFor('csharp'));
		const graph = readGraph(source, language, tableFor('csharp', language), 0);

		assert.deepStrictEqual(graph?.cords.map(cord => `${cord.from}-${cord.name}->${cord.to}`), ['0-y->1', '1-this->2', '2-z->3']);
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

	test('puts an if statement in one control box with a graph per branch', async () => {
		const source = `function f(a) {
	let x = 0;
	if (a > 1) {
		x = g(a);
	} else {
		x = 2;
	}
	return x;
}`;
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), {
			name: 'f',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: ['a'] },
				{ id: 1, label: 'let x = 0;', inlets: [], outlets: ['x'] },
				{
					id: 2,
					label: 'if (a > 1) {',
					inlets: ['a'],
					outlets: ['x'],
					kind: 'control',
					branches: [
						{
							name: 'consequence',
							graph: {
								name: 'consequence',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: ['a'] },
									{ id: 1, label: 'g', inlets: ['a'], outlets: ['x'] },
								],
								cords: [{ from: 0, to: 1, name: 'a' }],
							},
						},
						{
							name: 'alternative',
							graph: {
								name: 'alternative',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: [] },
									{ id: 1, label: 'x = 2;', inlets: [], outlets: ['x'] },
								],
								cords: [],
							},
						},
					],
				},
				{ id: 3, label: 'return x;', inlets: ['x'], outlets: [] },
			],
			cords: [
				{ from: 0, to: 2, name: 'a' },
				{ from: 2, to: 3, name: 'x' },
			],
		});
	});

	test('puts a for loop in one control box that reads the loop variable in its body', async () => {
		const source = `def f(items):
    total = 0
    for item in items:
        total = total + price(item)
    return total`;
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'python'), languages.python, 0);

		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), {
			name: 'f',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: ['items'] },
				{ id: 1, label: 'total = 0', inlets: [], outlets: ['total'] },
				{
					id: 2,
					label: 'for item in items:',
					inlets: ['items', 'total'],
					outlets: ['total'],
					kind: 'control',
					branches: [
						{
							name: 'body',
							graph: {
								name: 'body',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: ['item', 'total'] },
									{ id: 1, label: 'price', inlets: ['item'], outlets: ['price(item)'] },
									{ id: 2, label: 'total = total + price(item)', inlets: ['total', 'price(item)'], outlets: ['total'] },
								],
								cords: [
									{ from: 0, to: 1, name: 'item' },
									{ from: 0, to: 2, name: 'total' },
									{ from: 1, to: 2, name: 'price(item)' },
								],
							},
						},
					],
				},
				{ id: 3, label: 'return total', inlets: ['total'], outlets: [] },
			],
			cords: [
				{ from: 0, to: 2, name: 'items' },
				{ from: 1, to: 2, name: 'total' },
				{ from: 2, to: 3, name: 'total' },
			],
		});
	});

	test('reads a Go range loop body like the Python for loop body', async () => {
		const goSource = `package main
func f(items []int) int {
	total := 0
	for _, item := range items {
		total = total + price(item)
	}
	return total
}`;
		const pythonSource = `def f(items):
    total = 0
    for item in items:
        total = total + price(item)
    return total`;
		const goGraph = readGraph(goSource, await loadLanguage(wasmDirs, 'go'), languages.go, 0);
		const pythonGraph = readGraph(pythonSource, await loadLanguage(wasmDirs, 'python'), languages.python, 0);

		assert.ok(goGraph);
		assert.ok(pythonGraph);
		const goBranch = goGraph.boxes[2].branches?.[0];
		const pythonBranch = pythonGraph.boxes[2].branches?.[0];
		assert.ok(goBranch);
		assert.ok(pythonBranch);
		assert.deepStrictEqual(withoutRanges(goBranch.graph), withoutRanges(pythonBranch.graph));
	});

	test('puts each switch case in its own branch of one control box', async () => {
		const source = 'function f(k) { let y = 0; switch (k) { case 1: y = a(); break; default: y = b(); } return y; }';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), {
			name: 'f',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: ['k'] },
				{ id: 1, label: 'let y = 0;', inlets: [], outlets: ['y'] },
				{
					id: 2,
					label: 'switch (k) { case 1: y = a(); break; def…',
					inlets: ['k'],
					outlets: ['y'],
					kind: 'control',
					exits: ['break'],
					branches: [
						{
							name: 'switch_case',
							graph: {
								name: 'switch_case',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: [] },
									{ id: 1, label: 'a', inlets: [], outlets: ['y'] },
									{ id: 2, label: 'break;', inlets: [], outlets: [], exit: 'break' },
								],
								cords: [],
							},
						},
						{
							name: 'switch_default',
							graph: {
								name: 'switch_default',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: [] },
									{ id: 1, label: 'b', inlets: [], outlets: ['y'] },
								],
								cords: [],
							},
						},
					],
				},
				{ id: 3, label: 'return y;', inlets: ['y'], outlets: [] },
			],
			cords: [
				{ from: 0, to: 2, name: 'k' },
				{ from: 2, to: 3, name: 'y' },
			],
		});
	});

	test('gives try and catch one branch each, with the catch variable in its branch', async () => {
		const source = 'function f(a) { try { g(a); } catch (e) { h(e); } }';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), {
			name: 'f',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: ['a'] },
				{
					id: 1,
					label: 'try { g(a); } catch (e) { h(e); }',
					inlets: ['a'],
					outlets: [],
					kind: 'control',
					branches: [
						{
							name: 'body',
							graph: {
								name: 'body',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: ['a'] },
									{ id: 1, label: 'g', inlets: ['a'], outlets: [] },
								],
								cords: [{ from: 0, to: 1, name: 'a' }],
							},
						},
						{
							name: 'handler',
							graph: {
								name: 'handler',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: ['e'] },
									{ id: 1, label: 'h', inlets: ['e'], outlets: [] },
								],
								cords: [{ from: 0, to: 1, name: 'e' }],
							},
						},
					],
				},
			],
			cords: [
				{ from: 0, to: 1, name: 'a' },
			],
		});
	});

	test('marks exits and collects them on the control boxes around them', async () => {
		const source = 'function f(xs) { for (const x of xs) { if (x > 1) { return x; } } return 0; }';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), {
			name: 'f',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: ['xs'] },
				{
					id: 1,
					label: 'for (const x of xs) { if (x > 1) { retur…',
					inlets: ['xs'],
					outlets: [],
					kind: 'control',
					exits: ['return'],
					branches: [
						{
							name: 'body',
							graph: {
								name: 'body',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: ['x'] },
									{
										id: 1,
										label: 'if (x > 1) { return x; }',
										inlets: ['x'],
										outlets: [],
										kind: 'control',
										exits: ['return'],
										branches: [
											{
												name: 'consequence',
												graph: {
													name: 'consequence',
													boxes: [
														{ id: 0, label: 'in', inlets: [], outlets: ['x'] },
														{ id: 1, label: 'return x;', inlets: ['x'], outlets: [], exit: 'return' },
													],
													cords: [{ from: 0, to: 1, name: 'x' }],
												},
											},
										],
									},
								],
								cords: [{ from: 0, to: 1, name: 'x' }],
							},
						},
					],
				},
				{ id: 2, label: 'return 0;', inlets: [], outlets: [] },
			],
			cords: [{ from: 0, to: 1, name: 'xs' }],
		});
	});

	test('writes the receiver of a call whose result is thrown away', async () => {
		const source = 'function f(cart, x) { cart.items.push(x); const n = count(cart); return n; }';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), {
			name: 'f',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: ['cart', 'x'] },
				{ id: 1, label: 'cart.items.push', inlets: ['cart', 'x'], outlets: ['cart'] },
				{ id: 2, label: 'count', inlets: ['cart'], outlets: ['n'] },
				{ id: 3, label: 'return n;', inlets: ['n'], outlets: [] },
			],
			cords: [
				{ from: 0, to: 1, name: 'cart' },
				{ from: 0, to: 1, name: 'x' },
				{ from: 1, to: 2, name: 'cart' },
				{ from: 2, to: 3, name: 'n' },
			],
		});
	});

	test('reads the object of a property write as an inlet', async () => {
		const source = 'def f(cart):\n    cart.total = 5\n    return cart';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'python'), languages.python, 0);

		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), {
			name: 'f',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: ['cart'] },
				{ id: 1, label: 'cart.total = 5', inlets: ['cart'], outlets: ['cart'] },
				{ id: 2, label: 'return cart', inlets: ['cart'], outlets: [] },
			],
			cords: [
				{ from: 0, to: 1, name: 'cart' },
				{ from: 1, to: 2, name: 'cart' },
			],
		});
	});

	test('shows the whole statement on a call box whose result is written to a property', async () => {
		const source = 'function f(state, depth) {\n  this.state.path = this.state.path.slice(0, depth);\n  state.path = cut(depth);\n  const kept = cut(depth);\n}';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

		assert.deepStrictEqual(graph?.boxes.slice(1).map(box => box.text ?? box.label), [
			'this.state.path = this.state.path.slice(0, depth);',
			'state.path = cut(depth);',
			'cut(depth)',
		]);
	});

	test('puts a lambda in its own box with its body graph', async () => {
		const source = 'function f(items, tax) { const prices = items.map(i => i.price * tax); return prices; }';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), {
			name: 'f',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: ['items', 'tax'] },
				{
					id: 1,
					label: 'i => i.price * tax',
					inlets: ['tax'],
					outlets: ['fn1'],
					kind: 'function',
					branches: [
						{
							name: 'body',
							graph: {
								name: '(anonymous)',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: ['i', 'tax'] },
									{ id: 1, label: 'i.price * tax', inlets: ['i', 'tax'], outlets: [] },
								],
								cords: [
									{ from: 0, to: 1, name: 'i' },
									{ from: 0, to: 1, name: 'tax' },
								],
							},
						},
					],
				},
				{ id: 2, label: 'items.map', inlets: ['items', 'fn1'], outlets: ['prices'] },
				{ id: 3, label: 'return prices;', inlets: ['prices'], outlets: [] },
			],
			cords: [
				{ from: 0, to: 1, name: 'tax' },
				{ from: 0, to: 2, name: 'items' },
				{ from: 1, to: 2, name: 'fn1' },
				{ from: 2, to: 3, name: 'prices' },
			],
		});
	});

	test('reads a C++ method with a qualified name, reference parameter, compound write and this', async () => {
		const source = 'int Mixer::mix(const std::vector<int>& in, int gain) { int sum = 0; for (auto& s : in) { sum += s * gain; } auto id = [](int x) { return x; }; this->last = id(sum); return sum; }';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'cpp'), languages.cpp, 0);

		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), {
			name: 'Mixer::mix',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: ['in', 'gain'] },
				{ id: 1, label: 'int sum = 0;', inlets: [], outlets: ['sum'] },
				{
					id: 2,
					label: 'for (auto& s : in) { sum += s * gain; }',
					inlets: ['in', 'sum', 'gain'],
					outlets: ['sum'],
					kind: 'control',
					branches: [
						{
							name: 'body',
							graph: {
								name: 'body',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: ['sum', 'gain'] },
									{ id: 1, label: 'sum += s * gain;', inlets: ['sum', 'gain'], outlets: ['sum'] },
								],
								cords: [
									{ from: 0, to: 1, name: 'sum' },
									{ from: 0, to: 1, name: 'gain' },
								],
							},
						},
					],
				},
				{
					id: 3,
					label: '[](int x) { return x; }',
					inlets: [],
					outlets: ['fn3'],
					kind: 'function',
					branches: [
						{
							name: 'body',
							graph: {
								name: '(anonymous)',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: ['x'] },
									{ id: 1, label: 'return x;', inlets: ['x'], outlets: [] },
								],
								cords: [{ from: 0, to: 1, name: 'x' }],
							},
						},
					],
				},
				{ id: 4, label: 'auto id = [](int x) { return x; };', inlets: ['fn3'], outlets: ['id'] },
				{ id: 5, label: 'id', inlets: ['id', 'sum', 'this'], outlets: ['this'] },
				{ id: 6, label: 'return sum;', inlets: ['sum'], outlets: [] },
			],
			cords: [
				{ from: 0, to: 2, name: 'in' },
				{ from: 1, to: 2, name: 'sum' },
				{ from: 0, to: 2, name: 'gain' },
				{ from: 3, to: 4, name: 'fn3' },
				{ from: 4, to: 5, name: 'id' },
				{ from: 2, to: 5, name: 'sum' },
				{ from: 2, to: 6, name: 'sum' },
			],
		});
	});

	test('reads a Rust method with self and match arms', async () => {
		const source = 'impl Mixer { fn mix(&mut self, input: Option<i32>, gain: i32) -> i32 { let mut sum = 0; self.last = scale(sum); match input { Some(n) => return n, _ => { log(gain); } } sum } }';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'rust'), languages.rust, source.indexOf('sum'));

		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), {
			name: 'mix',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: ['self', 'input', 'gain'] },
				{ id: 1, label: 'let mut sum = 0;', inlets: [], outlets: ['sum'] },
				{ id: 2, label: 'scale', inlets: ['sum', 'self'], outlets: ['self'] },
				{
					id: 3,
					label: 'match input { Some(n) => return n, _ => …',
					inlets: ['input', 'gain'],
					outlets: [],
					kind: 'control',
					exits: ['return'],
					branches: [
						{
							name: 'match_arm',
							graph: {
								name: 'match_arm',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: ['n'] },
									{ id: 1, label: 'return n', inlets: ['n'], outlets: [], exit: 'return' },
								],
								cords: [{ from: 0, to: 1, name: 'n' }],
							},
						},
						{
							name: 'match_arm',
							graph: {
								name: 'match_arm',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: ['gain'] },
									{ id: 1, label: 'log', inlets: ['gain'], outlets: [] },
								],
								cords: [{ from: 0, to: 1, name: 'gain' }],
							},
						},
					],
				},
				{ id: 4, label: 'sum', inlets: ['sum'], outlets: [] },
			],
			cords: [
				{ from: 1, to: 2, name: 'sum' },
				{ from: 0, to: 2, name: 'self' },
				{ from: 0, to: 3, name: 'input' },
				{ from: 0, to: 3, name: 'gain' },
				{ from: 1, to: 4, name: 'sum' },
			],
		});
	});

	test('reads a Go receiver and a C# this as written objects with compound writes', async () => {
		const goSource = 'package m\nfunc (m *M) Add(n int) { m.total += n }';
		const goGraph = readGraph(goSource, await loadLanguage(wasmDirs, 'go'), languages.go, goSource.length - 3);
		const csharpLanguage = await loadLanguage(wasmDirs, 'c-sharp');
		const csharpSource = 'class M { void Add(int n) { this.total += n; } }';
		const csharpGraph = readGraph(csharpSource, csharpLanguage, tableFor('csharp', csharpLanguage), csharpSource.length - 5);

		assert.ok(goGraph && csharpGraph);
		assert.deepStrictEqual([withoutRanges(goGraph), withoutRanges(csharpGraph)], [
			{
				name: 'Add',
				boxes: [
					{ id: 0, label: 'in', inlets: [], outlets: ['m', 'n'] },
					{ id: 1, label: 'm.total += n', inlets: ['m', 'n'], outlets: ['m'] },
				],
				cords: [
					{ from: 0, to: 1, name: 'm' },
					{ from: 0, to: 1, name: 'n' },
				],
			},
			{
				name: 'Add',
				boxes: [
					{ id: 0, label: 'in', inlets: [], outlets: ['n'] },
					{ id: 1, label: 'this.total += n;', inlets: ['n'], outlets: ['this'] },
				],
				cords: [{ from: 0, to: 1, name: 'n' }],
			},
		]);
	});

	test('reads a branch without braces and counts a decrement as a write', async () => {
		const source = 'int f(int a) { if (a > 1) return g(a); while (a) a--; return a; }';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'cpp'), languages.cpp, 0);

		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), {
			name: 'f',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: ['a'] },
				{
					id: 1,
					label: 'if (a > 1) return g(a);',
					inlets: ['a'],
					outlets: [],
					kind: 'control',
					exits: ['return'],
					branches: [
						{
							name: 'consequence',
							graph: {
								name: 'consequence',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: ['a'] },
									{ id: 1, label: 'g', inlets: ['a'], outlets: [], exit: 'return' },
								],
								cords: [{ from: 0, to: 1, name: 'a' }],
							},
						},
					],
				},
				{
					id: 2,
					label: 'while (a) a--;',
					inlets: ['a'],
					outlets: ['a'],
					kind: 'control',
					branches: [
						{
							name: 'body',
							graph: {
								name: 'body',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: ['a'] },
									{ id: 1, label: 'a--;', inlets: ['a'], outlets: ['a'] },
								],
								cords: [{ from: 0, to: 1, name: 'a' }],
							},
						},
					],
				},
				{ id: 3, label: 'return a;', inlets: ['a'], outlets: [] },
			],
			cords: [
				{ from: 0, to: 1, name: 'a' },
				{ from: 0, to: 2, name: 'a' },
				{ from: 2, to: 3, name: 'a' },
			],
		});
	});

	test('reads Bash if branches whose statements sit directly in the if', async () => {
		const source = 'f() { if [ "$1" -gt 1 ]; then b=1; else b=3; fi; echo "$b"; }';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'bash'), languages.shellscript, 0);

		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), {
			name: 'f',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: ['1'] },
				{
					id: 1,
					label: 'if [ "$1" -gt 1 ]; then b=1; else b=3; f…',
					inlets: ['1'],
					outlets: ['b'],
					kind: 'control',
					branches: [
						{
							name: 'body',
							graph: {
								name: 'body',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: [] },
									{ id: 1, label: 'b=1', inlets: [], outlets: ['b'] },
								],
								cords: [],
							},
						},
						{
							name: 'else_clause',
							graph: {
								name: 'else_clause',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: [] },
									{ id: 1, label: 'b=3', inlets: [], outlets: ['b'] },
								],
								cords: [],
							},
						},
					],
				},
				{ id: 2, label: 'echo', inlets: ['b'], outlets: [] },
			],
			cords: [
				{ from: 0, to: 1, name: '1' },
				{ from: 1, to: 2, name: 'b' },
			],
		});
	});

	test('reads a PowerShell function: name and body without fields, compound write, return keyword', async () => {
		const source = 'function Add($n) { $total = 0; $total += $n; if ($total -gt 1) { return $total }; return 0 }';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'powershell'), languages.powershell, 0);

		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), {
			name: 'Add',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: ['$n'] },
				{ id: 1, label: '$total = 0', inlets: [], outlets: ['$total'] },
				{ id: 2, label: '$total += $n', inlets: ['$total', '$n'], outlets: ['$total'] },
				{
					id: 3,
					label: 'if ($total -gt 1) { return $total }',
					inlets: ['$total'],
					outlets: [],
					kind: 'control',
					exits: ['return'],
					branches: [
						{
							name: 'statement_block',
							graph: {
								name: 'statement_block',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: ['$total'] },
									{ id: 1, label: 'return $total', inlets: ['$total'], outlets: [], exit: 'return' },
								],
								cords: [{ from: 0, to: 1, name: '$total' }],
							},
						},
					],
				},
				{ id: 4, label: 'return 0', inlets: [], outlets: [] },
			],
			cords: [
				{ from: 1, to: 2, name: '$total' },
				{ from: 0, to: 2, name: '$n' },
				{ from: 2, to: 3, name: '$total' },
			],
		});
	});

	test('writes every name of a destructuring pattern', async () => {
		const source = 'function f(o) { const { a, b } = split(o); return a + b; }';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), {
			name: 'f',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: ['o'] },
				{ id: 1, label: 'split', inlets: ['o'], outlets: ['a', 'b'] },
				{ id: 2, label: 'return a + b;', inlets: ['a', 'b'], outlets: [] },
			],
			cords: [
				{ from: 0, to: 1, name: 'o' },
				{ from: 1, to: 2, name: 'a' },
				{ from: 1, to: 2, name: 'b' },
			],
		});
	});

	test('puts a nested function declaration in its own box before its call', async () => {
		const source = 'function f() { function g(y) { return y; } return g(1); }';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);

		assert.ok(graph);
		assert.deepStrictEqual(withoutRanges(graph), {
			name: 'f',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: [] },
				{
					id: 1,
					label: 'function g(y) { return y; }',
					inlets: [],
					outlets: ['g'],
					kind: 'function',
					branches: [
						{
							name: 'body',
							graph: {
								name: 'g',
								boxes: [
									{ id: 0, label: 'in', inlets: [], outlets: ['y'] },
									{ id: 1, label: 'return y;', inlets: ['y'], outlets: [] },
								],
								cords: [{ from: 0, to: 1, name: 'y' }],
							},
						},
					],
				},
				{ id: 2, label: 'g', inlets: ['g'], outlets: [] },
			],
			cords: [{ from: 1, to: 2, name: 'g' }],
		});
	});

	test('uses a port line above a statement', async () => {
		const typescriptSource = `function f(a: number, b: number) {
	// opaque in(a) out(y)
	const x = foo(a, b);
	return y;
}`;
		const pythonSource = `def f(a, b):
    # opaque in(a) out(y)
    x = foo(a, b)
    return y`;
		const expected = [
			{ id: 0, label: 'in', inlets: [], outlets: ['a', 'b'] },
			{ id: 1, label: 'const x = foo(a, b);', inlets: ['a'], outlets: ['y'] },
			{ id: 2, label: 'return y;', inlets: ['y'], outlets: [] },
		];
		const expectedPython = [
			{ id: 0, label: 'in', inlets: [], outlets: ['a', 'b'] },
			{ id: 1, label: 'x = foo(a, b)', inlets: ['a'], outlets: ['y'] },
			{ id: 2, label: 'return y', inlets: ['y'], outlets: [] },
		];

		const ts = readGraph(typescriptSource, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);
		const py = readGraph(pythonSource, await loadLanguage(wasmDirs, 'python'), languages.python, 0);

		assert.ok(ts);
		assert.ok(py);
		assert.deepStrictEqual(ts.boxes.map(box => ({ id: box.id, label: box.label, inlets: box.inlets, outlets: box.outlets })), expected);
		assert.deepStrictEqual(py.boxes.map(box => ({ id: box.id, label: box.label, inlets: box.inlets, outlets: box.outlets })), expectedPython);
		assert.deepStrictEqual(ts.cords, [
			{ from: 0, to: 1, name: 'a' },
			{ from: 1, to: 2, name: 'y' },
		]);
		assert.deepStrictEqual(py.cords, [
			{ from: 0, to: 1, name: 'a' },
			{ from: 1, to: 2, name: 'y' },
		]);
	});

	test('a port line above an if keeps its branches and takes its ports', async () => {
		const source = 'function f(x: number) {\n\t// opaque in(x) out(y)\n\tif (x) {\n\t\tlog(x);\n\t}\n\treturn x;\n}';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);
		assert.ok(graph);
		const box = graph.boxes[1];

		assert.deepStrictEqual({ kind: box.kind, inlets: box.inlets, outlets: box.outlets, branches: box.branches?.length }, { kind: 'control', inlets: ['x'], outlets: ['y'], branches: 1 });
	});

	test('a port line above a return keeps it leaving', async () => {
		const source = 'function f(y: number) {\n\t// opaque in(y) out()\n\treturn y;\n}';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);
		assert.ok(graph);
		const box = graph.boxes[1];

		assert.deepStrictEqual({ label: box.label, inlets: box.inlets, outlets: box.outlets, leaves: box.leaves }, { label: 'return y;', inlets: ['y'], outlets: [], leaves: true });
	});

	test('a port comment after code on the line above is ordinary text', async () => {
		const source = 'function f(a: number) {\n\tfoo(a); // opaque in() out(z)\n\tbar(a);\n}';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);
		assert.ok(graph);

		assert.deepStrictEqual(graph.boxes.slice(1).map(box => ({ label: box.label, inlets: box.inlets, outlets: box.outlets })), [
			{ label: 'foo', inlets: ['a'], outlets: [] },
			{ label: 'bar', inlets: ['a'], outlets: [] },
		]);
	});

	test('a port line above a line of two statements belongs to the first one', async () => {
		const source = 'function f(a: number) {\n\t// opaque in() out(z)\n\tfoo(a); bar(a);\n}';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);
		assert.ok(graph);

		assert.deepStrictEqual(graph.boxes.slice(1).map(box => ({ label: box.label, inlets: box.inlets, outlets: box.outlets })), [
			{ label: 'foo(a);', inlets: [], outlets: ['z'] },
			{ label: 'bar', inlets: ['a'], outlets: [] },
		]);
	});

	test('marks statements that hold no value, and a return as leaving', async () => {
		const source = 'def f(x):\n    import os\n    pass\n    return x';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'python'), languages.python, 0);
		assert.ok(graph);

		assert.deepStrictEqual(graph.boxes.slice(1).map(box => ({ label: box.label, noValue: box.noValue, leaves: box.leaves })), [
			{ label: 'import os', noValue: true, leaves: undefined },
			{ label: 'pass', noValue: true, leaves: undefined },
			{ label: 'return x', noValue: undefined, leaves: true },
		]);
	});

	test('reads an if and a return whose node types end in expr, even when other nodes wrap them', async () => {
		const source = 'fun mix(input : float64) : float64\n  if input > 1.0 then return clamp(input)\n  input\n';
		const language = await loadLanguage(wasmDirs, 'koka');
		const graph = readGraph(source, language, tableFor('koka', language), 0);
		assert.ok(graph);

		assert.deepStrictEqual(graph.boxes.map(box => ({ label: box.label, kind: box.kind, exits: box.exits })), [
			{ label: 'in', kind: undefined, exits: undefined },
			{ label: 'if input > 1.0 then return clamp(input)', kind: 'control', exits: ['return'] },
			{ label: 'input', kind: undefined, exits: undefined },
		]);
	});

	test('a value definition does not take the parameters of the lambda inside it', async () => {
		const source = 'mix : Double -> Double\nmix input = f\n  where\n    sum : Double\n    sum = foldl (\\acc, s => acc + s) 0 input\n    f : Double\n    f = sum\n';
		const language = await loadLanguage(wasmDirs, 'idris');
		const graph = readGraph(source, language, tableFor('idris', language), 0);
		assert.ok(graph);

		const where = graph.boxes.find(box => box.kind === 'binding')?.branches?.[0].graph;
		assert.deepStrictEqual(where?.boxes.filter(box => box.kind === undefined && box.outlets.includes('sum')).map(box => box.label), ['sum = foldl (\\acc, s => acc + s) 0 input']);
	});

	test('a parameter node type does not make the name of the function a parameter', async () => {
		const source = '---- MODULE Mixer ----\nMix(input, gain) ==\n    LET f(x) == x * gain\n    IN f(input)\n====\n';
		const language = await loadLanguage(wasmDirs, 'tlaplus');
		const graph = readGraph(source, language, tableFor('tlaplus', language), 0);
		assert.ok(graph);

		assert.deepStrictEqual(graph.boxes[0].outlets, ['input', 'gain']);
	});

	test('a statement that lists its parts flat still writes its first operand', async () => {
		const source = 'int mix(int n, int gain) {\n    int sum = 0;\n    sum += n.at(1) * gain;\n    return sum;\n}\n';
		const language = await loadLanguage(wasmDirs, 'func');
		const graph = readGraph(source, language, tableFor('func', language), source.indexOf('sum'));
		assert.ok(graph);

		assert.deepStrictEqual(graph.boxes.map(box => ({ label: box.label, outlets: box.outlets })), [
			{ label: 'in', outlets: ['n', 'gain'] },
			{ label: 'int sum = 0;', outlets: ['sum'] },
			{ label: '.at(1)', outlets: ['.at(1)'] },
			{ label: 'sum += n.at(1) * gain;', outlets: ['sum'] },
			{ label: 'return sum;', outlets: [] },
		]);
	});

	test('a ternary at the end of a function is a control box with a branch for each side', async () => {
		const source = 'function mix(sum, f, y) = sum > 1 ? clamp(sum) : f(y);\n';
		const language = await loadLanguage(wasmDirs, 'openscad');
		const graph = readGraph(source, language, tableFor('openscad', language), source.indexOf('sum'));
		assert.ok(graph);

		assert.deepStrictEqual(graph.boxes.map(box => ({ kind: box.kind, inlets: box.inlets })), [
			{ kind: undefined, inlets: [] },
			{ kind: 'control', inlets: ['sum', 'f', 'y'] },
		]);
	});

	test('a conditional value under a return or an expression statement stays one box, and the return still leaves', async () => {
		const boxes = async (id: string, source: string) => {
			const language = await loadLanguage(wasmDirs, grammarFor(id));
			return readGraph(source, language, tableFor(id, language), source.indexOf('main'))?.boxes.slice(1).map(box => ({ kind: box.kind, leaves: box.leaves }));
		};
		const leaves = [{ kind: undefined, leaves: true }];
		assert.deepStrictEqual({
			typescript: await boxes('typescript', 'function main(a: number) { return a ? 1 : 2; }'),
			c: await boxes('c', 'int main(int a) { return a ? 1 : 2; }'),
			python: await boxes('python', 'def main(a):\n    return 1 if a else 2\n'),
		}, { typescript: leaves, c: leaves, python: leaves });
	});

	test('a return written as a bare token before its statement makes the branch leave', async () => {
		const source = 'class Mixer {\n  public function mix(sum:Float):Float {\n    if (sum > 1) {\n      return clamp(sum);\n    }\n    return sum;\n  }\n}\n';
		const language = await loadLanguage(wasmDirs, 'haxe');
		const graph = readGraph(source, language, tableFor('haxe', language), source.indexOf('if'));
		assert.ok(graph);

		assert.deepStrictEqual(graph.boxes.map(box => ({ kind: box.kind, exits: box.exits })), [
			{ kind: undefined, exits: undefined },
			{ kind: 'control', exits: ['return'] },
			{ kind: undefined, exits: undefined },
		]);
	});

	test('a loop reads the variable it walks over, even when that variable node has a name field', async () => {
		const source = 'def mix [input: list<float>] {\n  mut sum = 0.0\n  for s in $input {\n    $sum += $s\n  }\n}\n';
		const language = await loadLanguage(wasmDirs, 'nu');
		const graph = readGraph(source, language, tableFor('nu', language), source.indexOf('sum'));
		assert.ok(graph);

		assert.deepStrictEqual(graph.boxes.map(box => ({ kind: box.kind, inlets: box.inlets })), [
			{ kind: undefined, inlets: [] },
			{ kind: undefined, inlets: [] },
			{ kind: 'control', inlets: ['input', 'sum'] },
		]);
	});

	test('a write that sets its last operand writes the target after =>', async () => {
		const source = 'fun float mix(float input[], float gain) {\n    input[0] * gain => float sum;\n    sum => float y;\n    return y;\n}\n';
		const language = await loadLanguage(wasmDirs, 'chuck');
		const graph = readGraph(source, language, tableFor('chuck', language), source.indexOf('sum'));
		assert.ok(graph);

		assert.deepStrictEqual(graph.boxes.map(box => ({ inlets: box.inlets, outlets: box.outlets })), [
			{ inlets: [], outlets: ['input', 'gain'] },
			{ inlets: ['input', 'gain'], outlets: ['sum'] },
			{ inlets: ['sum'], outlets: ['y'] },
			{ inlets: ['y'], outlets: [] },
		]);
	});

	test('a Python file without a function reads its top-level statements as a script graph', async () => {
		const source = 'import os\nx = 1\nprint(x)\n';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'python'), languages.python, 0);
		assert.ok(graph);

		assert.deepStrictEqual({ ...withoutRanges(graph), script: graph.script }, {
			name: '(top level)',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: [] },
				{ id: 1, label: 'import os', inlets: [], outlets: [] },
				{ id: 2, label: 'x = 1', inlets: [], outlets: ['x'] },
				{ id: 3, label: 'print', inlets: ['x'], outlets: [] },
			],
			cords: [{ from: 2, to: 3, name: 'x' }],
			script: true,
		});
	});

	test('the cursor outside a function reads the script graph, inside it the function graph', async () => {
		const source = 'const a = 1;\nconsole.log(a);\nfunction f(b: number) { return b; }\n';
		const language = await loadLanguage(wasmDirs, 'typescript');
		const outside = readGraph(source, language, languages.typescript, 0);
		const inside = readGraph(source, language, languages.typescript, source.indexOf('return'));
		assert.ok(outside);
		assert.ok(inside);

		assert.deepStrictEqual([{ ...withoutRanges(outside), script: outside.script }, { ...withoutRanges(inside), script: inside.script }], [{
			name: '(top level)',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: [] },
				{ id: 1, label: 'const a = 1;', inlets: [], outlets: ['a'] },
				{ id: 2, label: 'console.log', inlets: ['a'], outlets: [] },
			],
			cords: [{ from: 1, to: 2, name: 'a' }],
			script: true,
		}, {
			name: 'f',
			boxes: [
				{ id: 0, label: 'in', inlets: [], outlets: ['b'] },
				{ id: 1, label: 'return b;', inlets: ['b'], outlets: [] },
			],
			cords: [{ from: 0, to: 1, name: 'b' }],
			script: undefined,
		}]);
	});

	test('a shell script without a function reads as a script graph', async () => {
		const graph = readGraph('x=1\necho $x\n', await loadLanguage(wasmDirs, 'bash'), languages.shellscript, 0);
		assert.ok(graph);

		assert.deepStrictEqual({ script: graph.script, boxes: graph.boxes.map(box => ({ label: box.label, inlets: box.inlets, outlets: box.outlets })) }, {
			script: true,
			boxes: [
				{ label: 'in', inlets: [], outlets: [] },
				{ label: 'x=1', inlets: [], outlets: ['x'] },
				{ label: 'echo', inlets: ['x'], outlets: [] },
			],
		});
	});

	test('a callback and a function value stay in the script graph as function boxes, a class with methods does not', async () => {
		const source = 'app.get("/", (req, res) => res.send(1));\nconst f = (x: number) => x;\nclass A { m() { return 1; } }\nlog(1);\n';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);
		assert.deepStrictEqual({ script: graph?.script, labels: graph?.boxes.map(box => box.label) }, { script: true, labels: ['in', '(req, res) => res.send(1)', 'app.get', '(x: number) => x', 'const f = (x: number) => x;', 'log'] });
	});

	test('a file with only functions and the cursor before the first one still reads the first function', async () => {
		const source = '\nfunction checkout(cartId: string) {\n\treturn render(cartId);\n}\n';
		const graph = readGraph(source, await loadLanguage(wasmDirs, 'typescript'), languages.typescript, 0);
		assert.ok(graph);

		assert.deepStrictEqual({ name: graph.name, script: graph.script }, { name: 'checkout', script: undefined });
	});

	test('loads a grammar after a failed load of it', async () => {
		// Zig is only in the grammars folder, so the first load fails; the second must not get the cached failure.
		await assert.rejects(loadLanguage([vsCodeWasmDir], 'zig'));
		assert.ok(await loadLanguage(wasmDirs, 'zig'));
	});
});
