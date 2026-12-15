/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/**
 * The real-code lever: reads the grammar repositories of every programming language in opaque/docs/research/COVERAGE.md
 * (downloaded by hand, never run) and measures what OPX's reader does on the real files and snippets in them: the functions
 * it finds, the parse errors, the graphs it draws, the boxes in them, the graphs that look wrong, the time, the exceptions.
 * It also runs each repository's queries/tags.scm and queries/locals.scm on the same files and lists where they and the reader disagree.
 * Prints opaque/docs/research/REAL_CODE.md, or writes it with --write. Run in its own process with --liftoff-only,
 * as coverage.ts is, from the repository root; the first argument is the folder of the downloaded repositories:
 *   node --liftoff-only out/vs/workbench/contrib/opaque/test/node/graph/realCode.js [folder] --write
 * This is a measuring tool, not a test: nothing in the test suite runs it.
 */

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import * as fs from 'fs';
import * as os from 'os';
import * as path from '../../../../../../base/common/path.js';
import type { Graph } from '../../../common/graph/graph.js';
import type { LanguageTable } from '../../../common/graph/languages.js';
import { collectFunctions } from '../../../common/graph/reader/functionGraph.js';
import { grammarFor, loadLanguage, readGraph, tableFor, withTree } from './graphLoader.js';

const reportPath = path.join(process.cwd(), 'opaque/docs/research/REAL_CODE.md');
const coveragePath = path.join(process.cwd(), 'opaque/docs/research/COVERAGE.md');
const wasmDirs = [path.join(process.cwd(), 'node_modules/@vscode/tree-sitter-wasm/wasm'), path.join(process.cwd(), 'extensions/opaque-graph/grammars')];
const defaultFolder = path.join(os.homedir(), 'AppData/Local/Temp/realcode');

const maxPerLanguage = 40;
const maxFileBytes = 200 * 1024;
const slowMilliseconds = 500;
const maxExamples = 3;

/** The fields of a grammars.json entry that this script needs; `location` is the sub-folder of the repository that holds the grammar. */
interface Entry {
	name: string;
	languageIds: string[];
	fileTypes: string[];
	location?: string;
}

/** One file or snippet of real code. */
interface Piece {
	label: string;     // the path inside the repository, plus `#n` for the n-th block of a corpus file
	text: string;
	fileName: string;  // a name with the language's own extension, to pick its grammar and table
	tier: Tier;
}

type Tier = 'examples' | 'corpus' | 'files' | 'repository';

/** A graph that looks wrong, and why. */
interface Suspect {
	label: string;
	name: string;
	reasons: string[];
}

/** Where the reader and a query of the grammar disagree about the functions of one file. */
interface Disagreement {
	label: string;
	line: number;
	name: string;
}

/** What was measured for one language. */
interface Row {
	name: string;
	files: number;
	functions: number;
	graphs: number;
	graphsAtZero: number;
	boxes: number[];
	parseErrors: number;
	suspects: Suspect[];
	exceptions: number;
	exceptionExamples: string[];
	tiers: Set<Tier>;
	queryFiles: string[];
	queryError?: string;
	readerMissed: Disagreement[];
	queryMissed: Disagreement[];
	readerMissedCount: number;
	queryMissedCount: number;
	slowest: number;
}

interface QueryClass {
	new(language: TreeSitter.Language, source: string): TreeSitter.Query;
}

const sourceExcluded = /\.(md|json|scm|txt|yml|yaml|lock|png|jpg|svg|wasm|gitignore|gitattributes|h\.in)$/i;
const skippedFolders = new Set(['.git', 'node_modules', 'target', 'build', 'out']);

function readCoverageLanguages(): string[] {
	const text = fs.readFileSync(coveragePath, 'utf8');
	return [...text.matchAll(/^\| (?<name>[a-z0-9_.+-]+) \| /gm)].map(match => match.groups?.name ?? '').filter(name => name !== 'language' && name !== '---');
}

function readEntries(): Entry[] {
	const manifest: { grammars: Entry[] } = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'extensions/opaque-graph/grammars.json'), 'utf8'));
	return manifest.grammars;
}

