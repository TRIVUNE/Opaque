/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import * as path from '../../../../../../base/common/path.js';
import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import { addArgument, canHavePortLine, defaultAnchor, deleteBox, insertLine, nameValue, removeArgument, removeLine, renameInlet, setPortLine, startsItsLine, statementOfBox, type TextEdit } from '../../../common/graph/edit.js';
import { freeValueName } from '../../../common/graph/assignments.js';
import { collectIdentifiers } from '../../../common/graph/reader/tree.js';
import type { Box, Graph } from '../../../common/graph/graph.js';
import { languages, type LanguageTable } from '../../../common/graph/languages.js';
import type { PortLine } from '../../../common/graph/ports.js';
import { loadLanguage, readGraph, tableFor, withTree } from './graphLoader.js';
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

/** The insertLine edit for `after`, computed on a tree of `source`. */
function placeLine(source: string, language: TreeSitter.Language, table: LanguageTable, after: Box, firstStatement: Box | undefined, valueName?: string): { edit: TextEdit; cursor: number; name?: { start: number; end: number } } | undefined {
	return withTree(source, language, root => insertLine(source, root, table, after, firstStatement, valueName));
}

/** The text after the edit, the inserted name's text, and the text from the cursor to the line end. */
function snapshotLine(source: string, line: { edit: TextEdit; cursor: number; name?: { start: number; end: number } } | undefined): { text: string; name: string | undefined; rest: string } | undefined {
	if (!line) {
		return undefined;
	}
	const text = applyEdits(source, [line.edit]);
	const lineEnd = text.indexOf('\n', line.cursor);
	return {
		text,
		name: line.name ? text.slice(line.name.start, line.name.end) : undefined,
		rest: text.slice(line.cursor, lineEnd < 0 ? text.length : lineEnd),
	};
}

/** The text after a line is inserted for the first binding box of `source` (read from `offset`), with `typed` written at the cursor. */
async function typeAfterBinding(source: string, languageId: string, offset: number, typed: string): Promise<string | undefined> {
	const language = await loadLanguage(wasmDirs, languageId);
	const table = tableFor(languageId, language);
	const after = readGraph(source, language, table, offset)?.boxes.find(box => box.kind === 'binding');
	assert.ok(after);
	return typeLine(source, placeLine(source, language, table, after, undefined), typed);
}

