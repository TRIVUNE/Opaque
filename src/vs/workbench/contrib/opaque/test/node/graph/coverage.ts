/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/**
 * The coverage lever: reads the function `mix` in every sample of fixtures/coverage-samples/ and checks one fact per feature
 * (parameters, a local, a loop, a property write, an early exit, a function value, a binding form, the result).
 * Prints opaque/docs/research/COVERAGE.md, or writes it with --write. Run in its own process with --liftoff-only,
 * as readAllGrammars.ts is, because optimizing the lexers of many grammars in one process runs V8 out of memory:
 *   node --liftoff-only out/vs/workbench/contrib/opaque/test/node/graph/coverage.js --write
 */

import * as fs from 'fs';
import * as path from '../../../../../../base/common/path.js';
import type { Box, ExitKind, Graph } from '../../../common/graph/graph.js';
import { manifest } from './graphLoader.js';
import { collectCandidates, includesAll, loadSample, readMix, sampleFiles, samplesDir, type Candidate } from './samples.js';

const coveragePath = path.join(process.cwd(), 'opaque/docs/research/COVERAGE.md');

type BoxKind = NonNullable<Box['kind']> | 'statement';

/**
 * An observable fact about one box of the graph of `mix`, at any depth: some box must satisfy every field that is set.
 * The 'in' box of an inner graph is never a candidate: its outlets are only what flows in from outside.
 * Names match whatever the language's case and sigils: `Sum`, `$sum` and `@sum` all match `sum`.
 */
interface Fact {
	parameters?: boolean;  // only the function's own parameter box (box 0)
	last?: boolean;        // only the last box of its graph
	kinds?: BoxKind[];     // the box is one of these kinds
	reads?: string[];      // its inlets include all of these
	writes?: string[];     // its outlets include all of these
	exits?: ExitKind;      // a control box whose inside leaves this way
}

/** The default fact per feature; expected.json overrides it per language, or says why the language lacks it. */
const features = {
	params: { parameters: true, writes: ['input', 'gain'] },
	local: { kinds: ['statement'], writes: ['sum'] },
	loop: { kinds: ['control', 'function'], reads: ['input', 'gain'], writes: ['sum'] },
	property: { writes: ['this'] },
	exit: { kinds: ['control'], exits: 'return' },
	lambda: { kinds: ['function'], reads: ['gain'] },
	binding: { writes: ['y'] },
	result: { last: true, reads: ['f', 'y'] },
} satisfies Record<string, Fact>;

type Feature = keyof typeof features;
const featureNames = Object.keys(features) as Feature[];

/** A feature's expectation for one language: a fact, or 'n/a: <reason>'. */
type Expectation = Fact | string;

interface Expectations {
	skip: Record<string, string[]>;                                  // reason → grammars that are not programming languages
	languages: Record<string, Partial<Record<Feature, Expectation>>>; // grammar → overrides of the default facts
	gaps?: Record<string, string>;                                   // grammar → why a MISSING cell stays MISSING
}

/** The names of the conditions of `fact` that the candidate fails; empty when it satisfies them all. */
function failedConditions(fact: Fact, { box, isParameters, isLast }: Candidate): string[] {
	const failed: string[] = [];
	if (fact.parameters && !isParameters) {
		failed.push('parameters');
	}
	if (fact.last && !isLast) {
		failed.push('last');
	}
	if (fact.kinds && !fact.kinds.includes(box.kind ?? 'statement')) {
		failed.push('kind');
	}
	if (fact.reads && !includesAll(box.inlets, fact.reads)) {
		failed.push('reads');
	}
	if (fact.writes && !includesAll(box.outlets, fact.writes)) {
		failed.push('writes');
	}
	if (fact.exits && !box.exits?.includes(fact.exits)) {
		failed.push('exits');
	}
	return failed;
}

/** 'ok' when a box satisfies the fact, else MISSING with the conditions the closest box fails. */
function check(graph: Graph, fact: Fact): string {
	let closest: string[] | undefined;
	for (const candidate of collectCandidates(graph, true)) {
		const failed = failedConditions(fact, candidate);
		if (!closest || failed.length < closest.length) {
			closest = failed;
		}
	}
	return closest?.length === 0 ? 'ok' : `MISSING (${closest?.join(', ') ?? 'no box'})`;
}

