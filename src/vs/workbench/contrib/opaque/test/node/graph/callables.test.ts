/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import * as path from '../../../../../../base/common/path.js';
import { assignmentForm, assignmentText } from '../../../common/graph/assignments.js';
import { callableNames, callLine, callStyle } from '../../../common/graph/callables.js';
import { notAboveSource, notBelowTarget } from '../../../common/graph/edit.js';
import type { Box } from '../../../common/graph/graph.js';
import { languages } from '../../../common/graph/languages.js';
import { loadLanguage, withTree } from './graphLoader.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

const wasmDirs = [path.join(process.cwd(), 'node_modules/@vscode/tree-sitter-wasm/wasm'), path.join(process.cwd(), 'extensions/opaque-graph/grammars')];

suite('Opaque - Graph drop on empty space', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('names a new call can use: the file\'s functions, inner ones too, then imported names', async () => {
		const typescript = `import { total, type Shape } from './math';
function mix(a: number, shape: Shape) {
	const inner = (x: number) => x * 2;
	return inner(total(a));
}
const loose = () => 1;`;
		const python = `from math import floor
def mix(a):
    return floor(a)
`;
		const read = async (source: string, id: 'typescript' | 'python') => withTree(source, await loadLanguage(wasmDirs, id), root => callableNames(root, languages[id]));
		assert.deepStrictEqual({ typescript: await read(typescript, 'typescript'), python: await read(python, 'python') }, {
			typescript: [{ name: 'mix', from: 'file' }, { name: 'inner', from: 'file' }, { name: 'loose', from: 'file' }, { name: 'total', from: 'import' }],
			python: [{ name: 'mix', from: 'file' }, { name: 'floor', from: 'import' }],
		});
	});

	test('a call line ends with a semicolon only when its neighbour does', () => {
		assert.deepStrictEqual([callLine('f', 'v', 'const v = 0.5;'), callLine('print', 'v', 'v = 0.5')], ['f(v);', 'print(v)']);
	});

	test('a call line in a Lisp-like language is a list with no semicolon', () => {
		assert.deepStrictEqual(callLine('f', 'v', '(define v 1);', 'list'), '(f v)');
	});

	test('a line that uses a value never goes above the box that makes it', () => {
		const box = (id: number): Box => ({ id } as Box);
		const boxes = [box(0), box(1), box(2), box(3)];
		assert.deepStrictEqual(
			[notAboveSource(boxes, boxes[1], 2).id, notAboveSource(boxes, boxes[2], 2).id, notAboveSource(boxes, boxes[3], 2).id, notAboveSource(boxes, boxes[0], 0).id],
			[2, 2, 3, 0]);
	});

	test('a line that makes the value of an inlet never goes below the box that reads it', () => {
		const box = (id: number): Box => ({ id } as Box);
		const boxes = [box(0), box(1), box(2), box(3)];
		assert.deepStrictEqual(
			[notBelowTarget(boxes, boxes[1], 2).id, notBelowTarget(boxes, boxes[2], 2).id, notBelowTarget(boxes, boxes[3], 2).id, notBelowTarget(boxes, boxes[0], 0).id],
			[1, 1, 1, 0]);
	});

	test('a new variable is written in the form of the language, with the place of its value', () => {
		assert.deepStrictEqual([assignmentText('const {name} = {value};', 'v', ''), assignmentText('{name} = {value}', 'v', 'f()')], [{ text: 'const v = ;', valueAt: 10 }, { text: 'v = f()', valueAt: 4 }]);
	});

	test('a call is written in the call style of the language', () => {
		const D = String.fromCharCode(36);
		const scheme = { ...languages.typescript, calls: ['list'], forms: { lists: ['list'], heads: { lambda: 'lambda' as const } } };
		const fish = { ...languages.typescript, forms: { lists: ['command'], heads: {} } };
		assert.deepStrictEqual(
			[languages.typescript, scheme, languages.shellscript, fish, languages.python].map(table => callStyle(table)),
			['brackets', 'list', 'command', 'command', 'brackets']);
		assert.strictEqual(callLine('f', 'v', '', 'command'), 'f ' + D + 'v');
		assert.deepStrictEqual([callLine('f', '', '', 'list'), callLine('f', '', '', 'brackets'), assignmentText(assignmentForm('scheme') ?? '', 'w', callLine('f', '', '', 'list')).text], ['(f)', 'f()', '(define w (f))']);
	});
});
