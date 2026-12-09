/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import * as path from '../../../../../../base/common/path.js';
import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import { addArgument, deleteBox, insertLine, removeArgument, renameInlet, setPortLine, type TextEdit } from '../../../common/graph/edit.js';
import type { Box, Graph } from '../../../common/graph/graph.js';
import { languages, type LanguageTable } from '../../../common/graph/languages.js';
import type { PortLine } from '../../../common/graph/ports.js';
import { loadLanguage, readGraph, withTree } from './graphLoader.js';
import { applyEdits } from './samples.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

const vsCodeWasmDir = path.join(process.cwd(), 'node_modules/@vscode/tree-sitter-wasm/wasm');
const grammarsDir = path.join(process.cwd(), 'extensions/opaque-graph/grammars');
const wasmDirs = [vsCodeWasmDir, grammarsDir];

const typescriptSource = `function mix(input: number[], gain: number) {
	const sum = total(input);
	const y = scale(sum, 2);
	return y;
}`;

const haskellSource = `mix input gain = f y
  where
    y = scale input gain`;

const ports: PortLine = { inlets: [{ name: 'a', type: 'number' }], outlets: [{ name: 'c' }] };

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

/** The source after the line is inserted, with `typed` written at the returned cursor as the user would; undefined without a line. */
function typeLine(source: string, line: { edit: TextEdit; cursor: number } | undefined, typed: string): string | undefined {
	if (!line) {
		return undefined;
	}
	const text = applyEdits(source, [line.edit]);
	return text.slice(0, line.cursor) + typed + text.slice(line.cursor);
}

async function readTestGraph(source: string, languageId: string, table: LanguageTable): Promise<{ language: TreeSitter.Language; graph: Graph }> {
	const language = await loadLanguage(wasmDirs, languageId);
	const graph = readGraph(source, language, table, 0);
	assert.ok(graph);
	return { language, graph };
}

