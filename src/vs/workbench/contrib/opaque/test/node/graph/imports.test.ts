/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import * as path from '../../../../../../base/common/path.js';
import { readImports } from '../../../common/graph/imports.js';
import { grammarFor, loadLanguage, tableFor, withTree } from './graphLoader.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

const vsCodeWasmDir = path.join(process.cwd(), 'node_modules/@vscode/tree-sitter-wasm/wasm');
const grammarsDir = path.join(process.cwd(), 'extensions/opaque-graph/grammars');
const wasmDirs = [vsCodeWasmDir, grammarsDir];

/** The modules of the imports in `source`, read with the table of `languageId`. */
async function modulesOf(languageId: string, source: string): Promise<string[] | undefined> {
	const language = await loadLanguage(wasmDirs, grammarFor(languageId));
	return withTree(source, language, root => readImports(root, tableFor(languageId, language)).map(item => item.module));
}

/** The names each import of `source` brings in, as "name" or "name as local". */
async function namesOf(languageId: string, source: string): Promise<string[][] | undefined> {
	const language = await loadLanguage(wasmDirs, grammarFor(languageId));
	return withTree(source, language, root => readImports(root, tableFor(languageId, language)).map(item => item.names.map(({ name, local }) => name === local ? name : `${name} as ${local}`)));
}

suite('Opaque - Graph imports', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('reads the modules of TypeScript imports and re-exports', async () => {
		const source = `import { a } from './a';\nimport * as b from "../b/index";\nexport { c } from './c';\nexport const d = 1;`;
		assert.deepStrictEqual(await modulesOf('typescript', source), ['./a', '../b/index', './c']);
	});

	test('reads each Python module, relative ones with their dots', async () => {
		const source = 'import os, pkg.mod as m\nfrom .sibling import x\nfrom ..up import y';
		assert.deepStrictEqual(await modulesOf('python', source), ['os', 'pkg.mod', '.sibling', '..up']);
	});

	test('reads C++ include paths without quotes or angle brackets', async () => {
		const source = '#include "util/a.h"\n#include <vector>';
		assert.deepStrictEqual(await modulesOf('cpp', source), ['util/a.h', 'vector']);
	});

	test('reads Rust use paths', async () => {
		const source = 'use crate::graph::layout;\nuse std::fmt;';
		assert.deepStrictEqual(await modulesOf('rust', source), ['crate::graph::layout', 'std::fmt']);
	});

	test('reads each Go import of a group', async () => {
		const source = 'import (\n\t"fmt"\n\t"example.com/m/pkg"\n)';
		assert.deepStrictEqual(await modulesOf('go', source), ['fmt', 'example.com/m/pkg']);
	});

	test('reads Java import names', async () => {
		const source = 'import java.util.List;\nimport com.x.Y;';
		assert.deepStrictEqual(await modulesOf('java', source), ['java.util.List', 'com.x.Y']);
	});

	test('reads C# using directives through the guessed table', async () => {
		const source = 'using System;\nusing App.Models;';
		assert.deepStrictEqual(await modulesOf('csharp', source), ['System', 'App.Models']);
	});

	test('reads the names each import brings in, or the last segment of its module when it names none', async () => {
		assert.deepStrictEqual({
			typescript: await namesOf('typescript', `import d, { a, b as c } from './m';\nimport * as ns from './n';\nimport './side.js';\nexport { e as f } from './e';\nexport * from '../all';`),
			python: await namesOf('python', 'import os, pkg.mod as m\nfrom .sibling import x, y as z\nfrom ..up import *'),
			rust: await namesOf('rust', 'use crate::graph::layout;\nuse std::io::{self, Write, fmt::Debug as D};\nuse a::b as c;\nuse x::*;\nuse p::{q::{r, s}};'),
			java: await namesOf('java', 'import java.util.List;\nimport static a.B.max;'),
			go: await namesOf('go', 'import (\n\t"fmt"\n\tm "example.com/m/pkg"\n\t_ "example.com/driver"\n)'),
			c: await namesOf('c', '#include <stdio.h>\n#include "util/a.h"'),
		}, {
			typescript: [['d', 'a', 'b as c'], ['ns'], ['side'], ['e as f'], ['all']],
			python: [['os'], ['mod as m'], ['x', 'y as z'], ['up']],
			rust: [['layout'], ['io', 'Write', 'Debug as D'], ['b as c'], ['x'], ['r', 's']],
			java: [['List'], ['max']],
			go: [['fmt'], ['pkg as m'], ['driver']],
			c: [['stdio'], ['a']],
		});
	});

	test('marks the names used outside their imports only as types', async () => {
		const typeOnlyOf = async (languageId: string, source: string) => {
			const language = await loadLanguage(wasmDirs, grammarFor(languageId));
			return withTree(source, language, root => readImports(root, tableFor(languageId, language)).flatMap(item => item.names).filter(name => name.typeOnly).map(name => name.local));
		};
		assert.deepStrictEqual({
			typescript: await typeOnlyOf('typescript', `import { T, V, Both, Unused, Shorthand } from './m';\nimport * as ns from './n';\nexport { R } from './r';\nexport function f(a: T, b: Both, c: ns.Inner): T { return { Shorthand, v: V(a.Unused), w: new Both() }; }`),
			rust: await typeOnlyOf('rust', 'use a::{T, V, S};\nfn f(t: T) { V::new(); S { x: 1 }; }'),
			java: await typeOnlyOf('java', 'import a.T;\nimport a.V;\nclass C { void f(T t) { new V<T>(); } }'),
		}, {
			typescript: ['T'],
			rust: ['T'],
			java: ['T'],
		});
	});

	test('an import spans its whole statement', async () => {
		const source = `import { a } from './a';`;
		const language = await loadLanguage(wasmDirs, grammarFor('typescript'));
		const imports = withTree(source, language, root => readImports(root, tableFor('typescript', language)));
		assert.deepStrictEqual(imports, [{ module: './a', start: 0, end: source.length, names: [{ name: 'a', local: 'a' }] }]);
	});
});
