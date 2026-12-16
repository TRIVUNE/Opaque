/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activityGroups, firstWaiting, rowTime, type PaneSummary } from '../../view/status.ts';

function pane(id: string, state: PaneSummary['state'], extra: Partial<PaneSummary> = {}): PaneSummary {
	return { id, name: id, subtitle: '', state, status: { state }, ...extra };
}

test('"Waiting on you" lists blocked before error, and keeps the order of the tabs inside each', () => {
	const panes = [pane('e1', 'error'), pane('w1', 'working'), pane('b1', 'blocked'), pane('e2', 'error'), pane('b2', 'blocked'), pane('i1', 'idle'), pane('d1', 'done')];
	const groups = activityGroups(panes);
	assert.deepEqual(groups.map(entry => [entry.title, entry.panes.map(item => item.id)]), [
		['Waiting on you', ['b1', 'b2', 'e1', 'e2']], ['Working', ['w1']], ['Done', ['d1']], ['Idle', ['i1']],
	]);
});

test('the tab message comes from the pane that waits first in the same order', () => {
	assert.equal(firstWaiting([pane('w', 'working'), pane('e', 'error'), pane('b', 'blocked')])?.id, 'b');
	assert.equal(firstWaiting([pane('w', 'working'), pane('i', 'idle')]), undefined);
});

test('the time of a row: the percentage for a working pane with progress, else the age', () => {
	const now = 10_000_000_000;
	const working = (progress: number | undefined) => pane('w', 'working', { status: { state: 'working', progress, statusMs: now - 120_000 } });
	assert.equal(rowTime(working(41.6), now), '42%');
	assert.equal(rowTime(working(undefined), now), '2 min');
	assert.equal(rowTime(pane('d', 'done', { status: { state: 'done', progress: 50, statusMs: now - 120_000 } }), now), '2 min');
	assert.equal(rowTime(pane('i', 'idle', { status: undefined }), now), '');
});