suite('Opaque - Graph edit', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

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

	test('inserts an empty line after a box, indented like it, with the cursor after the indentation', async () => {
		const { graph } = await readTestGraph(typescriptSource, 'typescript', languages.typescript);
		const after = findBox(graph, 'total');
		assert.ok(after);

		assert.deepStrictEqual(typeLine(typescriptSource, insertLine(typescriptSource, after, undefined), 'clamp(sum);'), `function mix(input: number[], gain: number) {
	const sum = total(input);
	clamp(sum);
	const y = scale(sum, 2);
	return y;
}`);
	});

	test('inserts a line before the first statement for the parameters box, and none in an empty body', async () => {
		const { graph } = await readTestGraph(typescriptSource, 'typescript', languages.typescript);
		const parameters = findBox(graph, 'in');
		const firstStatement = findBox(graph, 'total');
		assert.ok(parameters);
		assert.ok(firstStatement);

		assert.deepStrictEqual([
			typeLine(typescriptSource, insertLine(typescriptSource, parameters, firstStatement), 'clamp(sum);'),
			insertLine('function mix() {\n}', parameters, undefined),
		], [`function mix(input: number[], gain: number) {
	clamp(sum);
	const sum = total(input);
	const y = scale(sum, 2);
	return y;
}`, undefined]);
	});

	test('inserts a Python line at the indentation of the box it follows, also at the end of the file', async () => {
		const source = `def mix(input, gain):
    if gain > 1:
        sum = total(input)
    return sum`;
		const { graph } = await readTestGraph(source, 'python', languages.python);
		const control = graph.boxes.find(box => box.kind === 'control');
		const last = graph.boxes.at(-1);
		assert.ok(control);
		assert.ok(last);

		assert.deepStrictEqual([
			typeLine(source, insertLine(source, control, undefined), 'z = clamp(sum)'),
			typeLine(source, insertLine(source, last, undefined), 'z = clamp(sum)'),
		], [`def mix(input, gain):
    if gain > 1:
        sum = total(input)
    z = clamp(sum)
    return sum`, `def mix(input, gain):
    if gain > 1:
        sum = total(input)
    return sum
    z = clamp(sum)`]);
	});

	test('inserts a line with the source\'s CRLF line break', async () => {
		const source = 'fn mix(input: &[f32], gain: f32) -> f32 {\r\n    let sum = total(input);\r\n    scale(sum, gain)\r\n}';
		const { graph } = await readTestGraph(source, 'rust', languages.rust);
		const after = findBox(graph, 'total');
		assert.ok(after);

		assert.deepStrictEqual(typeLine(source, insertLine(source, after, undefined), 'clamp(sum);'),
			'fn mix(input: &[f32], gain: f32) -> f32 {\r\n    let sum = total(input);\r\n    clamp(sum);\r\n    scale(sum, gain)\r\n}');
	});

	test('writes a port line above the box, indented like it, with the language\'s comment mark', async () => {
		const { graph } = await readTestGraph(typescriptSource, 'typescript', languages.typescript);
		const box = findBox(graph, 'total');
		assert.ok(box);

		assert.deepStrictEqual(applyEdits(typescriptSource, [setPortLine(typescriptSource, box, ports, '//')]), `function mix(input: number[], gain: number) {
	// opx in(a: number) out(c)
	const sum = total(input);
	const y = scale(sum, 2);
	return y;
}`);
	});

	test('writes a Python port line at the indentation of the box', async () => {
		const source = `def mix(input, gain):
    if gain > 1:
        sum = total(input)
    return sum`;
		const { graph } = await readTestGraph(source, 'python', languages.python);
		const box = findBox(graph, 'total');
		assert.ok(box);

		assert.deepStrictEqual(applyEdits(source, [setPortLine(source, box, ports, '#')]), `def mix(input, gain):
    if gain > 1:
        # opx in(a: number) out(c)
        sum = total(input)
    return sum`);
	});

	test('replaces the port line above the box', async () => {
		const source = `function mix(input: number[]) {
	// opx in(x) out(y)
	const sum = total(input);
}`;
		const { graph } = await readTestGraph(source, 'typescript', languages.typescript);
		const box = findBox(graph, 'const sum = total(input);');
		assert.ok(box);

		assert.deepStrictEqual(applyEdits(source, [setPortLine(source, box, ports, '//')]), `function mix(input: number[]) {
	// opx in(a: number) out(c)
	const sum = total(input);
}`);
	});

	test('removes the port line above the box, and nothing when there is none', async () => {
		const source = `function mix(input: number[]) {
	// opx in(x) out(y)
	const sum = total(input);
}`;
		const { graph } = await readTestGraph(source, 'typescript', languages.typescript);
		const box = findBox(graph, 'const sum = total(input);');
		const bare = findBox(graph, 'in');
		assert.ok(box);
		assert.ok(bare);

		assert.deepStrictEqual([
			applyEdits(source, [setPortLine(source, box, undefined, '//')]),
			setPortLine(typescriptSource, bare, undefined, '//'),
		], [`function mix(input: number[]) {
	const sum = total(input);
}`, { start: bare.start, end: bare.start, text: '' }]);
	});

	test('writes a port line into a CRLF source with its own line break', async () => {
		const source = 'fn mix(input: &[f32], gain: f32) -> f32 {\r\n    let sum = total(input);\r\n    scale(sum, gain)\r\n}';
		const { graph } = await readTestGraph(source, 'rust', languages.rust);
		const box = findBox(graph, 'total');
		assert.ok(box);

		assert.deepStrictEqual(applyEdits(source, [setPortLine(source, box, ports, '//')]),
			'fn mix(input: &[f32], gain: f32) -> f32 {\r\n    // opx in(a: number) out(c)\r\n    let sum = total(input);\r\n    scale(sum, gain)\r\n}');
	});
});
