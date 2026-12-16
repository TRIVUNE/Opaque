/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clampToolsWidth, keepRecent } from '../../view/toolsBarModel.ts';

describe('the tools bar', () => {
	test('keeps its width between 320 px and 70 percent of the window', () => {
		assert.deepEqual([clampToolsWidth(100, 1000), clampToolsWidth(500, 1000), clampToolsWidth(900, 1000), clampToolsWidth(900, 300)], [320, 500, 700, 320]);
	});

	test('keeps the pages used last and drops the one used longest ago', () => {
		const pages = new Map([['a', 'A'], ['b', 'B']]);
		assert.deepEqual(keepRecent(pages, 'a', 'A', 2), []);
		assert.deepEqual(keepRecent(pages, 'c', 'C', 2), ['B']);
		assert.deepEqual([...pages.keys()], ['a', 'c']);
	});
});
