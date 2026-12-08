/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toggleFullWindow, type FullWindow } from '../fullWindow.ts';

test('full-window mode hides the visible parts and brings back only those', () => {
	const on = toggleFullWindow({ kind: 'off' }, ['sideBar', 'panel']);
	const off = toggleFullWindow(on.next, ['secondarySideBar']);
	const off2 = toggleFullWindow(toggleFullWindow({ kind: 'off' }, []).next, ['panel']);
	assert.deepStrictEqual([on, off, off2], [
		{ next: { kind: 'on', hidden: ['sideBar', 'panel'] } satisfies FullWindow, hide: ['sideBar', 'panel'], show: [] },
		{ next: { kind: 'off' }, hide: [], show: ['sideBar', 'panel'] },
		{ next: { kind: 'off' }, hide: [], show: [] },
	]);
});

