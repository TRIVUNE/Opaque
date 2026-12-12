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
		assert.deepStrictEqual(await fileOf('go', source), { boxes: ['function a', 'function b', 'import fmt'], cords: ['a>b'] });
	});

	test('a file with no functions has only import boxes, an empty file has no boxes', async () => {
		assert.deepStrictEqual(await fileOf('typescript', `import a from './a';\nconst x = 1;`), { boxes: ['import ./a'], cords: [] });
		assert.deepStrictEqual(await fileOf('typescript', ''), { boxes: [], cords: [] });
	});
});
