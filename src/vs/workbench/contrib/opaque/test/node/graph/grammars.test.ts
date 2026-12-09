/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import * as path from '../../../../../../base/common/path.js';
import { languages } from '../../../common/graph/languages.js';
import { grammarFor, loadLanguage, runLiftoffOnly, tableFor } from './graphLoader.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

const wasmDirs = [path.join(process.cwd(), 'node_modules/@vscode/tree-sitter-wasm/wasm'), path.join(process.cwd(), 'extensions/opaque-graph/grammars')];

/** Programming languages whose tiny function the guessed table does not read yet. */
const noGraphYet = ['elixir', 'nix'];

suite('Opaque - Graph grammars', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('every grammar in grammars.json loads and reads a function without throwing', function () {
		this.timeout(120_000);
		// Its own process: V8 flags cannot change once this one has started (see readAllGrammars.ts).
		const output = runLiftoffOnly('readAllGrammars.js');
		assert.deepStrictEqual(JSON.parse(output), { failures: [], noGraph: noGraphYet });
	});

	test('matches a grammar by language id, else by file extension or name', async () => {
		const lua = await loadLanguage(wasmDirs, 'lua');
		assert.deepStrictEqual({
			kotlinFile: grammarFor('plaintext', 'C:\\src\\Main.kt'),
			kotlinId: grammarFor('kotlin'),
			csharpId: grammarFor('csharp'),
			makefile: grammarFor('plaintext', '/src/Makefile'),
			unknown: grammarFor('plaintext', '/src/notes.unknown'),
			luaTable: tableFor('plaintext', lua, '/src/init.lua') === languages.lua,
		}, {
			kotlinFile: 'kotlin',
			kotlinId: 'kotlin',
			csharpId: 'c-sharp',
			makefile: 'make',
			unknown: 'plaintext',
			luaTable: true,
		});
	});
});
