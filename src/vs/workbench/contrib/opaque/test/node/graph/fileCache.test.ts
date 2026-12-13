/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';
import { CACHE_VERSION, decodeCache, encodeCache, type FileEntry } from '../../../common/graph/fileCache.js';

suite('Opaque - Graph file cache', () => {

	ensureNoDisposablesAreLeakedInTestSuite();

	const plain: FileEntry = { mtime: 10, imports: [] };
	const full: FileEntry = {
		mtime: 20,
		imports: [{ module: './a', names: [{ name: 'a', typeOnly: true }] }],
		rules: { separator: '/', endings: ['.ts'], indexNames: ['index'] },
		purpose: 'Does a thing.',
	};

	test('two entries survive a round trip', () => {
		const entries = new Map([['file:///plain.ts', plain], ['file:///full.ts', full]]);
		assert.deepStrictEqual([...decodeCache(encodeCache(entries))], [...entries]);
	});

	test('a cache of another version is empty', () => {
		const text = JSON.stringify({ version: CACHE_VERSION + 1, entries: [['file:///plain.ts', plain]] });
		assert.deepStrictEqual([...decodeCache(text)], []);
	});

	test('text that is not JSON is an empty cache', () => {
		assert.deepStrictEqual([...decodeCache('{ not json')], []);
	});

	test('a bad entry is skipped and the good one kept', () => {
		const text = JSON.stringify({ version: CACHE_VERSION, entries: [['file:///bad.ts', { mtime: 'x', imports: [] }], ['file:///plain.ts', plain]] });
		assert.deepStrictEqual([...decodeCache(text)], [['file:///plain.ts', plain]]);
	});
});