/** Every file under `folder`, in a stable order, without version-control or build folders. */
function listFiles(folder: string): string[] {
	const files: string[] = [];
	const visit = (current: string): void => {
		let children: fs.Dirent[];
		try {
			children = fs.readdirSync(current, { withFileTypes: true });
		} catch {
			return;
		}
		for (const child of children.toSorted((first, second) => first.name.localeCompare(second.name))) {
			const full = path.join(current, child.name);
			if (child.isDirectory()) {
				if (!skippedFolders.has(child.name)) {
					visit(full);
				}
			} else if (child.isFile()) {
				files.push(full);
			}
		}
	};
	visit(folder);
	return files;
}

/** At most `count` items of `items`, spread over the whole list. */
function spread<T>(items: T[], count: number): T[] {
	if (items.length <= count) {
		return items;
	}
	return Array.from({ length: count }, (_unused, index) => items[Math.floor(index * items.length / count)]);
}

function hasExtension(file: string, entry: Entry): boolean {
	const base = path.basename(file);
	return entry.fileTypes.some(type => base === type || base.toLowerCase().endsWith(`.${type.toLowerCase()}`));
}

function readText(file: string): string | undefined {
	try {
		const size = fs.statSync(file).size;
		if (size === 0 || size > maxFileBytes) {
			return undefined;
		}
		const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
		return text.trim() === '' ? undefined : text;
	} catch {
		return undefined;
	}
}

/** The source part of each block of a tree-sitter corpus file: between the `====` header and the `---` line. */
function corpusBlocks(text: string): string[] {
	const pattern = /^={3,}[^\n]*\n[^\n]*\n(?::[^\n]*\n)*={3,}[^\n]*\n(?<source>[\s\S]*?)\n-{3,}[^\n]*\n/gm;
	return [...text.matchAll(pattern)].map(match => match.groups?.source ?? '').filter(source => source.trim() !== '');
}

