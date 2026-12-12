/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import * as path from '../../../../../../base/common/path.js';
import { fileGraph } from '../../../common/graph/fileGraph.js';
import type { Graph } from '../../../common/graph/graph.js';
import { grammarFor, loadLanguage, tableFor, withTree } from './graphLoader.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

const vsCodeWasmDir = path.join(process.cwd(), 'node_modules/@vscode/tree-sitter-wasm/wasm');
const grammarsDir = path.join(process.cwd(), 'extensions/opaque-graph/grammars');
const wasmDirs = [vsCodeWasmDir, grammarsDir];

/** What a graph shows: its boxes as "kind label" (a holder's methods nested), and its cords as "from>to". */
interface Summary {
	boxes: (string | Summary)[];
	cords: string[];
}

function summarize(graph: Graph): Summary {
	const boxes = graph.boxes.map(box => box.branches ? { ...summarize(box.branches[0].graph), holder: `${box.kind} ${box.label}` } : `${box.kind ?? 'import'} ${box.label}`);
	const cords = graph.cords.map(cord => `${graph.boxes.find(box => box.id === cord.from)?.label}>${graph.boxes.find(box => box.id === cord.to)?.label}`);
	return { boxes, cords };
}

async function fileOf(languageId: string, source: string): Promise<Summary | undefined> {
	const language = await loadLanguage(wasmDirs, grammarFor(languageId));
	return withTree(source, language, root => summarize(fileGraph(root, tableFor(languageId, language), 'file')));
}

suite('Opaque - Graph file', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('TypeScript: functions, a call cord, a class of methods and an import', async () => {
		const source = `import { x } from './x';\nfunction a() { b(); }\nfunction b() { }\nclass C { m() { this.n(); } n() { } }`;
		assert.deepStrictEqual(await fileOf('typescript', source), {
			boxes: ['function a', 'function b', { boxes: ['function m', 'function n'], cords: ['m>n'], holder: 'control C' } as unknown as Summary, 'import ./x'],
			cords: ['a>b'],
		});
	});

	test('Python: a def calling a def, a class with a method and an import', async () => {
		const source = `import os\ndef a():\n    b()\ndef b():\n    pass\nclass C:\n    def m(self):\n        pass`;
		assert.deepStrictEqual(await fileOf('python', source), {
			boxes: ['function a', 'function b', { boxes: ['function m'], cords: [], holder: 'control C' } as unknown as Summary, 'import os'],
			cords: ['a>b'],
		});
	});

	test('Go: functions and a call cord, with an import', async () => {
		const source = `package main\nimport "fmt"\nfunc a() { b() }\nfunc b() { fmt.Println() }`;
		assert.deepStrictEqual(await fileOf('go', source), { boxes: ['function a', 'function b', 'import fmt'], cords: ['a>b', 'fmt>b'] });
	});

	test('a function has its parameters as inlets and its calls as outlets, an import box its local names with a cord to each user', async () => {
		const source = `import { add as plus, sub } from './math';\nfunction run(a: number, b: number) { help(); help(); run(a, b); return plus(a, b); }\nfunction help() { }\nclass C { m(x: number) { return plus(x, 1); } }`;
		const language = await loadLanguage(wasmDirs, grammarFor('typescript'));
		const graph = withTree(source, language, root => fileGraph(root, tableFor('typescript', language), 'file'))!;
		assert.deepStrictEqual({
			ports: graph.boxes.map(box => [box.label, box.inlets, box.outlets]),
			cords: graph.cords.map(cord => [cord.from, cord.to, cord.name]),
		}, {
			ports: [['run', ['a', 'b'], ['help', 'run']], ['help', [], []], ['C', [], []], ['./math', [], ['plus', 'sub']]],
			cords: [[1, 2, 'help'], [1, 1, 'run'], [4, 1, 'plus'], [4, 3, 'plus']],
		});
	});

	test('orders calls as they run, inner before outer and a repeated name at its first place, and numbers the cords of 2 or more callees', async () => {
		const source = `function nested() { a(b()); }\nfunction sequence() { c(); a(); c(); }\nfunction single() { a(); a(); }\nfunction a(x: number) { }\nfunction b() { }\nfunction c() { }`;
		const language = await loadLanguage(wasmDirs, grammarFor('typescript'));
		const graph = withTree(source, language, root => fileGraph(root, tableFor('typescript', language), 'file'))!;
		assert.deepStrictEqual({
			outlets: graph.boxes.slice(0, 3).map(box => box.outlets),
			cords: graph.cords.map(cord => [cord.from, cord.name, cord.order]),
		}, {
			outlets: [['b', 'a'], ['c', 'a'], ['a']],
			cords: [[1, 'b', 1], [1, 'a', 2], [2, 'c', 1], [2, 'a', 2], [3, 'a', undefined]],
		});
	});

	test('a call inside a callback is a call of the function around it, a call inside a stored function is not', async () => {
		const source = `function run(xs: number[]) { xs.forEach(x => save(x)); const later = () => load(); }\nfunction save(x: number) { }\nfunction load() { }`;
		assert.deepStrictEqual((await fileOf('typescript', source))?.cords, ['run>save']);
	});

	test('marks the cord of an import used only as a type, and keeps its ports', async () => {
		const source = `import { T, v } from './m';\nfunction f(a: T) { v(); }`;
		const language = await loadLanguage(wasmDirs, grammarFor('typescript'));
		const graph = withTree(source, language, root => fileGraph(root, tableFor('typescript', language), 'file'))!;
		assert.deepStrictEqual({ cords: graph.cords, outlets: graph.boxes[1].outlets }, {
			cords: [{ from: 2, to: 1, name: 'T', typeOnly: true }, { from: 2, to: 1, name: 'v' }],
			outlets: ['T', 'v'],
		});
	});

	test('a file with no functions has only import boxes, an empty file has no boxes', async () => {
		assert.deepStrictEqual(await fileOf('typescript', `import a from './a';\nconst x = 1;`), { boxes: ['import ./a'], cords: [] });
		assert.deepStrictEqual(await fileOf('typescript', ''), { boxes: [], cords: [] });
	});
});
