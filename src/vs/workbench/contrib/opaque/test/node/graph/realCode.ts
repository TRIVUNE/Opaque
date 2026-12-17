/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/**
 * The real-code lever: reads the grammar repositories of every programming language in opaque/docs/research/COVERAGE.md
 * (downloaded by hand, never run) and measures what Opaque's reader does on the real files and snippets in them: the functions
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
import type { Box, Graph } from '../../../common/graph/graph.js';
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
function listFiles(folder: string, skipped: Set<string> = skippedFolders): string[] {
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
				if (!skipped.has(child.name)) {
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

// ---- The --projects mode: real projects on this computer (unit V2) ----

const projectsReportPath = path.join(process.cwd(), 'opaque/docs/research/REAL_PROJECTS.md');
const resourcesFolder = 'C:/Users/Rog/Programming/_resources';
const maxProjectFiles = 60;
const maxFunctionsPerFile = 8;
const minProjectBytes = 1024;
const maxProjectBytes = 40 * 1024;
const minBodyLines = 5;
const hugeBoxes = 60;
const bigBoxes = 50;
const maxMissedListed = 5;
const maxHardListed = 5;
const projectSkippedFolders = new Set(['node_modules', 'third_party', 'ThirdParty', '.git', 'Intermediate', 'Binaries', 'test', 'tests', 'Test', 'Tests', 'vendor', 'generated', 'Generated', 'target', 'build', 'out']);

/** One language of the real-projects mode: the folders it reads, the extensions it takes, and the grammar repository of its tags.scm. */
interface Project {
	grammar: string;
	roots: string[];
	extensions: string[];
}

const projects: Project[] = [
	{ grammar: 'c', roots: [`${resourcesFolder}/sources/pure-data/src`, `${resourcesFolder}/sources/ffmpeg`, `${resourcesFolder}/sources/libsamplerate`], extensions: ['.c', '.h'] },
	{ grammar: 'cpp', roots: [`${resourcesFolder}/plugdata-source/Source`, `${resourcesFolder}/sources/juce`, `${resourcesFolder}/sources/essentia`, 'C:/Program Files/Epic Games/UE_5.5/Engine/Source/Runtime/Core'], extensions: ['.cpp', '.cc', '.cxx', '.hpp', '.h'] },
	{ grammar: 'c-sharp', roots: [`${resourcesFolder}/unity-source/UnityCsReference`], extensions: ['.cs'] },
	{ grammar: 'python', roots: [`${resourcesFolder}/sources/librosa`, `${resourcesFolder}/sources/essentia`], extensions: ['.py'] },
	{ grammar: 'java', roots: [`${resourcesFolder}/sources`], extensions: ['.java'] },
	{ grammar: 'rust', roots: [`${resourcesFolder}/sources`], extensions: ['.rs'] },
	{ grammar: 'javascript', roots: [`${resourcesFolder}/sources/yjs`, `${resourcesFolder}/sources/automerge`], extensions: ['.js', '.mjs', '.cjs'] },
	{ grammar: 'typescript', roots: [`${resourcesFolder}/sources/yjs`, `${resourcesFolder}/sources/automerge`, path.join(process.cwd(), 'src/vs/base')], extensions: ['.ts'] },
	{ grammar: 'lua', roots: [`${resourcesFolder}/sources`], extensions: ['.lua'] },
	{ grammar: 'perl', roots: [`${resourcesFolder}/sources`], extensions: ['.pl', '.pm'] },
	{ grammar: 'ocaml', roots: [`${resourcesFolder}/sources`], extensions: ['.ml'] },
	{ grammar: 'ruby', roots: [`${resourcesFolder}/sources`], extensions: ['.rb'] },
];

/** A function of a real project that looks hard to read in its graph. */
interface HardFunction {
	label: string;
	line: number;
	name: string;
	boxes: number;
	flags: string[];
}

/** What was measured for one language of the real-projects mode. */
interface ProjectRow {
	name: string;
	folders: string[];
	files: number;
	functions: number;
	hasTags: boolean;
	queryError?: string;
	queryTotal: number;
	queryFound: number;
	missed: Disagreement[];
	firstBoxes: number[];
	allBoxes: number[];
	cutLabels: number;
	overBig: number;
	parameterGraphs: number;
	parameterMatches: number;
	hard: HardFunction[];
	exceptions: number;
	exceptionExamples: string[];
	slowest: number;
}

