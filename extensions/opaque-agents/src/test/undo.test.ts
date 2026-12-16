/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closedLabel, staleClosed, UndoStack, type ClosedItem } from '../../view/undo.ts';

function pane(paneId: string): ClosedItem {
	return { kind: 'pane', tabId: 't1', paneId, nextTo: 'a', side: 'right', paneIds: [paneId] };
}

test('undo returns the last closed pane within 60 s', () => {
	const stack = new UndoStack(() => { });
	stack.push(pane('b'), 1000);
	stack.push(pane('c'), 2000);
	assert.equal((stack.pop(61_000) as { paneId: string }).paneId, 'c');
	// b is 60.5 s old at 61 500: too old.
	assert.equal(stack.pop(61_500), undefined);
});

test('nothing after 60 s, and the expired item is reported once', () => {
	const expired: string[] = [];
	const stack = new UndoStack(item => expired.push(...item.paneIds));
	stack.push(pane('b'), 1000);
	assert.equal(stack.pop(61_001), undefined);
	assert.deepEqual(expired, ['b']);
	assert.equal(stack.pop(61_002), undefined);
	assert.deepEqual(expired, ['b']);
});

test('expire drops only the old items and keeps the newer ones', () => {
	const expired: string[] = [];
	const stack = new UndoStack(item => expired.push(...item.paneIds));
	stack.push(pane('b'), 0);
	stack.push(pane('c'), 50_000);
	stack.expire(70_000);
	assert.deepEqual(expired, ['b']);
	assert.equal((stack.pop(70_000) as { paneId: string }).paneId, 'c');
});

test('staleClosed picks the terminals closed more than 60 s ago, and only those', () => {
	const now = 1_000_000;
	const terminals: Array<{ address: string; labels?: Record<string, string> }> = [
		{ address: 'old', labels: { [closedLabel]: String(now - 60_001) } },
		{ address: 'young', labels: { [closedLabel]: String(now - 59_999) } },
		{ address: 'edge', labels: { [closedLabel]: String(now - 60_000) } },
		{ address: 'plain', labels: { 'opx.name': 'x' } },
		{ address: 'nolabels' },
		{ address: 'garbage', labels: { [closedLabel]: 'soon' } },
		{ address: 'future', labels: { [closedLabel]: String(now + 5000) } },
		{ address: 'empty', labels: { [closedLabel]: '' } },
	];
	assert.deepEqual(staleClosed(terminals, now), ['old']);
});
