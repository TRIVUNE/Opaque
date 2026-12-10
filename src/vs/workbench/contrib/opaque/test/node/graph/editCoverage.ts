/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/**
 * The edit coverage lever: runs the four graph edits (add a code box, name a value, connect a cord, delete a box) on the function `mix`
 * in every sample of fixtures/coverage-samples/ and checks that the graph read from the new text shows the change.
 * Prints opaque/docs/research/EDIT_COVERAGE.md, or writes it with --write. Run in its own process with --liftoff-only,
 * as coverage.ts is, because optimizing the lexers of many grammars in one process runs V8 out of memory:
 *   node --liftoff-only out/vs/workbench/contrib/opaque/test/node/graph/editCoverage.js --write
 */

import * as fs from 'fs';
import * as path from '../../../../../../base/common/path.js';
import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import { assignmentForm, freeValueName } from '../../../common/graph/assignments.js';
import { addArgument, deleteBox, insertLine, lastBindingOfBox, lastLinkOfChain, nameValue, statementOfBox, type TextEdit } from '../../../common/graph/edit.js';
import type { Box, Graph } from '../../../common/graph/graph.js';
import { collectIdentifiers } from '../../../common/graph/reader/tree.js';
import { withTree } from './graphLoader.js';
import { applyEdits, includesAll, loadSample, readMix, sampleFiles, type Sample } from './samples.js';

const editCoveragePath = path.join(process.cwd(), 'opaque/docs/research/EDIT_COVERAGE.md');

/** One edit as the extension calls it, and what the graph of the new text must show. */
interface Lever {
	boxes: (graph: Graph) => Box[]; // the boxes to try, in order: the first one the edit is offered for is used
	edits: (sample: Sample, graph: Graph, root: TreeSitter.Node, box: Box) => TextEdit[] | string; // edits, or why the edit is not offered
	missing: (graph: Graph, box: Box, changed: Graph, edits: TextEdit[], sample: Sample) => string | undefined; // what the new graph lacks, or undefined when it shows the change
}

/** The first free value name among the sample's identifiers: the name a new binding gets. */
function valueNameOf(sample: Sample, root?: TreeSitter.Node): string | undefined {
	return root
		? freeValueName(collectIdentifiers(root, sample.table).map(node => node.text))
		: withTree(sample.source, sample.language, sourceRoot => valueNameOf(sample, sourceRoot));
}

/** Every box of the graph, those of inner graphs included. */
function allBoxes(graph: Graph): Box[] {
	return graph.boxes.flatMap(box => [box, ...(box.branches ?? []).flatMap(branch => allBoxes(branch.graph))]);
}

/** The family of the first parse error in document order: `in <parent type>` for an ERROR node, `missing <node type>` for a missing node. */
function parseErrorFamily(root: TreeSitter.Node): string | undefined {
	for (const child of root.children) {
		if (!child) {
			continue;
		}
		if (child.isMissing) {
			return `missing ${child.type}`;
		}
		if (child.type === 'ERROR') {
			return `in ${child.parent?.type ?? root.type}`;
		}
		const nested = parseErrorFamily(child);
		if (nested) {
			return nested;
		}
	}
	return undefined;
}

/** The terminator (`;`, `,`, `.`) right after a statement on its line, which a new statement copies; empty when there is none. */
function terminatorAfter(source: string, statementEnd: number): string {
	const lineEnd = source.indexOf('\n', statementEnd);
	const restOfLine = source.slice(statementEnd, lineEnd < 0 ? source.length : lineEnd);
	return /^[ \t]*[;,.]/.exec(restOfLine)?.[0].trimStart() ?? '';
}

