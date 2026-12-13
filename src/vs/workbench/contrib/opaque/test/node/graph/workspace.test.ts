/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import * as path from '../../../../../../base/common/path.js';
import type { Graph } from '../../../common/graph/graph.js';
import { languages, type ModulePaths } from '../../../common/graph/languages.js';
import { readImports, type ImportRef } from '../../../common/graph/imports.js';
import { layoutGraph } from '../../../common/graph/layout.js';
import { renderGraph } from '../../../common/graph/render.js';
import { resolveImport, workspaceGraph } from '../../../common/graph/workspace.js';
import { grammarFor, loadLanguage, tableFor, withTree } from './graphLoader.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

const vsCodeWasmDir = path.join(process.cwd(), 'node_modules/@vscode/tree-sitter-wasm/wasm');
const grammarsDir = path.join(process.cwd(), 'extensions/opaque-graph/grammars');
const wasmDirs = [vsCodeWasmDir, grammarsDir];

/** The imports in `source`, read with the table of `languageId`. */
async function importsOf(languageId: string, source: string): Promise<ImportRef[]> {
	const language = await loadLanguage(wasmDirs, grammarFor(languageId));
	const imports = withTree(source, language, root => readImports(root, tableFor(languageId, language)));
	assert.ok(imports);
	return imports;
}

/** An import of one name, without its place in the source. */
function imported(module: string, name: string): Pick<ImportRef, 'module' | 'names'> {
	return { module, names: [{ name, local: name }] };
}

/** The module rules of a language, which the sample languages all have. */
function rulesOf(languageId: string): ModulePaths {
	const rules = languages[languageId].modulePaths;
	assert.ok(rules);
	return rules;
}

/** A graph as the snapshot shows it: each box's id, label, file, kind, ports and inner graphs, then the cords. */
interface GraphShape {
	boxes: { id: number; label: string; file: string | null; kind: string | null; purpose: string | null; inlets: string[]; outlets: string[]; inner: GraphShape[] | null }[];
	cords: { from: number; to: number; name: string; toPort?: string; count?: number }[];
}

function shapeOf(graph: Graph): GraphShape {
	return {
		boxes: graph.boxes.map(box => ({
			id: box.id,
			label: box.label,
			file: box.file ?? null,
			kind: box.kind ?? null,
			purpose: box.purpose ?? null,
			inlets: box.inlets,
			outlets: box.outlets,
			inner: box.branches?.map(branch => shapeOf(branch.graph)) ?? null,
		})),
		cords: graph.cords,
	};
}