function readExpectations(): Expectations {
	const expectations = JSON.parse(fs.readFileSync(path.join(samplesDir, 'expected.json'), 'utf8')) as Expectations;
	for (const [grammar, overrides] of Object.entries(expectations.languages)) {
		for (const feature of Object.keys(overrides)) {
			if (!featureNames.includes(feature as Feature)) {
				throw new Error(`expected.json: ${grammar} has an unknown feature '${feature}'`);
			}
		}
	}
	return expectations;
}

async function readRow(file: string, expectations: Expectations): Promise<string[]> {
	const { grammar, source, language, table, parses } = await loadSample(file);
	if (!parses) {
		return [grammar, 'SAMPLE ERROR', ...featureNames.map(() => 'SAMPLE ERROR')];
	}

	const graph = readMix(source, language, table);
	const overrides = expectations.languages[grammar] ?? {};
	const cells = featureNames.map(feature => {
		const expectation: Expectation = overrides[feature] ?? features[feature];
		if (typeof expectation === 'string') {
			return 'n/a';
		}
		return graph ? check(graph, expectation) : 'MISSING (no graph)';
	});
	return [grammar, graph?.name ?? 'NO GRAPH', ...cells];
}

async function renderCoverage(): Promise<string> {
	const expectations = readExpectations();
	const rows: string[][] = [];
	for (const file of sampleFiles()) {
		rows.push(await readRow(file, expectations));
	}

	const sampled = new Set(rows.map(row => row[0]));
	const skipped = new Set(Object.values(expectations.skip).flat());
	const unclassified = manifest.grammars.map(entry => entry.name).filter(name => !sampled.has(name) && !skipped.has(name));
	const totals = featureNames.map((_feature, index) => {
		const cells = rows.map(row => row[index + 2]);
		const count = (prefix: string) => cells.filter(cell => cell.startsWith(prefix)).length;
		return `${count('ok')} / ${count('MISSING')} / ${count('n/a')}`;
	});

	const lines = [
		'# Graph view coverage per language',
		'',
		'Generated by `src/vs/workbench/contrib/opaque/test/node/graph/coverage.ts` from the samples in `src/vs/workbench/contrib/opaque/test/node/graph/fixtures/coverage-samples/` (one function `mix` per programming language) and the facts in its `expected.json`. `coverage.test.ts` fails when this file differs from a fresh run. After a reader change, regenerate it from the repository root with:',
		'',
		'```',
		'node --liftoff-only out/vs/workbench/contrib/opaque/test/node/graph/coverage.js --write',
		'```',
		'',
		'A cell is `ok`, `n/a` (the language lacks the feature; `expected.json` says why), or `MISSING (...)` with the conditions the closest box fails (`parameters`, `last`, `kind`, `reads`, `writes`, `exits`). `SAMPLE ERROR` means the sample does not parse.',
		'',
		`Languages: ${rows.length}. Grammars skipped as not programming languages (listed by reason in \`expected.json\`): ${skipped.size}.`,
		...unclassified.length > 0 ? ['', `Grammars with neither a sample nor a skip reason: ${unclassified.join(', ')}.`] : [],
		'',
		`| language | name | ${featureNames.join(' | ')} |`,
		`| --- | --- | ${featureNames.map(() => '---').join(' | ')} |`,
		...rows.map(row => `| ${row.join(' | ')} |`),
		`| **ok / MISSING / n/a** | | ${totals.join(' | ')} |`,
		'',
		...Object.keys(expectations.gaps ?? {}).length > 0 ? ['## Known gaps', '', ...Object.entries(expectations.gaps ?? {}).map(([grammar, reason]) => `- ${grammar}: ${reason}`), ''] : [],
	];
	return lines.join('\n');
}

const coverage = await renderCoverage();
if (process.argv.includes('--write')) {
	fs.writeFileSync(coveragePath, coverage);
} else {
	process.stdout.write(coverage);
}
