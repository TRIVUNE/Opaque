/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import * as path from '../../../../../../base/common/path.js';
import { commentPurpose, filePurpose, readmePurpose } from '../../../common/graph/purpose.js';
import { grammarFor, loadLanguage, withTree } from './graphLoader.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

const vsCodeWasmDir = path.join(process.cwd(), 'node_modules/@vscode/tree-sitter-wasm/wasm');
const grammarsDir = path.join(process.cwd(), 'extensions/opaque-graph/grammars');
const wasmDirs = [vsCodeWasmDir, grammarsDir];

/** The purpose of a source file in `languageId`, found from its top comments. */
async function purposeOf(languageId: string, source: string): Promise<string | undefined> {
	const language = await loadLanguage(wasmDirs, grammarFor(languageId));
	return withTree(source, language, root => filePurpose(root));
}

suite('Opaque - Graph purpose', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('readmePurpose takes the first prose line, skipping headings, badges and code fences', () => {
		assert.deepStrictEqual([
			readmePurpose('# Title\n[![build](x.svg)](y)\n\nA *small* tool for `files`.'),
			readmePurpose('# Only a heading\n'),
			readmePurpose('```\nNot prose\n```\nReal prose here.'),
			readmePurpose(`${'x'.repeat(200)}`),
		], [
			'A small tool for files.',
			'Only a heading',
			'Real prose here.',
			`${'x'.repeat(119)}…`,
		]);
	});

	test('commentPurpose skips licence comments and reads JSDoc, line, hash and Python docstring comments', () => {
		assert.deepStrictEqual([
			commentPurpose(['/* Copyright (c) Someone. Licensed under MIT. */', '/** Reads files. */']),
			commentPurpose(['// helper']),
			commentPurpose(['# tool']),
			commentPurpose(['"""Doc line.\nMore."""']),
			commentPurpose(['/**\n *\n * Reads files.\n */']),
			commentPurpose(['/* SPDX-License-Identifier: MIT */', '/* Licence text */']),
		], [
			'Reads files.',
			'helper',
			'tool',
			'Doc line.',
			'Reads files.',
			undefined,
		]);
	});

	test('filePurpose reads the top comments of a source file, or a Python docstring', async () => {
		assert.deepStrictEqual([
			await purposeOf('typescript', '/*---\n * Copyright (c) X. All rights reserved.\n *---*/\n\n/** Reads the graph. */\nexport const a = 1;'),
			await purposeOf('python', '#!/usr/bin/env python\n"""Runs the tool."""\nimport os'),
			await purposeOf('typescript', 'const b = 2;'),
			await purposeOf('rust', '// Copyright 2020 X.\n// Use of this source code is governed by a BSD-style\n// file found in the root.\n\n// Draws the graph.\nfn main() {}'),
		], [
			'Reads the graph.',
			'Runs the tool.',
			undefined,
			'Draws the graph.',
		]);
	});
});