/** The real code of one grammar repository, in the order: examples and highlight tests, corpus blocks, any file of the language. */
function gatherPieces(repository: string, entry: Entry): Piece[] {
	const base = entry.location ? path.join(repository, entry.location) : repository;
	const extension = entry.fileTypes[0] ?? 'txt';
	const fileName = `piece.${extension}`;
	const all = listFiles(base);
	const relative = (file: string) => path.relative(repository, file).replace(/\\/g, '/');
	const pieces: Piece[] = [];
	const used = new Set<string>();
	const add = (candidates: Piece[]): void => {
		const room = maxPerLanguage - pieces.length;
		if (room > 0) {
			pieces.push(...spread(candidates, room));
		}
	};

	const exampleFolder = /(^|\/)(examples|test\/highlight|test\/examples)\//;
	const exampleFiles = all.filter(file => exampleFolder.test(relative(file)) && !sourceExcluded.test(file));
	const ownExamples = exampleFiles.filter(file => hasExtension(file, entry));
	const examples: Piece[] = [];
	for (const file of ownExamples.length > 0 ? ownExamples : exampleFiles) {
		const text = readText(file);
		if (text !== undefined) {
			examples.push({ label: relative(file), text, fileName: path.basename(file), tier: 'examples' });
			used.add(file);
		}
	}
	add(examples);

	const corpus: Piece[] = [];
	for (const file of all.filter(candidate => /(^|\/)test\/corpus\//.test(relative(candidate)) && candidate.endsWith('.txt'))) {
		const text = readText(file);
		if (text !== undefined) {
			corpusBlocks(text).forEach((source, index) => corpus.push({ label: `${relative(file)}#${index + 1}`, text: source, fileName, tier: 'corpus' }));
		}
	}
	add(corpus);

	const files: Piece[] = [];
	for (const file of all.filter(candidate => hasExtension(candidate, entry) && !used.has(candidate) && !/(^|\/)test\/corpus\//.test(relative(candidate)))) {
		const text = readText(file);
		if (text !== undefined) {
			files.push({ label: relative(file), text, fileName: path.basename(file), tier: 'files' });
		}
	}
	add(files);
	return pieces;
}

/** The files of this repository that count as real code of one language: `roots` searched for `extensions`. */
function repositoryPieces(roots: string[], extensions: string[], excluded: RegExp): Piece[] {
	const pieces: Piece[] = [];
	for (const root of roots) {
		for (const file of listFiles(path.join(process.cwd(), root))) {
			const label = path.relative(process.cwd(), file).replace(/\\/g, '/');
			if (extensions.some(extension => file.endsWith(extension)) && !excluded.test(label)) {
				const text = readText(file);
				if (text !== undefined) {
					pieces.push({ label, text, fileName: path.basename(file), tier: 'repository' });
				}
			}
		}
	}
	return spread(pieces, maxPerLanguage);
}

function median(values: number[]): number {
	if (values.length === 0) {
		return 0;
	}
	const sorted = values.toSorted((first, second) => first - second);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** The reasons a graph looks wrong; empty when it looks fine. */
function suspicion(graph: Graph, fn: TreeSitter.Node, source: string, milliseconds: number): string[] {
	const reasons: string[] = [];
	const box0 = graph.boxes[0];
	const afterHeader = source.slice(Math.min(box0?.end ?? fn.startIndex, fn.endIndex), fn.endIndex).replace(/[\s{}():;]/g, '');
	if (graph.boxes.length <= 1 && afterHeader !== '') {
		reasons.push('no box besides box 0 although the body has text');
	}
	const parameters = fn.childForFieldName('parameters');
	if (box0 && box0.outlets.length === 0 && parameters && /[\p{L}_$]/u.test(parameters.text)) {
		reasons.push('box 0 has no outlets but the parameter list has names');
	}
	if (graph.boxes.length > 1 && graph.boxes.every(box => box.label === graph.boxes[0].label)) {
		reasons.push('every box has the same label');
	}
	if (milliseconds > slowMilliseconds) {
		reasons.push(`the read took ${Math.round(milliseconds)} ms`);
	}
	return reasons;
}

/** The lines a function spans: where a reader function and a query function are compared. */
interface Span {
	start: number;
	end: number;
}

/** The span of each function or method definition that the compiled queries capture. */
function queryFunctions(queries: TreeSitter.Query[], root: TreeSitter.Node): Span[] {
	const found: Span[] = [];
	for (const query of queries) {
		for (const match of query.matches(root)) {
			for (const capture of match.captures) {
				if (/(^|\.)definition\.(function|method)\b/.test(capture.name)) {
					found.push({ start: capture.node.startPosition.row, end: capture.node.endPosition.row });
				}
			}
		}
	}
	return found;
}

function sameFunction(first: Span, second: Span): boolean {
	return first.start === second.start || first.end === second.end;
}

function emptyRow(name: string): Row {
	return {
		name, files: 0, functions: 0, graphs: 0, graphsAtZero: 0, boxes: [], parseErrors: 0, suspects: [], exceptions: 0, exceptionExamples: [], tiers: new Set(),
		queryFiles: [], readerMissed: [], queryMissed: [], readerMissedCount: 0, queryMissedCount: 0, slowest: 0,
	};
}

/** Reads the query files of a grammar repository: queries/tags.scm and queries/locals.scm, at the repository root or in the grammar's folder. */
function readQueryFiles(repository: string, entry: Entry): { names: string[]; sources: string[] } {
	const folders = [repository, ...(entry.location ? [path.join(repository, entry.location)] : [])];
	const names: string[] = [];
	const sources: string[] = [];
	for (const file of ['tags.scm', 'locals.scm']) {
		for (const folder of folders) {
			const candidate = path.join(folder, 'queries', file);
			if (fs.existsSync(candidate)) {
				names.push(file);
				sources.push(fs.readFileSync(candidate, 'utf8'));
				break;
			}
		}
	}
	return { names, sources };
}

function recordException(row: Row, label: string, error: unknown): void {
	row.exceptions++;
	if (row.exceptionExamples.length < maxExamples) {
		row.exceptionExamples.push(`${label}: ${error instanceof Error ? error.message : String(error)}`.slice(0, 160));
	}
}

/** Measures `pieces` with the grammar and table of `languageId`; `queryClass` and `querySources` are for the second opinion. */
async function measure(row: Row, pieces: Piece[], languageId: string, queryClass: QueryClass, querySources: string[]): Promise<void> {
	const language = await loadLanguage(wasmDirs, grammarFor(languageId, pieces[0]?.fileName));
	const queries: TreeSitter.Query[] = [];
	try {
		for (const source of querySources) {
			queries.push(new queryClass(language, source));
		}
	} catch (error) {
		row.queryError = error instanceof Error ? error.message.slice(0, 80) : String(error);
		queries.length = 0;
	}
	try {
		for (const piece of pieces) {
			row.files++;
			row.tiers.add(piece.tier);
			try {
				measurePiece(row, piece, language, tableFor(languageId, language, piece.fileName), queries);
			} catch (error) {
				recordException(row, piece.label, error);
			}
		}
	} finally {
		queries.forEach(query => query.delete());
	}
}

function measurePiece(row: Row, piece: Piece, language: TreeSitter.Language, table: LanguageTable, queries: TreeSitter.Query[]): void {
	const source = piece.text;
	const measured = withTree(source, language, root => {
		if (root.hasError) {
			row.parseErrors++;
		}
		const functions = collectFunctions(root, table).toSorted((first, second) => first.startIndex - second.startIndex);
		row.functions += functions.length;
		if (queries.length > 0) {
			compareWithQuery(row, piece, source, functions.map(fn => ({ start: fn.startPosition.row, end: fn.endPosition.row })), queryFunctions(queries, root));
		}
		if (functions.length > 0) {
			readFirstFunction(row, piece, source, language, table, functions[0]);
		}
		return true;
	});
	if (!measured) {
		recordException(row, piece.label, 'the parser returned no tree');
	}
	const started = performance.now();
	const atZero = readGraph(source, language, table, 0);
	row.slowest = Math.max(row.slowest, performance.now() - started);
	if (atZero) {
		row.graphsAtZero++;
	}
}

/** Reads the graph of the first function of a file as a user would, and flags it when it looks wrong. */
function readFirstFunction(row: Row, piece: Piece, source: string, language: TreeSitter.Language, table: LanguageTable, fn: TreeSitter.Node): void {
	const started = performance.now();
	const graph = readGraph(source, language, table, fn.startIndex);
	const milliseconds = performance.now() - started;
	row.slowest = Math.max(row.slowest, milliseconds);
	if (!graph) {
		return;
	}
	row.graphs++;
	row.boxes.push(graph.boxes.length);
	const reasons = suspicion(graph, fn, source, milliseconds);
	if (reasons.length > 0) {
		row.suspects.push({ label: piece.label, name: graph.name, reasons });
	}
}

function compareWithQuery(row: Row, piece: Piece, source: string, reader: Span[], queried: Span[]): void {
	const lines = source.split('\n');
	for (const found of queried) {
		if (!reader.some(candidate => sameFunction(candidate, found))) {
			row.readerMissedCount++;
			row.readerMissed.push({ label: piece.label, line: found.start + 1, name: lines[found.start]?.trim().slice(0, 60) ?? '' });
		}
	}
	for (const found of reader) {
		if (!queried.some(candidate => sameFunction(candidate, found))) {
			row.queryMissedCount++;
			row.queryMissed.push({ label: piece.label, line: found.start + 1, name: lines[found.start]?.trim().slice(0, 60) ?? '' });
		}
	}
}

function cell(text: string): string {
	return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

/** The first `maxExamples` entries of `items` with a distinct file, as one Markdown line each. */
function distinctExamples<T extends { label: string }>(items: T[]): T[] {
	const seen = new Set<string>();
	const result: T[] = [];
	for (const item of items) {
		const file = item.label.replace(/#\d+$/, '');
		if (!seen.has(file) && result.length < maxExamples) {
			seen.add(file);
			result.push(item);
		}
	}
	return result;
}

function sourceOf(row: Row): string {
	const names: Record<Tier, string> = { examples: 'examples/ or test/highlight', corpus: 'test/corpus', files: 'repository files', repository: 'this repository' };
	return [...row.tiers].map(tier => names[tier]).join(' + ') || 'none';
}

function renderReport(rows: Row[], repositoryRows: Row[], noCode: string[], folder: string): string {
	const measured = rows.filter(row => row.files > 0);
	const tableRow = (row: Row): string => `| ${row.name} | ${row.files} | ${row.functions} | ${row.graphs} | ${median(row.boxes)} | ${row.parseErrors} | ${row.suspects.length} | ${row.exceptions} | ${sourceOf(row)} |`;
	const total = (pick: (row: Row) => number, list: Row[] = measured): number => list.reduce((sum, row) => sum + pick(row), 0);
	const allBoxes = measured.flatMap(row => row.boxes);
	const withQueries = rows.filter(row => row.queryFiles.length > 0);
	const disagreeing = withQueries.filter(row => row.readerMissedCount > 0 || row.queryMissedCount > 0);

	const lines = [
		'# The graph reader on real code, per language',
		'',
		`Generated by \`src/vs/workbench/contrib/opaque/test/node/graph/realCode.ts\` on ${new Date().toISOString().slice(0, 10)}. It is a measuring tool: it changes no reader, drawing or table code, and the test suite does not run it.`,
		'',
		`For each of the ${rows.length} programming languages of \`COVERAGE.md\` it reads up to ${maxPerLanguage} real files or snippets and counts the functions the reader finds (\`collectFunctions\`), the files with a parse error (\`root.hasError\`), the files where \`readGraph\` returns a graph at the first function and at offset 0, the boxes in the first function's graph, and the exceptions. A graph is flagged as suspicious when any holds: no box besides box 0 although the body has text; box 0 has no outlets but the parameter list has names; every box has the same label; the read took over ${slowMilliseconds} ms; an exception. The flags are rules of thumb, not proof of a bug.`,
		'',
		'Where the code comes from, in this order, up to the limit of 40 per language (the column "code source" lists what was used): `examples/`, `test/highlight/` and `test/examples/` of the grammar repository at the revision pinned in `grammars.json`; then the source part of each block of `test/corpus/*.txt`; then any file with the language\'s own extension. Files over 200 KB and empty files are skipped. The code is read as data and never run. The last rows read the real files of this repository.',
		'',
		'To run it from the repository root, after `pnpm run build-fast --client-only` and after downloading each grammar repository (`git init`, `git fetch --depth 1 origin <revision>`, `git checkout FETCH_HEAD`) into `<folder>/<grammar>/`:',
		'',
		'```',
		`node --liftoff-only out/vs/workbench/contrib/opaque/test/node/graph/realCode.js ${folder.replace(/\\/g, '/')} --write`,
		'```',
		'',
		'Columns: "graphs" is the number of files where `readGraph` returned a graph at the first function; "boxes median" is the median box count of those graphs; "parse errors" is the number of files whose tree has an error; "suspicious" is the number of flagged graphs; "exceptions" is the number of files where a read threw.',
		'',
		'| language | files read | functions found | graphs drawn | boxes median | parse errors | suspicious graphs | exceptions | code source |',
		'| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
		...rows.map(tableRow),
		...repositoryRows.map(tableRow),
		`| **total** (${measured.length} languages with code) | ${total(row => row.files)} | ${total(row => row.functions)} | ${total(row => row.graphs)} | ${median(allBoxes)} | ${total(row => row.parseErrors)} | ${total(row => row.suspects.length)} | ${total(row => row.exceptions)} | |`,
		'',
		`Files where \`readGraph\` returned a graph at offset 0: ${total(row => row.graphsAtZero)} of ${total(row => row.files)}. The slowest single read: ${Math.round(Math.max(0, ...measured.map(row => row.slowest)))} ms.`,
		'',
		'## Suspicious graphs',
		'',
		'Up to 3 per language, from different files.',
		'',
	];
	for (const row of [...rows, ...repositoryRows].filter(candidate => candidate.suspects.length > 0)) {
		lines.push(`### ${row.name} (${row.suspects.length})`, '');
		for (const suspect of distinctExamples(row.suspects)) {
			lines.push(`- \`${cell(suspect.label)}\`, function \`${cell(suspect.name)}\`: ${cell(suspect.reasons.join('; '))}`);
		}
		lines.push('');
	}
	const thrown = [...rows, ...repositoryRows].filter(row => row.exceptions > 0);
	if (thrown.length > 0) {
		lines.push('## Exceptions', '');
		for (const row of thrown) {
			lines.push(`- ${row.name} (${row.exceptions}): ${row.exceptionExamples.map(example => `\`${cell(example)}\``).join('; ')}`);
		}
		lines.push('');
	}

	lines.push(
		'## Second opinion',
		'',
		`${withQueries.length} of ${rows.length} languages have a \`queries/tags.scm\` or \`queries/locals.scm\` in their repository. The query's \`@definition.function\` and \`@definition.method\` captures were run on the same files; a reader function and a query function count as the same when they start or end on the same line. This lists the differences and does not judge which side is right. "reader missed" is a function the query found and the reader did not; "query missed" is a function the reader found and the query did not.`,
		'',
		...withQueries.filter(row => row.queryError).map(row => `- ${row.name}: the query did not load (${cell(row.queryError ?? '')})`),
		'',
		`${disagreeing.length} languages disagree.`,
		'',
		'| language | query files | reader missed | query missed | examples |',
		'| --- | --- | --- | --- | --- |',
	);
	for (const row of disagreeing) {
		const examples = [
			...distinctExamples(row.readerMissed).map(item => `reader missed \`${cell(item.label)}:${item.line}\` (${cell(item.name)})`),
			...distinctExamples(row.queryMissed).map(item => `query missed \`${cell(item.label)}:${item.line}\` (${cell(item.name)})`),
		];
		lines.push(`| ${row.name} | ${row.queryFiles.join(', ')} | ${row.readerMissedCount} | ${row.queryMissedCount} | ${examples.join('; ')} |`);
	}
	lines.push('', '## No usable code', '');
	lines.push(noCode.length === 0 ? 'Every language had code.' : noCode.map(name => `- ${name}: no usable file or snippet in its repository (a missing folder, no matching extension, or every file empty or over 200 KB).`).join('\n'));
	lines.push('');
	return lines.join('\n');
}

async function run(): Promise<string> {
	const arguments_ = process.argv.slice(2).filter(argument => !argument.startsWith('--'));
	const folder = arguments_[0] ?? defaultFolder;
	const { default: TreeSitterRuntime } = await import('@vscode/tree-sitter-wasm');
	const queryClass: QueryClass = TreeSitterRuntime.Query;
	const entries = readEntries();
	const rows: Row[] = [];
	const noCode: string[] = [];

	for (const name of readCoverageLanguages()) {
		const entry = entries.find(candidate => candidate.name === name);
		const row = emptyRow(name);
		rows.push(row);
		const repository = path.join(folder, name);
		if (!entry || !fs.existsSync(repository)) {
			noCode.push(name);
			continue;
		}
		const pieces = gatherPieces(repository, entry);
		if (pieces.length === 0) {
			noCode.push(name);
			continue;
		}
		const queries = readQueryFiles(repository, entry);
		row.queryFiles = queries.names;
		const languageId = entry.languageIds[0] ?? name;
		try {
			await measure(row, pieces, languageId, queryClass, queries.sources);
		} catch (error) {
			row.queryError = error instanceof Error ? error.message.slice(0, 80) : String(error);
			row.exceptions++;
		}
	}

	const repositoryRows: Row[] = [];
	const own: { name: string; languageId: string; pieces: Piece[] }[] = [
		{ name: 'this repository (typescript)', languageId: 'typescript', pieces: repositoryPieces(['src/vs/workbench/contrib/opaque', 'extensions/opaque-graph', 'extensions/opaque-terminal'], ['.ts'], /\.d\.ts$|node_modules|\/out\/|fixtures\//) },
		{ name: 'this repository (python)', languageId: 'python', pieces: repositoryPieces(['build', 'scripts'], ['.py'], /node_modules/) },
	];
	for (const { name, languageId, pieces } of own) {
		const row = emptyRow(name);
		repositoryRows.push(row);
		if (pieces.length > 0) {
			await measure(row, pieces, languageId, queryClass, []);
		}
	}
	return renderReport(rows, repositoryRows, noCode, folder);
}

const report = await run();
if (process.argv.includes('--write')) {
	fs.writeFileSync(reportPath, report);
} else {
	process.stdout.write(report);
}