const levers = {
	add: {
		boxes: graph => graph.boxes.filter(box => box.id > 0).slice(0, 1),
		// A code box after the first statement, with a copy of that statement typed into it: valid code in most languages.
		edits: (sample, _graph, root, box) => {
			const { source, table } = sample;
			const line = insertLine(source, root, table, box, undefined);
			if (!line) {
				return 'no line';
			}
			// Of a binding group (where, let ... in) one binding is copied, not the whole group.
			// In a chain (`let y = v in body`) the new link brings its own terminator, so only the binding is copied.
			const chainBinding = box.kind === 'binding' ? lastLinkOfChain(source, root, table, box)?.binding : undefined;
			const statementNode = (box.kind === 'binding' ? lastBindingOfBox(source, root, table, box) : undefined) ?? statementOfBox(source, root, table, box)?.node;
			const statement = chainBinding ?? (statementNode && { start: statementNode.startIndex, end: statementNode.endIndex });
			if (!statement) {
				return 'no statement';
			}
			const terminator = chainBinding ? '' : terminatorAfter(source, statement.end);
			const copy = source.slice(statement.start, statement.end) + terminator;
			const at = line.cursor - line.edit.start;
			return [{ ...line.edit, text: line.edit.text.slice(0, at) + copy + line.edit.text.slice(at) }];
		},
		missing: (graph, box, changed) => {
			// A binding group gets one more binding: the last box of its inner graph. Otherwise the box itself is copied.
			const labels = [box.label];
			if (box.kind === 'binding') {
				labels.push(box.branches?.[0].graph.boxes.at(-1)?.label ?? box.label);
			}
			// A box is counted once by its place in the text: the reader gives some groups (Elm's let) twice.
			const countOf = (candidate: Graph, label: string) => new Set(allBoxes(candidate).filter(other => other.label === label).map(other => other.start)).size;
			if (labels.some(label => countOf(changed, label) === countOf(graph, label) + 1)) {
				return undefined;
			}
			// A new link of a chain (`let y = v in body`) is a binding box of its own, nested in the first one.
			const bindingsOf = (candidate: Graph) => new Set(allBoxes(candidate).filter(other => other.kind === 'binding').map(other => other.start)).size;
			return box.kind === 'binding' && bindingsOf(changed) === bindingsOf(graph) + 1 ? undefined : 'one more box with the same code';
		},
	},
	name: {
		// As in the app: a code box with a bare value, then that value named.
		boxes: graph => graph.boxes.filter(box => box.id > 0).slice(0, 1),
		edits: (sample, graph, root, box) => {
			const { source, language, table } = sample;
			const parameter = graph.boxes[0]?.outlets[0];
			const line = insertLine(source, root, table, box, undefined, valueNameOf(sample, root));
			if (!line || !parameter) {
				return 'no line';
			}
			const at = line.cursor - line.edit.start;
			const rest = line.edit.text.slice(at);
			if (line.name) {
				// The binding already has its name: only its value is typed.
				return [{ ...line.edit, text: line.edit.text.slice(0, at) + parameter + rest }];
			}
			// Step 1: type the parameter's name at the cursor of the new line, ended like the statement before it.
			const anchorStatement = statementOfBox(source, root, table, box)?.node;
			// The terminator is inside the statement's node (C's `double sum = 0;`) or right after it.
			const ownTerminator = anchorStatement ? /[;,.]$/.exec(anchorStatement.text)?.[0] : undefined;
			const terminator = ownTerminator ?? (anchorStatement ? terminatorAfter(source, anchorStatement.endIndex) : '');
			const typedLine: TextEdit = { ...line.edit, text: line.edit.text.slice(0, at) + parameter + terminator + rest };
			const typedText = applyEdits(source, [typedLine]);
			// Steps 2 to 4: the value must parse, must become a box, and must take a name.
			const named = withTree(typedText, language, typedRoot => {
				if (typedRoot.hasError) {
					return 'bare value does not parse';
				}
				const newBox = readMix(typedText, language, table)?.boxes.find(candidate => candidate.id > 0 && candidate.start === line.cursor);
				if (!newBox) {
					return 'no box for the value';
				}
				const name = freeValueName(collectIdentifiers(typedRoot, table).map(node => node.text));
				return nameValue(typedText, typedRoot, table, newBox, name, assignmentForm(sample.languageId)) ?? 'no form';
			});
			if (typeof named !== 'object') {
				return named ?? 'bare value does not parse';
			}
			return [{ start: 0, end: source.length, text: applyEdits(typedText, [named]) }];
		},
		missing: (_graph, _box, changed, _edits, sample) => {
			const name = valueNameOf(sample);
			return name && changed.boxes.some(candidate => candidate.outlets.includes(name)) ? undefined : name ?? 'no name';
		},
	},
	connect: {
		// Only boxes that do not read `gain` yet: otherwise the check would pass without the edit.
		boxes: graph => graph.boxes.filter(box => box.id > 0 && !includesAll(box.inlets, ['gain'])),
		edits: (sample, _graph, root, box) => {
			const edits = addArgument(root, sample.table, box, 'gain');
			return edits && edits.length > 0 ? edits : 'no call';
		},
		missing: (_graph, box, changed) => {
			const same = changed.boxes.find(candidate => candidate.id === box.id);
			return same && includesAll(same.inlets, ['gain']) ? undefined : 'gain';
		},
	},
	delete: {
		boxes: graph => graph.boxes.filter(box => box.id > 0),
		edits: (sample, _graph, root, box) => {
			const statement = statementOfBox(sample.source, root, sample.table, box);
			if (!statement) {
				return 'no statement';
			}
			if (statement.insideCall) {
				return 'inside a call';
			}
			return deleteBox(sample.source, root, sample.table, box) ?? 'no statement';
		},
		missing: (graph, _box, changed, edits) => {
			const removed = graph.boxes.filter(box => edits.some(edit => edit.text === '' && edit.start <= box.start && box.end <= edit.end)).length;
			const expected = graph.boxes.length - removed;
			return changed.boxes.length === expected ? undefined : `expected ${expected} boxes`;
		},
	},
} satisfies Record<string, Lever>;

