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

	test('an import spans its whole statement', async () => {
		const source = `import { a } from './a';`;
		const language = await loadLanguage(wasmDirs, grammarFor('typescript'));
		const imports = withTree(source, language, root => readImports(root, tableFor('typescript', language)));
		assert.deepStrictEqual(imports, [{ module: './a', start: 0, end: source.length }]);
	});
});