function emptyProjectRow(name: string): ProjectRow {
	return {
		name, folders: [], files: 0, functions: 0, hasTags: false, queryTotal: 0, queryFound: 0, missed: [], firstBoxes: [], allBoxes: [],
		cutLabels: 0, overBig: 0, parameterGraphs: 0, parameterMatches: 0, hard: [], exceptions: 0, exceptionExamples: [], slowest: 0,
	};
}

/** Every graph of a function counts its inner graphs (the branches of loops and conditions) too. */
function allBoxesOf(graph: Graph): Box[] {
	return graph.boxes.flatMap(box => [box, ...(box.branches ?? []).flatMap(branch => allBoxesOf(branch.graph))]);
}

function percentile(values: number[], share: number): number {
	if (values.length === 0) {
		return 0;
	}
	const sorted = values.toSorted((first, second) => first - second);
	return sorted[Math.max(0, Math.ceil(share * sorted.length) - 1)];
}

function percent(part: number, whole: number): string {
	return whole === 0 ? 'n/a' : `${Math.round(100 * part / whole)} %`;
}

/** The files of a project's folders with the project's extensions, in the size range, not minified, spread over all folders. */
function projectFiles(project: Project, cache: Map<string, string[]>): { files: string[]; folders: string[] } {
	const folders = project.roots.filter(root => fs.existsSync(root));
	const wanted: string[] = [];
	for (const root of folders) {
		let listed = cache.get(root);
		if (!listed) {
			listed = listFiles(root, projectSkippedFolders);
			cache.set(root, listed);
		}
		const matching = listed.filter(file => project.extensions.some(extension => file.endsWith(extension)) && !/\.d\.ts$|\.min\./.test(file) && sizeInRange(file));
		wanted.push(...spread(matching, Math.ceil(maxProjectFiles / folders.length)));
	}
	return { files: spread(wanted, maxProjectFiles), folders };
}

function sizeInRange(file: string): boolean {
	try {
		const size = fs.statSync(file).size;
		return size >= minProjectBytes && size <= maxProjectBytes;
	} catch {
		return false;
	}
}

/** A file whose longest line is over 1000 characters is minified or generated. */
function looksMinified(text: string): boolean {
	return text.split('\n').some(line => line.length > 1000);
}

/** The parameter list of a function: its `parameters` field, or the one of its declarator chain (C and C++). */
function findParameterList(fn: TreeSitter.Node): TreeSitter.Node | undefined {
	let current: TreeSitter.Node | null = fn;
	for (let depth = 0; current && depth < 6; depth++) {
		const parameters = current.childForFieldName('parameters');
		if (parameters) {
			return parameters;
		}
		current = current.childForFieldName('declarator');
	}
	return undefined;
}

/** The name a parameter declares: through its name, pattern, declarator or left field, else its first plain identifier. */
function parameterName(node: TreeSitter.Node, depth = 0): string | undefined {
	if (node.type === 'identifier' || node.type === 'variable_name') {
		return node.text;
	}
	if (depth > 5) {
		return undefined;
	}
	for (const field of ['name', 'pattern', 'declarator', 'left']) {
		const inner = node.childForFieldName(field);
		if (inner) {
			return parameterName(inner, depth + 1);
		}
	}
	for (const child of node.namedChildren) {
		const found = child && !child.type.includes('type') ? parameterName(child, depth + 1) : undefined;
		if (found) {
			return found;
		}
	}
	return undefined;
}

/** The parameter names written in the text of a function; undefined when no parameter list is found. */
function writtenParameters(fn: TreeSitter.Node): string[] | undefined {
	const list = findParameterList(fn);
	if (!list) {
		return undefined;
	}
	const names: string[] = [];
	for (const child of list.namedChildren) {
		const name = child && !child.type.includes('comment') ? parameterName(child) : undefined;
		if (name) {
			names.push(name);
		}
	}
	return names;
}

function recordProjectException(row: ProjectRow, label: string, error: unknown): void {
	row.exceptions++;
	if (row.exceptionExamples.length < maxExamples) {
		row.exceptionExamples.push(`${label}: ${error instanceof Error ? error.message : String(error)}`.slice(0, 160));
	}
}

