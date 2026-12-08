/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as path from 'node:path';
import { test } from 'node:test';
import { grammarFor, languages, tableFor } from '../languages.ts';
import { loadLanguage } from '../reader.ts';

const wasmDirs = [path.resolve('node_modules/@vscode/tree-sitter-wasm/wasm'), path.resolve('extensions/opaque-graph/grammars')];

/** Programming languages whose tiny function the guessed table does not read yet. */
const noGraphYet = ['c3', 'commonlisp', 'elixir', 'nix', 'ocaml', 'odin', 'pascal', 'racket', 'scheme', 'tcl'];

test('every grammar in grammars.json loads and reads a function without throwing', () => {
	// Its own process: V8 flags cannot change once this one has started (see readAllGrammars.ts).
	const output = execFileSync(process.execPath, ['--liftoff-only', path.join(import.meta.dirname, 'readAllGrammars.ts')], { encoding: 'utf8' });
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
