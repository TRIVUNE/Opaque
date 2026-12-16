/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ageText, countsText, effectiveState, groupOf, markClass, parseStatus, programName, sortRank, statusWords } from '../../view/status.ts';

test('parseStatus keeps a valid status and cuts the message to 200 characters', () => {
	assert.deepEqual(parseStatus({ state: 'blocked', kind: 'permission', msg: 'x'.repeat(300), app: 'claude-code' }, 5), {
		state: 'blocked', kind: 'permission', msg: 'x'.repeat(200), app: 'claude-code', statusMs: 5,
	});
	assert.deepEqual(parseStatus({ state: 'working', progress: 42 }, undefined), { state: 'working', progress: 42 });
});

test('parseStatus gives no status for null, an unknown state or wrong types', () => {
	assert.equal(parseStatus(null, 1), undefined);
	assert.equal(parseStatus('working', 1), undefined);
	assert.equal(parseStatus({ state: 'sleeping' }, 1), undefined);
	assert.equal(parseStatus({ state: 3 }, 1), undefined);
	assert.deepEqual(parseStatus({ state: 'idle', msg: 7, progress: 'half', kind: 1 }, 'late'), { state: 'idle' });
});

test('blocked and error wait on the user, the rest do not', () => {
	assert.deepEqual((['blocked', 'error', 'working', 'done', 'idle'] as const).map(groupOf), ['waiting', 'waiting', 'working', 'done', 'idle']);
	assert.ok(sortRank('blocked') < sortRank('error'));
	assert.ok(sortRank('error') < sortRank('working'));
	assert.ok(sortRank('working') < sortRank('done'));
	assert.ok(sortRank('done') < sortRank('idle'));
});

test('a done status counts as idle once seen, and is new again after a later status_ms', () => {
	const done = { state: 'done' as const, statusMs: 100 };
	assert.equal(effectiveState(done, undefined), 'done');
	assert.equal(effectiveState(done, 100), 'idle');
	assert.equal(effectiveState({ ...done, statusMs: 200 }, 100), 'done');
	assert.equal(effectiveState({ state: 'working', statusMs: 100 }, 100), 'working');
	assert.equal(effectiveState(undefined, 100), 'idle');
});

test('words when there is no message', () => {
	const words = (state: Parameters<typeof statusWords>[0]['state'], extra: object = {}) => statusWords({ state, ...extra });
	assert.equal(words('blocked', { kind: 'permission' }), 'Needs permission');
	assert.equal(words('blocked', { kind: 'question' }), 'Has a question');
	assert.equal(words('blocked', { kind: 'auth' }), 'Needs sign-in');
	assert.equal(words('blocked', { kind: 'other' }), 'Needs you');
	assert.equal(words('blocked'), 'Needs you');
	assert.equal(words('error'), 'Failed');
	assert.equal(words('done'), 'Done');
	assert.equal(words('working'), 'Working');
	assert.equal(words('working', { progress: 42 }), 'Working 42%');
	assert.equal(words('idle'), '');
	assert.equal(words('blocked', { msg: 'Allow Bash?' }), 'Allow Bash?');
});

test('program names', () => {
	assert.deepEqual(['powershell.exe', 'pwsh', 'cmd.exe', 'claude', 'codex.exe', 'opencode', 'bash', 'zsh', 'fish', 'node', 'python', 'htop.exe', 'Vim'].map(programName),
		['PowerShell', 'PowerShell', 'Command Prompt', 'Claude Code', 'Codex', 'OpenCode', 'bash', 'zsh', 'fish', 'node', 'python', 'htop', 'Vim']);
	assert.equal(programName(undefined), '');
});

test('age text', () => {
	const now = 10_000_000_000;
	const minute = 60_000;
	assert.equal(ageText(undefined, now), '');
	assert.equal(ageText(now - 59_000, now), 'now');
	assert.equal(ageText(now + 5000, now), 'now');
	assert.equal(ageText(now - 4 * minute, now), '4 min');
	assert.equal(ageText(now - 2 * 60 * minute, now), '2 h');
	assert.equal(ageText(now - 3 * 24 * 60 * minute, now), '3 d');
});

test('counts text', () => {
	assert.equal(countsText(1, 2), '1 waiting, 2 working');
	assert.equal(countsText(0, 3), '3 working');
	assert.equal(countsText(2, 0), '2 waiting');
	assert.equal(countsText(0, 0), 'Activity');
});

test('mark classes: only blocked and error use the need colour', () => {
	assert.deepEqual((['blocked', 'error', 'working', 'done', 'idle'] as const).map(markClass), ['need', 'need', 'work', 'done', 'idle']);
});

test('parseStatus makes message and title one line, then cuts to 200', () => {
	assert.equal(parseStatus({ state: 'blocked', msg: '  Allow\r\nBash?\t\tYes\u0007 ' }, 1)?.msg, 'Allow Bash? Yes');
	assert.equal(parseStatus({ state: 'working', title: 'a\n\nb' }, 1)?.title, 'a b');
	assert.equal(parseStatus({ state: 'blocked', msg: `\n${'x'.repeat(250)}` }, 1)?.msg?.length, 200);
});

test('parseStatus limits progress to 0 to 100', () => {
	assert.equal(parseStatus({ state: 'working', progress: 250 }, 1)?.progress, 100);
	assert.equal(parseStatus({ state: 'working', progress: -4 }, 1)?.progress, 0);
});