function measureProjectFile(row: ProjectRow, label: string, source: string, language: TreeSitter.Language, table: LanguageTable, queries: TreeSitter.Query[]): void {
	const done = withTree(source, language, root => {
		const functions = collectFunctions(root, table).toSorted((first, second) => first.startIndex - second.startIndex);
		row.functions += functions.length;
		const lines = source.split('\n');
		const spans = functions.map(fn => ({ start: fn.startPosition.row, end: fn.endPosition.row }));
		const seenSpans = new Set<string>();
		for (const found of queryFunctions(queries, root)) {
			const key = `${found.start}:${found.end}`;
			if (seenSpans.has(key)) {
				continue;
			}
			seenSpans.add(key);
			row.queryTotal++;
			if (spans.some(candidate => sameFunction(candidate, found))) {
				row.queryFound++;
			} else {
				row.missed.push({ label, line: found.start + 1, name: lines[found.start]?.trim().slice(0, 60) ?? '' });
			}
		}
		functions.slice(0, maxFunctionsPerFile).forEach((fn, index) => measureProjectFunction(row, label, source, language, table, fn, index === 0));
		return true;
	});
	if (!done) {
		recordProjectException(row, label, 'the parser returned no tree');
	}
}

function measureProjectFunction(row: ProjectRow, label: string, source: string, language: TreeSitter.Language, table: LanguageTable, fn: TreeSitter.Node, isFirst: boolean): void {
	const started = performance.now();
	const graph = readGraph(source, language, table, fn.startIndex);
	row.slowest = Math.max(row.slowest, performance.now() - started);
	if (!graph) {
		return;
	}
	const everyBox = allBoxesOf(graph);
	if (isFirst) {
		row.firstBoxes.push(everyBox.length);
	}
	if (fn.endPosition.row - fn.startPosition.row + 1 < minBodyLines) {
		return;
	}
	row.allBoxes.push(everyBox.length);
	const flags: string[] = [];
	// What a box shows is `text` when it has one (up to 72 characters); `label` is the short key and stays cut at 40.
	const cut = everyBox.filter(box => (box.text ?? box.label).endsWith('…')).length;
	if (cut > 0) {
		row.cutLabels++;
		flags.push(`${cut} cut labels`);
	}
	if (everyBox.length > bigBoxes) {
		row.overBig++;
	}
	if (everyBox.length > hugeBoxes) {
		flags.push(`${everyBox.length} boxes`);
	}
	const written = writtenParameters(fn);
	const box0 = graph.boxes[0];
	if (written && written.length > 0 && box0) {
		row.parameterGraphs++;
		if (written.every(name => box0.outlets.includes(name))) {
			row.parameterMatches++;
		}
		if (box0.outlets.length === 0) {
			flags.push('box 0 has no outlets but the function has parameters');
		}
	}
	if (flags.length > 0) {
		row.hard.push({ label, line: fn.startPosition.row + 1, name: graph.name, boxes: everyBox.length, flags });
	}
}

async function measureProject(project: Project, grammarFolder: string, queryClass: QueryClass, cache: Map<string, string[]>): Promise<ProjectRow> {
	const entry = readEntries().find(candidate => candidate.name === project.grammar);
	const row = emptyProjectRow(project.grammar);
	if (!entry) {
		return row;
	}
	const { files, folders } = projectFiles(project, cache);
	row.folders = folders;
	if (files.length < 10) {
		return row;
	}
	const languageId = entry.languageIds[0] ?? project.grammar;
	const language = await loadLanguage(wasmDirs, grammarFor(languageId, path.basename(files[0])));
	const tags = readQueryFiles(path.join(grammarFolder, project.grammar), entry);
	const queries: TreeSitter.Query[] = [];
	const tagsIndex = tags.names.indexOf('tags.scm');
	if (tagsIndex >= 0) {
		try {
			queries.push(new queryClass(language, tags.sources[tagsIndex]));
			row.hasTags = true;
		} catch (error) {
			row.queryError = error instanceof Error ? error.message.slice(0, 80) : String(error);
		}
	}
	try {
		for (const file of files) {
			const label = path.relative(resourcesFolder, file).replace(/\\/g, '/');
			try {
				const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
				if (looksMinified(text)) {
					continue;
				}
				row.files++;
				measureProjectFile(row, label, text, language, tableFor(languageId, language, path.basename(file)), queries);
			} catch (error) {
				recordProjectException(row, label, error);
			}
		}
	} finally {
		queries.forEach(query => query.delete());
	}
	return row;
}

