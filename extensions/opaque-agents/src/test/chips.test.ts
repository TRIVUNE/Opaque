/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkBar, chipIds, chipText, defaultBar } from '../../view/chips.ts';

test('chipIds lists chips in order', () => {
	assert.deepEqual(chipIds, ['folder', 'branch', 'pullRequest', 'changes', 'account', 'inbox', 'machine', 'time', 'date', 'node', 'python', 'model']);
});

test('defaultBar puts chips on the left and right', () => {
	assert.deepEqual(defaultBar, { left: ['folder', 'branch', 'pullRequest'], right: ['changes', 'account', 'inbox'] });
});

test('checkBar reads a setting and drops unknown or repeated names', () => {
	assert.deepEqual(checkBar({ left: ['folder', 'branch', 'nope', 'folder'], right: ['branch', 'account', 'inbox'] }), { left: ['folder', 'branch'], right: ['account', 'inbox'] });
	assert.deepEqual(checkBar({ left: ['folder'] }), { left: ['folder'], right: [] });
	assert.deepEqual(checkBar({ right: ['time'] }), { left: [], right: ['time'] });
});

test('checkBar falls back to defaultBar for bad input', () => {
	assert.deepEqual(checkBar(undefined), defaultBar);
	assert.deepEqual(checkBar('no'), defaultBar);
	assert.deepEqual(checkBar({}), defaultBar);
	assert.deepEqual(checkBar({ left: 'folder' }), defaultBar);
});

test('chipText renders folder names and keeps a drive root', () => {
	assert.equal(chipText('folder', { folder: 'C:\\Users\\Rog\\Opaque' }), 'Opaque');
	assert.equal(chipText('folder', { folder: '/home/rog/opaque' }), 'opaque');
	assert.equal(chipText('folder', { folder: 'C:\\' }), 'C:');
	assert.equal(chipText('folder', {}), undefined);
});

test('chipText renders branch state', () => {
	assert.equal(chipText('branch', { branch: 'main' }), 'main');
	assert.equal(chipText('branch', { branch: 'main', ahead: 1 }), 'main ↑1');
	assert.equal(chipText('branch', { branch: 'main', behind: 2 }), 'main ↓2');
	assert.equal(chipText('branch', { branch: 'main', ahead: 1, behind: 2 }), 'main ↑1 ↓2');
	assert.equal(chipText('branch', { branch: '(detached)', detached: true }), 'detached');
	assert.equal(chipText('branch', {}), undefined);
});

test('chipText renders pull request state', () => {
	assert.equal(chipText('pullRequest', { pullRequest: { number: 12, state: 'OPEN', draft: false } }), '#12 Open');
	assert.equal(chipText('pullRequest', { pullRequest: { number: 12, state: 'OPEN', draft: true } }), '#12 Draft');
	assert.equal(chipText('pullRequest', { pullRequest: { number: 12, state: 'MERGED', draft: false } }), '#12 Merged');
	assert.equal(chipText('pullRequest', { pullRequest: { number: 12, state: 'CLOSED', draft: false } }), '#12 Closed');
	assert.equal(chipText('pullRequest', {}), undefined);
});

test('chipText renders changes and hides when there are no files', () => {
	assert.equal(chipText('changes', { files: 3, added: 10, removed: 2 }), '3 files +10 -2');
	assert.equal(chipText('changes', { files: 1, added: 0, removed: 0 }), '1 file +0 -0');
	assert.equal(chipText('changes', { files: 0, added: 0, removed: 0 }), undefined);
	assert.equal(chipText('changes', {}), undefined);
});

test('chipText renders account and falls back to user', () => {
	assert.equal(chipText('account', { email: 'alice@example.com', plan: 'Claude Pro' }), 'alice@example.com  Claude Pro');
	assert.equal(chipText('account', { email: 'alice@example.com' }), 'alice@example.com');
	assert.equal(chipText('account', { plan: 'Claude Pro' }), 'Claude Pro');
	assert.equal(chipText('account', { user: 'alice' }), 'alice');
	assert.equal(chipText('account', {}), undefined);
});

test('chipText renders inbox including zero', () => {
	assert.equal(chipText('inbox', { unread: 0 }), '0');
	assert.equal(chipText('inbox', { unread: 4 }), '4');
	assert.equal(chipText('inbox', {}), undefined);
});

test('chipText renders plain chips and formats node and python', () => {
	assert.equal(chipText('machine', { machine: 'laptop' }), 'laptop');
	assert.equal(chipText('time', { time: '14:30' }), '14:30');
	assert.equal(chipText('date', { date: '2026-06-10' }), '2026-06-10');
	assert.equal(chipText('node', { node: 'v24.1.0' }), 'Node 24.1.0');
	assert.equal(chipText('node', { node: '24.1.0' }), 'Node 24.1.0');
	assert.equal(chipText('python', { python: 'venv-name' }), 'Python venv-name');
	assert.equal(chipText('model', { model: 'gpt-5' }), 'gpt-5');
});