suite('Opaque - Graph workspace', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('resolves each import to the workspace file it names', () => {
		const files = new Set(['src/a.ts', 'src/util/index.ts', 'src/b.tsx', 'pkg/__init__.py', 'pkg/mod.py', 'pkg/sub/deep.py', 'src/lib.rs', 'src/graph.rs', 'include/util/a.h', 'com/x/Y.java']);
		const cases: [string, string, string][] = [
			['./util', 'src/a.ts', 'typescript'],
			['./b', 'src/a.ts', 'typescript'],
			['react', 'src/a.ts', 'typescript'],
			['../../x', 'src/a.ts', 'typescript'],
			['pkg.mod', 'main.py', 'python'],
			['.mod', 'pkg/sub/deep.py', 'python'],
			['..mod', 'pkg/sub/deep.py', 'python'],
			['pkg', 'main.py', 'python'],
			['crate::graph::layout', 'src/lib.rs', 'rust'],
			['util/a.h', 'src/a.cpp', 'cpp'],
			['util/a.h', 'include/x.cpp', 'cpp'],
			['com.x.Y', 'com/z/Z.java', 'java'],
			['./a.js', 'src/c.ts', 'typescript'],
		];
		assert.deepStrictEqual(cases.map(([module, fromFile, languageId]) => resolveImport(module, fromFile, files, rulesOf(languageId))), [
			'src/util/index.ts',
			'src/b.tsx',
			undefined,
			undefined,
			'pkg/mod.py',
			undefined,
			'pkg/mod.py',
			'pkg/__init__.py',
			'src/graph.rs',
			undefined,
			'include/util/a.h',
			'com/x/Y.java',
			'src/a.ts',
		]);
	});

	test('draws the folders, files and import cords of a TypeScript workspace', async () => {
		const files = [
			{ path: 'src/main.ts', imports: await importsOf('typescript', `import { add } from './util/math';\nimport { show } from './util/format';`) },
			{ path: 'src/util/math.ts', imports: await importsOf('typescript', 'export const add = 1;') },
			{ path: 'src/util/format.ts', imports: await importsOf('typescript', `import { add } from './math';`) },
		];
		const graph = workspaceGraph(files, () => rulesOf('typescript'), 'workspace');
		assert.deepStrictEqual(shapeOf(graph), {
			boxes: [{
				id: 1, label: 'src', file: null, kind: 'folder', purpose: null, inlets: [], outlets: [],
				inner: [{
					boxes: [
						{
							id: 1, label: 'util', file: null, kind: 'folder', purpose: null, inlets: [], outlets: ['main.ts'],
							inner: [{
								boxes: [
									{ id: 1, label: 'format.ts', file: 'src/util/format.ts', kind: null, purpose: null, inlets: ['math.ts'], outlets: [], inner: null },
									{ id: 2, label: 'math.ts', file: 'src/util/math.ts', kind: null, purpose: null, inlets: [], outlets: ['add'], inner: null },
								],
								cords: [{ from: 2, to: 1, name: 'add', toPort: 'math.ts' }],
							}],
						},
						{ id: 2, label: 'main.ts', file: 'src/main.ts', kind: null, purpose: null, inlets: ['util'], outlets: [], inner: null },
					],
					cords: [{ from: 1, to: 2, name: 'main.ts', toPort: 'util', count: 2 }],
				}],
			}],
			cords: [],
		});
	});

	test('draws the file cords of a Python package in its folder box', async () => {
		const files = [
			{ path: 'app/main.py', imports: await importsOf('python', 'from .models import User\nimport app.db') },
			{ path: 'app/models.py', imports: await importsOf('python', 'from .db import connect') },
			{ path: 'app/db.py', imports: await importsOf('python', 'x = 1') },
		];
		const graph = workspaceGraph(files, () => rulesOf('python'), 'workspace');
		assert.deepStrictEqual(shapeOf(graph), {
			boxes: [{
				id: 1, label: 'app', file: null, kind: 'folder', purpose: null, inlets: [], outlets: [],
				inner: [{
					boxes: [
						{ id: 1, label: 'db.py', file: 'app/db.py', kind: null, purpose: null, inlets: [], outlets: ['db', 'connect'], inner: null },
						{ id: 2, label: 'main.py', file: 'app/main.py', kind: null, purpose: null, inlets: ['models.py', 'db.py'], outlets: [], inner: null },
						{ id: 3, label: 'models.py', file: 'app/models.py', kind: null, purpose: null, inlets: ['db.py'], outlets: ['User'], inner: null },
					],
					cords: [{ from: 3, to: 2, name: 'User', toPort: 'models.py' }, { from: 1, to: 2, name: 'db', toPort: 'db.py' }, { from: 1, to: 3, name: 'connect', toPort: 'db.py' }],
				}],
			}],
			cords: [],
		});
	});

	test('draws one cord per imported name, and the same name twice from one file once', () => {
		const files = [
			{ path: 'main.ts', imports: [imported('./math', 'add'), imported('./math', 'add'), imported('./math', 'sub')] },
			{ path: 'math.ts', imports: [] },
		];
		const graph = workspaceGraph(files, () => rulesOf('typescript'), 'workspace');
		assert.deepStrictEqual(graph.cords, [{ from: 2, to: 1, name: 'add', toPort: 'math.ts' }, { from: 2, to: 1, name: 'sub', toPort: 'math.ts' }]);
	});

	test('keeps a merged cord type-only only when every import it stands for is', () => {
		const typed = (module: string, ...names: string[]) => ({ module, names: names.map(name => ({ name, local: name, typeOnly: true as const })) });
		const files = [
			{ path: 'a/x.ts', imports: [typed('../c/z', 'T', 'U')] },
			{ path: 'b/y.ts', imports: [typed('../c/z', 'T'), imported('../c/z', 'U')] },
			{ path: 'c/z.ts', imports: [] },
		];
		const graph = workspaceGraph(files, () => rulesOf('typescript'), 'workspace');
		// The folder c has one outlet per box it feeds: its cord to a is all types, its cord to b has a value in it.
		assert.deepStrictEqual(graph.cords, [{ from: 3, to: 1, name: 'a', toPort: 'c', typeOnly: true, count: 2 }, { from: 3, to: 2, name: 'b', toPort: 'c', count: 2 }]);
	});

	test('nests folders and counts one name imported by several files as one cord at their lowest common folder', () => {
		const files = [
			{ path: 'a/x.ts', imports: [imported('../c/z', 'z'), imported('./b/y', 'y')] },
			{ path: 'a/b/y.ts', imports: [imported('../../c/z', 'z')] },
			{ path: 'c/z.ts', imports: [] },
		];
		const graph = workspaceGraph(files, () => rulesOf('typescript'), 'workspace');
		const folderA = graph.boxes[0].branches?.[0].graph;
		assert.deepStrictEqual({
			root: graph.boxes.map(box => [box.id, box.label, box.kind ?? null]),
			rootCords: graph.cords,
			insideA: folderA?.boxes.map(box => [box.id, box.label, box.kind ?? null]),
			insideACords: folderA?.cords,
		}, {
			root: [[1, 'a', 'folder'], [2, 'c', 'folder']],
			rootCords: [{ from: 2, to: 1, name: 'a', toPort: 'c', count: 2 }],
			insideA: [[1, 'b', 'folder'], [2, 'x.ts', null]],
			insideACords: [{ from: 1, to: 2, name: 'x.ts', toPort: 'b' }],
		});
	});

	test('gives a file its purpose and a folder the purpose of its README', () => {
		const files = [
			{ path: 'docs/README.md', imports: [], purpose: 'Guides for users' },
			{ path: 'docs/intro.md', imports: [] },
			{ path: 'src/main.ts', imports: [], purpose: 'Starts the app' },
		];
		const graph = workspaceGraph(files, () => undefined, 'workspace');
		const shown = graph.boxes.map(folder => ({
			label: folder.label,
			purpose: folder.purpose ?? null,
			files: (folder.branches ?? []).flatMap(branch => branch.graph.boxes).map(file => ({ label: file.label, purpose: file.purpose ?? null })),
		}));
		assert.deepStrictEqual(shown, [
			{ label: 'docs', purpose: 'Guides for users', files: [{ label: 'intro.md', purpose: null }, { label: 'README.md', purpose: 'Guides for users' }] },
			{ label: 'src', purpose: null, files: [{ label: 'main.ts', purpose: 'Starts the app' }] },
		]);
	});

	test('draws a purpose as the tooltip of its box', () => {
		const graph = workspaceGraph([{ path: 'main.ts', imports: [], purpose: 'Starts the app' }], () => undefined, 'workspace');
		assert.ok(renderGraph(graph, layoutGraph(graph)).includes('<title>Starts the app</title>'));
	});
});
