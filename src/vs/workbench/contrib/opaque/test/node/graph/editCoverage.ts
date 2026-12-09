/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/**
 * The edit coverage lever: runs the three graph edits (add a code box, connect a cord, delete a box) on the function `mix`
 * in every sample of fixtures/coverage-samples/ and checks that the graph read from the new text shows the change.
 * Prints opaque/docs/research/EDIT_COVERAGE.md, or writes it with --write. Run in its own process with --liftoff-only,
 * as coverage.ts is, because optimizing the lexers of many grammars in one process runs V8 out of memory:
 *   node --liftoff-only out/vs/workbench/contrib/opaque/test/node/graph/editCoverage.js --write
 */

import * as fs from 'fs';
import * as path from '../../../../../../base/common/path.js';
import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import { addArgument, deleteBox, insertLine, type TextEdit } from '../../../common/graph/edit.js';
import type { Box, Graph } from '../../../common/graph/graph.js';
import type { LanguageTable } from '../../../common/graph/languages.js';
import { withTree } from './graphLoader.js';
import { applyEdits, includesAll, loadSample, readMix, sampleFiles, type Sample } from './samples.js';

const editCoveragePath = path.join(process.cwd(), 'opaque/docs/research/EDIT_COVERAGE.md');

/** One edit as the extension calls it, and what the graph of the new text must show. */
interface Lever {
	boxes: (graph: Graph) => Box[]; // the boxes to try, in order: the first one the edit is offered for is used
	edits: (source: string, root: TreeSitter.Node, table: LanguageTable, box: Box) => TextEdit[] | undefined;
	missing: (graph: Graph, box: Box, changed: Graph) => string | undefined; // what the new graph lacks, or undefined when it shows the change
}

const levers = {
	add: {
		boxes: graph => graph.boxes.filter(box => box.id > 0).slice(0, 1),
		// A code box after the first statement, with a copy of that statement typed into it: valid code in most languages.
		edits: (source, _root, _table, box) => {
			const line = insertLine(source, box, undefined);
			if (!line) {
				return undefined;
			}
			const at = line.cursor - line.edit.start;
			return [{ ...line.edit, text: line.edit.text.slice(0, at) + source.slice(box.start, box.end) + line.edit.text.slice(at) }];
		},
		missing: (graph, box, changed) => changed.boxes.length === graph.boxes.length + 1 && changed.boxes.filter(other => other.label === box.label).length === 2 ? undefined : 'one more box with the same code',
	},
	connect: {
		// Only boxes that do not read `gain` yet: otherwise the check would pass without the edit.
		boxes: graph => graph.boxes.filter(box => box.id > 0 && !includesAll(box.inlets, ['gain'])),
		edits: (_source, root, table, box) => addArgument(root, table, box, 'gain'),
		missing: (_graph, box, changed) => {
			const same = changed.boxes.find(candidate => candidate.id === box.id);
			return same && includesAll(same.inlets, ['gain']) ? undefined : 'gain';
		},
	},
	delete: {
		boxes: graph => graph.boxes.filter(box => box.id > 0),
		edits: (source, root, table, box) => deleteBox(source, root, table, box),
		missing: (graph, _box, changed) => changed.boxes.length === graph.boxes.length - 1 ? undefined : 'one box fewer',
	},
} satisfies Record<string, Lever>;

const leverNames = Object.keys(levers) as (keyof typeof levers)[];

/** The cell of one edit on one sample: the first of NOT OFFERED, PARSE ERROR, NO GRAPH, MISSING (...) that applies, else ok. */
function runEdit({ source, language, table }: Sample, graph: Graph, lever: Lever): string {
	const offered = withTree(source, language, root => {
		for (const box of lever.boxes(graph)) {
			const edits = lever.edits(source, root, table, box);
			if (edits && edits.length > 0) {
				return { box, edits };
			}
		}
		return undefined;
	});
	if (!offered) {
		return 'NOT OFFERED';
	}
	const changedText = applyEdits(source, offered.edits);
	if (withTree(changedText, language, root => root.hasError)) {
		return 'PARSE ERROR';
	}
	const changed = readMix(changedText, language, table);
	if (!changed) {
		return 'NO GRAPH';
	}
	const missing = lever.missing(graph, offered.box, changed);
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
		'The edits, on the top graph of `mix`: `add` inserts a call `clamp` with the outlets of the first box after that box, its result named `z`; `connect` adds the argument `gain` to the first call that accepts one and does not read `gain` yet; `delete` removes the statement of the first box that can be deleted.',
		'',
		'A cell is `ok`, or the first of these that applies: `NOT OFFERED` (the edit function gave no edit for any box tried), `PARSE ERROR` (the new text does not parse), `NO GRAPH` (no function is found in the new text), `MISSING (...)` (the new graph does not show the change: `clamp` or `z` for add, `gain` for connect, `one box fewer` for delete). `SAMPLE ERROR` means the sample does not parse; `NO GRAPH` on all cells of a row means no graph is read from the sample itself.',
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