function recallText(row: ProjectRow): string {
	if (!row.hasTags) {
		return 'no tags.scm';
	}
	return `${row.queryFound}/${row.queryTotal} (${percent(row.queryFound, row.queryTotal)})`;
}

function renderProjects(rows: ProjectRow[], grammarFolder: string): string {
	const measured = rows.filter(row => row.files > 0);
	const skipped = rows.filter(row => row.files === 0);
	const lines = [
		'# The graph reader on real projects, per language',
		'',
		`Generated by \`src/vs/workbench/contrib/opaque/test/node/graph/realCode.ts --projects\` on ${new Date().toISOString().slice(0, 10)}. Unit V2, the second report of unit V (the first is \`REAL_CODE.md\`: small snippets from each grammar's own corpus, where the median graph has 2 boxes). This report reads real projects that are on this computer. It is a measuring tool: it changes no reader, drawing or table code, and the test suite does not run it. The code is read as data and never run or built.`,
		'',
		`For each language it takes at most ${maxProjectFiles} files, spread evenly over the folders below, with a size from 1 KB to 40 KB, skipping the folders ${[...projectSkippedFolders].map(name => `\`${name}\``).join(', ')}, \`.d.ts\` files, minified files (a line over 1000 characters) and generated names. On each file it reads the first function (as the first report does) and every function up to ${maxFunctionsPerFile} per file. "Functions" counts every function the reader finds in the files. A graph is "measured" when its function has a body of at least ${minBodyLines} lines. Boxes count the boxes inside loops and conditions too.`,
		'',
		'To run it from the repository root, after `pnpm run build-fast --client-only`, with the downloaded grammar repositories (for `queries/tags.scm`) in `<folder>/<grammar>/`:',
		'',
		'```',
		`node --liftoff-only out/vs/workbench/contrib/opaque/test/node/graph/realCode.js ${grammarFolder.replace(/\\/g, '/')} --projects --write`,
		'```',
		'',
		'Columns: "reader recall" is, of the functions the `@definition.function` and `@definition.method` captures of the grammar\'s `tags.scm` find, the share the reader also finds (same start line or same end line); "graphs" is the graphs of functions with a body of at least 5 lines; "first-function boxes" is the median box count of the first function of each file (any length); "boxes" is the median and the 90th percentile of the graphs; "cut label" is the share of graphs with a box whose shown text ends in `…`; "over 50" is the share of graphs with more than 50 boxes; "parameters match" is the share of functions with parameters where every parameter name written in the text is an outlet of box 0.',
		'',
		'| language | files | functions | reader recall | graphs | first-function boxes (median) | boxes median / p90 | cut label | over 50 boxes | parameters match |',
		'| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
		...measured.map(row => `| ${row.name} | ${row.files} | ${row.functions} | ${recallText(row)} | ${row.allBoxes.length} | ${median(row.firstBoxes)} | ${median(row.allBoxes)} / ${percentile(row.allBoxes, 0.9)} | ${percent(row.cutLabels, row.allBoxes.length)} | ${percent(row.overBig, row.allBoxes.length)} | ${percent(row.parameterMatches, row.parameterGraphs)} |`),
		'',
		'Folders each language used:',
		'',
		...rows.map(row => `- ${row.name}: ${row.folders.length === 0 ? 'no folder found' : row.folders.map(folder => `\`${folder.replace(/\\/g, '/')}\``).join(', ')}${row.files === 0 ? ' (not measured: fewer than 10 usable files)' : ''}`),
		'',
		skipped.length > 0 ? `Not measured: ${skipped.map(row => row.name).join(', ')} (fewer than 10 usable files in the folders listed).` : 'Every listed language was measured.',
		`Exceptions while reading: ${measured.reduce((sum, row) => sum + row.exceptions, 0)}. The slowest single read: ${Math.round(Math.max(0, ...measured.map(row => row.slowest)))} ms.`,
		'',
		...measured.filter(row => row.exceptions > 0).map(row => `- ${row.name} (${row.exceptions}): ${row.exceptionExamples.map(example => `\`${cell(example)}\``).join('; ')}`),
		'',
		'## Functions the reader missed',
		'',
		`Functions the \`tags.scm\` query found and the reader did not; up to ${maxMissedListed} per language, from different files where possible.`,
		'',
	];
	for (const row of measured) {
		if (!row.hasTags) {
			lines.push(`### ${row.name}`, '', row.queryError ? `The query did not load (${cell(row.queryError)}).` : 'No `tags.scm` in the grammar repository: no comparison.', '');
			continue;
		}
		lines.push(`### ${row.name} (${row.queryTotal - row.queryFound} of ${row.queryTotal})`, '');
		const listed = distinctMissed(row.missed);
		lines.push(...(listed.length === 0 ? ['None.'] : listed.map(item => `- \`${cell(item.label)}:${item.line}\`: \`${cell(item.name)}\``)), '');
	}
	lines.push('## Where the graphs are hard to read', '', `The top ${maxHardListed} per language: functions with at least one flag (a shown text cut with \`…\`, over ${hugeBoxes} boxes, box 0 without outlets although the function has parameters), ordered by the number of flags and then by boxes.`, '');
	for (const row of measured.filter(candidate => candidate.hard.length > 0)) {
		const worst = row.hard.toSorted((first, second) => second.flags.length - first.flags.length || second.boxes - first.boxes).slice(0, maxHardListed);
		lines.push(`### ${row.name} (${row.hard.length} flagged of ${row.allBoxes.length})`, '', ...worst.map(item => `- \`${cell(item.label)}:${item.line}\`, \`${cell(item.name)}\`: ${item.boxes} boxes; ${item.flags.join('; ')}`), '');
	}
	lines.push(
		'## Limits',
		'',
		'- A `tags.scm` file is a tree-sitter query that the grammar authors wrote so that code browsers can list the definitions of a file (`@definition.function`, `@definition.method`). It is a rough ground truth only: it is written for a name list, so it can skip things a reader may want (lambdas, nested functions, macros) and capture things the reader may leave out (declarations without a body, methods of a class body the reader treats as one box). Two functions count as the same when they start or end on the same line, so a different choice of node range can hide a match or invent a miss. The captures of one function are counted once (same start and end line). The TypeScript `tags.scm` captures only signatures (interface and abstract methods, `declare function`), not function bodies, so its recall says little. C and Perl have no `tags.scm` in their grammar repository, so they have no recall.',
		'- The files are a sample (at most 60 per language, 1 KB to 40 KB, spread evenly), not a whole project. Large files (over 40 KB) are the ones most likely to have giant functions, so the box counts here are lower than on the biggest real functions.',
		'- Parameter names are found by one generic rule over tree-sitter field names (`name`, `pattern`, `declarator`, `left`, else the first plain identifier). Languages whose parameter list has no `parameters` field (OCaml, Perl and others) are left out of the match rate.',
		'- A cut label is a label that ends in `…`; the first audit (`graph-unit/7-readability-audit.md`) counted any label containing `…`, which also counted cut port labels, so its numbers are higher.',
		'- C# is read from the Unity C# reference, which holds only C# code; C and C++ include headers, whose functions are often short inline ones.',
		'',
	);
	return lines.join('\n');
}

/** The missed functions with a distinct file, up to the limit. */
function distinctMissed(items: Disagreement[]): Disagreement[] {
	const seen = new Set<string>();
	const result: Disagreement[] = [];
	for (const item of items) {
		if (!seen.has(item.label) && result.length < maxMissedListed) {
			seen.add(item.label);
			result.push(item);
		}
	}
	return result;
}

async function runProjects(): Promise<string> {
	const grammarFolder = process.argv.slice(2).filter(argument => !argument.startsWith('--'))[0] ?? defaultFolder;
	const { default: TreeSitterRuntime } = await import('@vscode/tree-sitter-wasm');
	const cache = new Map<string, string[]>();
	const rows: ProjectRow[] = [];
	for (const project of projects) {
		rows.push(await measureProject(project, grammarFolder, TreeSitterRuntime.Query, cache));
	}
	return renderProjects(rows, grammarFolder);
}

const projectsMode = process.argv.includes('--projects');
const report = projectsMode ? await runProjects() : await run();
if (process.argv.includes('--write')) {
	fs.writeFileSync(projectsMode ? projectsReportPath : reportPath, report);
} else {
	process.stdout.write(report);
}