const leverNames = Object.keys(levers) as (keyof typeof levers)[];

/** The cell of one edit on one sample: the first of NOT OFFERED, PARSE ERROR, NO GRAPH, MISSING (...) that applies, else ok. */
function runEdit(sample: Sample, graph: Graph, lever: Lever): string {
	const { source, language, table } = sample;
	const offered = withTree(source, language, root => {
		let reason: string | undefined;
		for (const box of lever.boxes(graph)) {
			const edits = lever.edits(sample, graph, root, box);
			if (typeof edits === 'string') {
				reason = edits;
			} else if (edits.length > 0) {
				return { box, edits };
			} else {
				reason = undefined;
			}
		}
		return reason;
	});
	if (typeof offered === 'string') {
		return `NOT OFFERED (${offered})`;
	}
	if (!offered) {
		return 'NOT OFFERED';
	}
	const changedText = applyEdits(source, offered.edits);
	const errorFamily = withTree(changedText, language, root => root.hasError ? parseErrorFamily(root) ?? `in ${root.type}` : undefined);
	if (errorFamily) {
		return `PARSE ERROR (${errorFamily})`;
	}
	const changed = readMix(changedText, language, table);
	if (!changed) {
		return 'NO GRAPH';
	}
	const missing = lever.missing(graph, offered.box, changed, offered.edits, sample);
	return missing ? `MISSING (${missing})` : 'ok';
}

async function readRow(file: string): Promise<string[]> {
	const sample = await loadSample(file);
	if (!sample.parses) {
		return [sample.grammar, ...leverNames.map(() => 'SAMPLE ERROR')];
	}
	const graph = readMix(sample.source, sample.language, sample.table);
	if (!graph) {
		return [sample.grammar, ...leverNames.map(() => 'NO GRAPH')];
	}
	return [sample.grammar, ...leverNames.map(name => runEdit(sample, graph, levers[name]))];
}

async function renderEditCoverage(): Promise<string> {
	const rows: string[][] = [];
	for (const file of sampleFiles()) {
		rows.push(await readRow(file));
	}
	const totals = leverNames.map((_name, index) => {
		const ok = rows.filter(row => row[index + 1] === 'ok').length;
		return `${ok} / ${rows.length - ok}`;
	});

	const lines = [
		'# Graph view editing coverage per language',
		'',
		'Generated by `src/vs/workbench/contrib/opaque/test/node/graph/editCoverage.ts` from the samples in `src/vs/workbench/contrib/opaque/test/node/graph/fixtures/coverage-samples/` (one function `mix` per programming language). Each edit starts from the original sample and is applied to the text; the graph is then read again from the new text. `editCoverage.test.ts` fails when this file differs from a fresh run. After an editing or reader change, regenerate it from the repository root with:',
		'',
		'```',
		'node --liftoff-only out/vs/workbench/contrib/opaque/test/node/graph/editCoverage.js --write',
		'```',
		'',
		'The edits, on the top graph of `mix`: `add` inserts a code box after the first box, with a copy of the statement of that box typed into it; `name` adds a code box holding the first parameter, then names that value `value1`; `connect` adds the argument `gain` to the first call that accepts one and does not read `gain` yet; `delete` removes the statement of the first box that can be deleted.',
		'',
		'A cell is `ok`, or the first of these that applies: `NOT OFFERED (<reason>)` (the edit function gave a reason for the last box tried: `no line`, `no statement`, `no call`, `inside a call`, `no form` or `bare value does not parse`), `PARSE ERROR (<family>)` (the new text does not parse: `in <parent type>` for the first error node, or `missing <node type>` for the first missing node), `NO GRAPH` (no function is found in the new text), `MISSING (...)` (the new graph does not show the change: one more box with the same code for add, `value1` for name, `gain` for connect, `expected N boxes` for delete). `SAMPLE ERROR` means the sample does not parse; `NO GRAPH` on all cells of a row means no graph is read from the sample itself.',
		'',
		`Languages: ${rows.length}.`,
		'',
		`| language | ${leverNames.join(' | ')} |`,
		`| --- | ${leverNames.map(() => '---').join(' | ')} |`,
		...rows.map(row => `| ${row.join(' | ')} |`),
		`| **ok / other** | ${totals.join(' | ')} |`,
		'',
	];
	return lines.join('\n');
}

const editCoverage = await renderEditCoverage();
if (process.argv.includes('--write')) {
	fs.writeFileSync(editCoveragePath, editCoverage);
} else {
	process.stdout.write(editCoverage);
}