/** The snapshot of the line inserted after the first binding box of `source` (read from `offset`), shaped with `valueName`. */
async function nameAfterBinding(source: string, languageId: string, offset: number, valueName: string): Promise<{ text: string; name: string | undefined; rest: string } | undefined> {
	const language = await loadLanguage(wasmDirs, languageId);
	const table = tableFor(languageId, language);
	const after = readGraph(source, language, table, offset)?.boxes.find(box => box.kind === 'binding');
	assert.ok(after);
	return withTree(source, language, root => snapshotLine(source, insertLine(source, root, table, after, undefined, valueName)));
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
		const { language, graph } = await readTestGraph(typescriptSource, 'typescript', languages.typescript);
		const after = findBox(graph, 'total');
		assert.ok(after);

		assert.deepStrictEqual(typeLine(typescriptSource, placeLine(typescriptSource, language, languages.typescript, after, undefined), 'clamp(sum);'), `function mix(input: number[], gain: number) {
	const sum = total(input);
	clamp(sum);
	const y = scale(sum, 2);
	return y;
}`);
	});

	test('inserts a line before the first statement for the parameters box, and none in an empty body', async () => {
		const { language, graph } = await readTestGraph(typescriptSource, 'typescript', languages.typescript);
		const parameters = findBox(graph, 'in');
		const firstStatement = findBox(graph, 'total');
		assert.ok(parameters);
		assert.ok(firstStatement);

		assert.deepStrictEqual([
			typeLine(typescriptSource, placeLine(typescriptSource, language, languages.typescript, parameters, firstStatement), 'clamp(sum);'),
			placeLine('function mix() {\n}', language, languages.typescript, parameters, undefined),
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
		const { language, graph } = await readTestGraph(source, 'python', languages.python);
		const control = graph.boxes.find(box => box.kind === 'control');
		const last = graph.boxes.at(-1);
		assert.ok(control);
		assert.ok(last);

		assert.deepStrictEqual([
			typeLine(source, placeLine(source, language, languages.python, control, undefined), 'z = clamp(sum)'),
			typeLine(source, placeLine(source, language, languages.python, last, undefined), 'z = clamp(sum)'),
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

	test('inserts a line inside the enclosing form of a Lisp, before the closing brackets that end the line', async () => {
		const source = `(defn mix [input gain]
  (let [sum (total input)]
    (scale sum 2)))`;
		const language = await loadLanguage(wasmDirs, 'clojure');
		const table = tableFor('clojure', language);
		const graph = readGraph(source, language, table, 0);
		const after = graph && findBox(graph, 'scale');
		assert.ok(after);

		assert.deepStrictEqual(typeLine(source, placeLine(source, language, table, after, undefined), '(clamp sum)'), `(defn mix [input gain]
  (let [sum (total input)]
    (scale sum 2)
    (clamp sum)))`);
	});

	test('inserts a line inside a Haskell where, after its last binding and indented like it', async () => {
		const source = `mix input gain = f y
  where
    f = \\x -> x * gain
    y = scale input gain
`;
		const language = await loadLanguage(wasmDirs, 'haskell');
		const table = languages.haskell;
		const graph = readGraph(source, language, table, 0);
		const after = graph?.boxes.find(box => box.kind === 'binding');
		assert.ok(after);

		assert.deepStrictEqual(typeLine(source, placeLine(source, language, table, after, undefined), 'z = y'), `mix input gain = f y
  where
    f = \\x -> x * gain
    y = scale input gain
    z = y
`);
	});

	test('inserts a line inside a Nix let, after its last binding and before the in', async () => {
		const source = `{ lib }:
{
  mix = input: gain:
    let
      f = x: x * gain;
      y = f input;
    in
    f y;
}`;
		const language = await loadLanguage(wasmDirs, 'nix');
		const table = tableFor('nix', language);
		const graph = readGraph(source, language, table, source.indexOf('f = '));
		const after = graph?.boxes.find(box => box.kind === 'binding');
		assert.ok(after);

		assert.deepStrictEqual(typeLine(source, placeLine(source, language, table, after, undefined), 'z = y;'), `{ lib }:
{
  mix = input: gain:
    let
      f = x: x * gain;
      y = f input;
      z = y;
    in
    f y;
}`);
	});

	test('adds a link before the body of an OCaml let chain', async () => {
		const source = 'let mix input gain =\n  let sum = total input in\n  let y = scale sum gain in\n  f y\n';
		assert.deepStrictEqual(await typeAfterBinding(source, 'ocaml', 0, 'z = y'), 'let mix input gain =\n  let sum = total input in\n  let y = scale sum gain in\n  let z = y in\n  f y\n');
	});

	test('adds a link before the body of a Jsonnet local chain', async () => {
		const source = 'local mix(input, gain) =\n  local sum = total(input);\n  local y = scale(sum, gain);\n  f(y);\n\n{ result: mix([1], 2) }\n';
		assert.deepStrictEqual(await typeAfterBinding(source, 'jsonnet', 0, 'z = y'), 'local mix(input, gain) =\n  local sum = total(input);\n  local y = scale(sum, gain);\n  local z = y;\n  f(y);\n\n{ result: mix([1], 2) }\n');
	});

	test('adds a nested let before the body of a Pkl let chain', async () => {
		const source = 'function mix(input: List<Float>, gain: Float): Float =\n  let (sum = total(input))\n    let (y = scale(sum, gain))\n      f.apply(y)\n';
		assert.deepStrictEqual(await typeAfterBinding(source, 'pkl', 0, 'z = y'), 'function mix(input: List<Float>, gain: Float): Float =\n  let (sum = total(input))\n    let (y = scale(sum, gain))\n      let (z = y)\n      f.apply(y)\n');
	});

	test('adds a link before the body of a Nickel let chain', async () => {
		const source = 'let mix = fun input gain =>\n  let sum = total input in\n  let y = scale sum gain in\n  f y\nin\nmix [1] 2\n';
		assert.deepStrictEqual(await typeAfterBinding(source, 'nickel', 0, 'z = y'), 'let mix = fun input gain =>\n  let sum = total input in\n  let y = scale sum gain in\n  let z = y in\n  f y\nin\nmix [1] 2\n');
	});

	test('adds the missing comma after the last binding of an OpenSCAD let group', async () => {
		const source = 'function mix(x) =\n    let (\n        a = x * 2,\n        b = a + 1\n    )\n    a + b;\n';
		assert.deepStrictEqual(await typeAfterBinding(source, 'openscad', 0, 'c = b'), 'function mix(x) =\n    let (\n        a = x * 2,\n        b = a + 1,\n        c = b\n    )\n    a + b;\n');
	});

	test('inserts a line inside an Agda where with an even number of bindings', async () => {
		const source = 'module M where\n\nmix : Float → Float\nmix input = f y\n  where\n    f = λ x → x\n    y = input\n';
		assert.deepStrictEqual(await typeAfterBinding(source, 'agda', source.indexOf('mix input'), 'z = y'), 'module M where\n\nmix : Float → Float\nmix input = f y\n  where\n    f = λ x → x\n    y = input\n    z = y\n');
	});

	test('inserts a line inside a Faust with block, after its last definition', async () => {
		const source = 'mix(input, gain) = f(y)\nwith {\n    f = \\(x).(x * gain);\n    y = input / 2;\n};\n';
		assert.deepStrictEqual(await typeAfterBinding(source, 'faust', 0, 'z = y;'), 'mix(input, gain) = f(y)\nwith {\n    f = \\(x).(x * gain);\n    y = input / 2;\n    z = y;\n};\n');
	});

	test('adds a pair to a Clarity let, before the bracket that closes its pairs', async () => {
		const source = '(define-private (mix (input uint) (gain uint))\n  (let ((sum (* input gain))\n        (y (/ sum u2)))\n    (+ sum y)))\n';
		assert.deepStrictEqual(await typeAfterBinding(source, 'clarity', 0, '(z y)'), '(define-private (mix (input uint) (gain uint))\n  (let ((sum (* input gain))\n        (y (/ sum u2))\n        (z y))\n    (+ sum y)))\n');
	});

	test('a new Haskell where binding is empty and named value1, with the name selected', async () => {
		const source = 'mix input gain = f y\n  where\n    f = \\x -> x * gain\n    y = scale input gain\n';
		assert.deepStrictEqual(await nameAfterBinding(source, 'haskell', 0, 'value1'), {
			text: 'mix input gain = f y\n  where\n    f = \\x -> x * gain\n    y = scale input gain\n    value1 = \n',
			name: 'value1',
			rest: '',
		});
	});

	test('a new Clarity let pair is an empty binding named value1, with the name selected', async () => {
		const source = '(define-private (mix (input uint) (gain uint))\n  (let ((sum (* input gain))\n        (y (/ sum u2)))\n    (+ sum y)))\n';
		assert.deepStrictEqual(await nameAfterBinding(source, 'clarity', 0, 'value1'), {
			text: '(define-private (mix (input uint) (gain uint))\n  (let ((sum (* input gain))\n        (y (/ sum u2))\n        (value1 ))\n    (+ sum y)))\n',
			name: 'value1',
			rest: '))',
		});
	});

	test('a new OCaml let link is an empty binding named value1, with the name selected', async () => {
		const source = 'let mix input gain =\n  let sum = total input in\n  let y = scale sum gain in\n  f y\n';
		assert.deepStrictEqual(await nameAfterBinding(source, 'ocaml', 0, 'value1'), {
			text: 'let mix input gain =\n  let sum = total input in\n  let y = scale sum gain in\n  let value1 =  in\n  f y\n',
			name: 'value1',
			rest: ' in',
		});
	});

	test('a new Faust with binding is an empty binding named value1, with the name selected', async () => {
		const source = 'mix(input, gain) = f(y)\nwith {\n    f = \\(x).(x * gain);\n    y = input / 2;\n};\n';
		assert.deepStrictEqual(await nameAfterBinding(source, 'faust', 0, 'value1'), {
			text: 'mix(input, gain) = f(y)\nwith {\n    f = \\(x).(x * gain);\n    y = input / 2;\n    value1 = ;\n};\n',
			name: 'value1',
			rest: ';',
		});
	});

	test('a plain language line stays empty when a value name is given', async () => {
		const { language, graph } = await readTestGraph(typescriptSource, 'typescript', languages.typescript);
		const after = findBox(graph, 'total');
		assert.ok(after);
		const plain = placeLine(typescriptSource, language, languages.typescript, after, undefined);
		assert.ok(plain);

		assert.deepStrictEqual(snapshotLine(typescriptSource, placeLine(typescriptSource, language, languages.typescript, after, undefined, 'value1')), {
			text: applyEdits(typescriptSource, [plain.edit]),
			name: undefined,
			rest: '',
		});
	});

	test('the statement of a box inside a Roc definition is the whole definition', async () => {
		const source = 'mix = |input, gain|\n    sum = List.walk(input, 0, |acc, s| acc + s * gain)\n    sum / 2\n';
		const language = await loadLanguage(wasmDirs, 'roc');
		const table = tableFor('roc', language);
		const lambda = readGraph(source, language, table, 0)?.boxes.find(box => box.label.startsWith('|acc'));
		assert.ok(lambda);
		const statement = withTree(source, language, root => statementOfBox(source, root, table, lambda)?.node.text);

		assert.deepStrictEqual(statement, 'sum = List.walk(input, 0, |acc, s| acc + s * gain)');
	});

	test('adds an argument inside the brackets of a Roc call, which has no argument list node', async () => {
		const source = 'mix = |input, gain|\n    y = scale(input)\n    y\n';
		const language = await loadLanguage(wasmDirs, 'roc');
		const table = tableFor('roc', language);
		const box = readGraph(source, language, table, 0)?.boxes.find(candidate => candidate.label.startsWith('scale'));
		assert.ok(box);
		const edits = withTree(source, language, root => addArgument(root, table, box, 'gain'));

		assert.deepStrictEqual(applyEdits(source, edits ?? []), 'mix = |input, gain|\n    y = scale(input, gain)\n    y\n');
	});

	test('adds a link before a body that shares the line of the last link', async () => {
		const source = 'let mix x =\n  let y = x * 2 in y + 1\n';
		assert.deepStrictEqual(await typeAfterBinding(source, 'ocaml', 0, 'z = y'), 'let mix x =\n  let y = x * 2 in let z = y in y + 1\n');
	});

	test('inserts a line after the whole statement of a box that sits inside an expression', async () => {
		const source = `mix(Input, Gain) ->
    Sum = lists:foldl(fun(S, Acc) -> Acc + S * Gain end, 0, Input),
    Sum / 2.`;
		const language = await loadLanguage(wasmDirs, 'erlang');
		const table = tableFor('erlang', language);
		const graph = readGraph(source, language, table, 0);
		const after = graph?.boxes.find(box => box.id > 0);
		assert.ok(after);

		assert.deepStrictEqual(typeLine(source, placeLine(source, language, table, after, undefined), 'Y = 1,'), `mix(Input, Gain) ->
    Sum = lists:foldl(fun(S, Acc) -> Acc + S * Gain end, 0, Input),
    Y = 1,
    Sum / 2.`);
	});

	test('inserts a line with the source\'s CRLF line break', async () => {
		const source = 'fn mix(input: &[f32], gain: f32) -> f32 {\r\n    let sum = total(input);\r\n    scale(sum, gain)\r\n}';
		const { language, graph } = await readTestGraph(source, 'rust', languages.rust);
		const after = findBox(graph, 'total');
		assert.ok(after);

		assert.deepStrictEqual(typeLine(source, placeLine(source, language, languages.rust, after, undefined), 'clamp(sum);'),
			'fn mix(input: &[f32], gain: f32) -> f32 {\r\n    let sum = total(input);\r\n    clamp(sum);\r\n    scale(sum, gain)\r\n}');
	});

	test('writes a port line above the box, indented like it, with the language\'s comment mark', async () => {
		const { graph } = await readTestGraph(typescriptSource, 'typescript', languages.typescript);
		const box = findBox(graph, 'total');
		assert.ok(box);

		assert.deepStrictEqual(applyEdits(typescriptSource, [setPortLine(typescriptSource, box, ports, '//')]), `function mix(input: number[], gain: number) {
	// opaque in(a: number) out(c)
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
        # opaque in(a: number) out(c)
        sum = total(input)
    return sum`);
	});

	test('replaces the port line above the box', async () => {
		const source = `function mix(input: number[]) {
	// opaque in(x) out(y)
	const sum = total(input);
}`;
		const { graph } = await readTestGraph(source, 'typescript', languages.typescript);
		const box = findBox(graph, 'const sum = total(input);');
		assert.ok(box);

		assert.deepStrictEqual(applyEdits(source, [setPortLine(source, box, ports, '//')]), `function mix(input: number[]) {
	// opaque in(a: number) out(c)
	const sum = total(input);
}`);
	});

	test('removes the port line above the box, and nothing when there is none', async () => {
		const source = `function mix(input: number[]) {
	// opaque in(x) out(y)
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
			'fn mix(input: &[f32], gain: f32) -> f32 {\r\n    // opaque in(a: number) out(c)\r\n    let sum = total(input);\r\n    scale(sum, gain)\r\n}');
	});

	test('nameValue writes the language assignment for a bare expression', async () => {
		const source = 'function f(x: number) {\n\tx + 0.5;\n\treturn x;\n}';
		const { language, graph } = await readTestGraph(source, 'typescript', languages.typescript);
		const edit = withTree(source, language, root => nameValue(source, root, languages.typescript, graph.boxes[1], 'value1', 'const {name} = {value};'));
		assert.ok(edit);
		assert.deepStrictEqual(applyEdits(source, [edit]), 'function f(x: number) {\n\tconst value1 = x + 0.5;\n\treturn x;\n}');
	});

	test('nameValue writes a Python assignment', async () => {
		const source = 'def f(x):\n    log(x)\n    return x';
		const { language, graph } = await readTestGraph(source, 'python', languages.python);
		const edit = withTree(source, language, root => nameValue(source, root, languages.python, graph.boxes[1], 'value2', '{name} = {value}'));
		assert.ok(edit);
		assert.deepStrictEqual(applyEdits(source, [edit]), 'def f(x):\n    value2 = log(x)\n    return x');
	});

	test('nameValue copies an assignment of the function when the language has no form', async () => {
		const source = 'package main\nfunc f(x int) {\n\ty := 2\n\tlog(x)\n}';
		const { language, graph } = await readTestGraph(source, 'go', languages.go);
		const box = findBox(graph, 'log');
		assert.ok(box);
		const edit = withTree(source, language, root => nameValue(source, root, languages.go, box, 'value1', undefined));
		assert.ok(edit);
		assert.deepStrictEqual(applyEdits(source, [edit]), 'package main\nfunc f(x int) {\n\ty := 2\n\tvalue1 := log(x)\n}');
	});

	test('nameValue refuses a box inside a larger statement, or with no form to copy', async () => {
		const source = 'function f(x: number) {\n\tfoo(bar(x));\n}';
		const { language, graph } = await readTestGraph(source, 'typescript', languages.typescript);
		const inner = findBox(graph, 'bar');
		assert.ok(inner);
		assert.strictEqual(withTree(source, language, root => nameValue(source, root, languages.typescript, inner, 'value1', 'const {name} = {value};')), undefined);
		const outer = findBox(graph, 'foo');
		assert.ok(outer);
		assert.strictEqual(withTree(source, language, root => nameValue(source, root, languages.typescript, outer, 'value1', undefined)), undefined);
	});

	test('a comment after code on the line above is not a port line, so it is kept', async () => {
		const source = 'function f(a: number) {\n\tfoo(a); // opaque in() out(z)\n\tbar(a);\n}';
		const { graph } = await readTestGraph(source, 'typescript', languages.typescript);
		const box = findBox(graph, 'bar');
		assert.ok(box);

		assert.deepStrictEqual(applyEdits(source, [setPortLine(source, box, ports, '//')]),
			'function f(a: number) {\n\tfoo(a); // opaque in() out(z)\n\t// opaque in(a: number) out(c)\n\tbar(a);\n}');
	});

	test('startsItsLine is false for the second statement of a line', async () => {
		const source = 'function f(a: number) {\n\tfoo(a); bar(a);\n}';
		const { graph } = await readTestGraph(source, 'typescript', languages.typescript);
		const first = findBox(graph, 'foo');
		const second = findBox(graph, 'bar');
		assert.ok(first);
		assert.ok(second);

		assert.deepStrictEqual([startsItsLine(source, first), startsItsLine(source, second)], [true, false]);
	});

	test('a port line can go above a box in the middle of its line, unless its statement holds another box or starts later', async () => {
		const source = 'function f(a: number) {\n\tconst shown = Math.round(a);\n\tfoo(bar(a));\n\tbaz(a); qux(a);\n}';
		const { language, graph } = await readTestGraph(source, 'typescript', languages.typescript);
		const allowed = graph.boxes.slice(1).map(box => [box.label, withTree(source, language, root => canHavePortLine(source, root, languages.typescript, box, graph.boxes))]);

		assert.deepStrictEqual(allowed, [['Math.round', true], ['bar', false], ['foo', false], ['baz', true], ['qux', false]]);
	});

	test('removeLine removes the first, a middle, the last and the only line, with CRLF too', () => {
		const lf = 'a\nb\nc';
		assert.deepStrictEqual([
			applyEdits(lf, [removeLine(lf, 1)]),
			applyEdits(lf, [removeLine(lf, 2)]),
			applyEdits(lf, [removeLine(lf, 3)]),
			applyEdits('x', [removeLine('x', 1)]),
			applyEdits('a\r\n\r\nc', [removeLine('a\r\n\r\nc', 2)]),
			applyEdits('a\r\nb\r\n', [removeLine('a\r\nb\r\n', 2)]),
		], ['b\nc', 'a\nc', 'a\nb', '', 'a\r\nc', 'a\r\n']);
	});

	test('the default anchor is the last box that does not leave, else the parameters box', async () => {
		const { graph } = await readTestGraph(typescriptSource, 'typescript', languages.typescript);
		const leaving = await readTestGraph('function f(x: number) {\n\treturn x;\n}', 'typescript', languages.typescript);

		assert.deepStrictEqual([defaultAnchor(graph.boxes)?.label, defaultAnchor(leaving.graph.boxes)?.id], ['scale', 0]);
	});

	test('a value name is free against every identifier of the file, also in a nested block', async () => {
		const source = 'def f(x):\n    if x:\n        value1 = 2\n    return x';
		const language = await loadLanguage(wasmDirs, 'python');
		const names = withTree(source, language, root => collectIdentifiers(root, languages.python).map(node => node.text));
		assert.ok(names);

		assert.strictEqual(freeValueName(names), 'value2');
	});

	test('nameValue refuses a statement that holds no value', async () => {
		const source = 'def f(x):\n    import os\n    return x';
		const { language, graph } = await readTestGraph(source, 'python', languages.python);
		assert.strictEqual(withTree(source, language, root => nameValue(source, root, languages.python, graph.boxes[1], 'value1', '{name} = {value}')), undefined);
	});
});
