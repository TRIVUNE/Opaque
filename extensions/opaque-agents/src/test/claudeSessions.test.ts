/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { claudeFolder, findClaudeSession, parseSessionFile, type SessionReaders } from '../claudeSessions.ts';

test('claudeFolder uses CLAUDE_CONFIG_DIR when it is a non-empty string', () => {
	assert.equal(claudeFolder({ CLAUDE_CONFIG_DIR: '/custom/claude' }, '/home/user'), '/custom/claude');
});

test('claudeFolder falls back to home/.claude when env is missing or empty', () => {
	assert.equal(claudeFolder({}, '/home/user'), path.join('/home/user', '.claude'));
	assert.equal(claudeFolder({ CLAUDE_CONFIG_DIR: '' }, '/home/user'), path.join('/home/user', '.claude'));
	assert.equal(claudeFolder({ CLAUDE_CONFIG_DIR: undefined }, '/home/user'), path.join('/home/user', '.claude'));
});

test('parseSessionFile accepts a matching session with a UUID and keeps status', () => {
	const text = JSON.stringify({ pid: 42, sessionId: '123e4567-e89b-12d3-a456-426614174000', cwd: '/work', status: 'ready' });
	assert.deepEqual(parseSessionFile(text, 42), { sessionId: '123e4567-e89b-12d3-a456-426614174000', cwd: '/work', status: 'ready' });
});

test('parseSessionFile accepts a UUID in any case and defaults missing status to empty string', () => {
	const text = JSON.stringify({ pid: 7, sessionId: 'ABCDEFAB-ABCD-ABCD-ABCD-ABCDEFABCDEF', cwd: '/repo' });
	assert.deepEqual(parseSessionFile(text, 7), { sessionId: 'ABCDEFAB-ABCD-ABCD-ABCD-ABCDEFABCDEF', cwd: '/repo', status: '' });
});

test('parseSessionFile rejects a pid mismatch, bad UUID, empty cwd, or non-string status shape issues', () => {
	const good = { pid: 1, sessionId: '123e4567-e89b-12d3-a456-426614174000', cwd: '/work', status: 'ok' };
	assert.equal(parseSessionFile(JSON.stringify({ ...good, pid: 2 }), 1), undefined);
	assert.equal(parseSessionFile(JSON.stringify({ ...good, sessionId: 'not-a-uuid' }), 1), undefined);
	assert.equal(parseSessionFile(JSON.stringify({ ...good, sessionId: '123e4567e89b12d3a456426614174000' }), 1), undefined);
	assert.equal(parseSessionFile(JSON.stringify({ ...good, sessionId: 'g23e4567-e89b-12d3-a456-426614174000' }), 1), undefined);
	assert.equal(parseSessionFile(JSON.stringify({ ...good, cwd: '' }), 1), undefined);
	assert.equal(parseSessionFile(JSON.stringify({ ...good, cwd: 5 }), 1), undefined);
	assert.equal(parseSessionFile(JSON.stringify({ ...good, sessionId: 5 }), 1), undefined);
});

test('parseSessionFile rejects broken JSON and never throws', () => {
	assert.equal(parseSessionFile('not json', 1), undefined);
	assert.equal(parseSessionFile('', 1), undefined);
	assert.equal(parseSessionFile('null', 1), undefined);
	assert.equal(parseSessionFile('[]', 1), undefined);
});

function readers(files: Readonly<Record<string, string>>, tree: Readonly<Record<number, readonly number[]>>): SessionReaders {
	return {
		readFile: async (filePath: string) => files[filePath],
		children: async (pid: number) => tree[pid] ?? [],
	};
}

test('findClaudeSession reads the pid file first', async () => {
	const folder = '/cfg';
	const file = path.join(folder, 'sessions', '10.json');
	const result = await findClaudeSession(folder, 10, readers({
		[file]: JSON.stringify({ pid: 10, sessionId: '123e4567-e89b-12d3-a456-426614174000', cwd: '/a', status: 'ok' }),
	}, { 10: [11] }));
	assert.deepEqual(result, { sessionId: '123e4567-e89b-12d3-a456-426614174000', cwd: '/a', status: 'ok' });
});

test('findClaudeSession walks descendants breadth first and returns the single match', async () => {
	const folder = '/cfg';
	const grandFile = path.join(folder, 'sessions', '13.json');
	const result = await findClaudeSession(folder, 10, readers({
		[grandFile]: JSON.stringify({ pid: 13, sessionId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', cwd: '/deep', status: '' }),
	}, { 10: [11, 12], 12: [13] }));
	assert.deepEqual(result, { sessionId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', cwd: '/deep', status: '' });
});

test('findClaudeSession returns undefined when two or more descendants have valid sessions', async () => {
	const folder = '/cfg';
	const a = path.join(folder, 'sessions', '11.json');
	const b = path.join(folder, 'sessions', '12.json');
	const result = await findClaudeSession(folder, 10, readers({
		[a]: JSON.stringify({ pid: 11, sessionId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', cwd: '/a', status: '' }),
		[b]: JSON.stringify({ pid: 12, sessionId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', cwd: '/b', status: '' }),
	}, { 10: [11, 12] }));
	assert.equal(result, undefined);
});

test('findClaudeSession returns undefined when a descendant session exists but also the root matches? root is checked first', async () => {
	const folder = '/cfg';
	const root = path.join(folder, 'sessions', '10.json');
	const child = path.join(folder, 'sessions', '11.json');
	const result = await findClaudeSession(folder, 10, readers({
		[root]: JSON.stringify({ pid: 10, sessionId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', cwd: '/root', status: '' }),
		[child]: JSON.stringify({ pid: 11, sessionId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', cwd: '/child', status: '' }),
	}, { 10: [11] }));
	assert.deepEqual(result, { sessionId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', cwd: '/root', status: '' });
});

test('findClaudeSession stops at 3 levels and at most 50 processes', async () => {
	const folder = '/cfg';
	// Build a deep chain: 1 -> 2 -> 3 -> 4 -> 5 (level 4 from root's children is too deep; levels counted as descendant levels)
	// root=1: level 1 children = 2, level 2 = 3, level 3 = 4, level 4 = 5 should NOT be checked
	const deepFile = path.join(folder, 'sessions', '5.json');
	const deepResult = await findClaudeSession(folder, 1, readers({
		[deepFile]: JSON.stringify({ pid: 5, sessionId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', cwd: '/deep', status: '' }),
	}, { 1: [2], 2: [3], 3: [4], 4: [5] }));
	assert.equal(deepResult, undefined);

	// 50 process limit: root checked separately; descendants scanned up to 50.
	const files: Record<string, string> = {};
	const tree: Record<number, number[]> = { 100: [] };
	for (let i = 1; i <= 60; i++) {
		tree[100].push(1000 + i);
		tree[1000 + i] = [];
	}
	// Put a valid session only at the 51st descendant (index 50) - should be ignored
	const late = path.join(folder, 'sessions', '1051.json');
	files[late] = JSON.stringify({ pid: 1051, sessionId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', cwd: '/late', status: '' });
	const limitResult = await findClaudeSession(folder, 100, readers(files, tree));
	assert.equal(limitResult, undefined);

	// 50th descendant (index 49) should be found
	const files2: Record<string, string> = {};
	const early = path.join(folder, 'sessions', '1050.json');
	files2[early] = JSON.stringify({ pid: 1050, sessionId: 'cccccccc-cccc-cccc-cccc-cccccccccccc', cwd: '/early', status: '' });
	const earlyResult = await findClaudeSession(folder, 100, readers(files2, tree));
	assert.deepEqual(earlyResult, { sessionId: 'cccccccc-cccc-cccc-cccc-cccccccccccc', cwd: '/early', status: '' });
});

test('findClaudeSession never visits the same pid twice', async () => {
	const folder = '/cfg';
	const file = path.join(folder, 'sessions', '12.json');
	let readsFor12 = 0;
	const result = await findClaudeSession(folder, 10, {
		readFile: async (filePath: string) => {
			if (filePath === file) {
				readsFor12++;
				return JSON.stringify({ pid: 12, sessionId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', cwd: '/a', status: '' });
			}
			return undefined;
		},
		children: async (pid: number) => {
			if (pid === 10) {
				return [11, 12];
			}
			if (pid === 11) {
				return [12]; // cycle/duplicate
			}
			return [];
		},
	});
	assert.deepEqual(result, { sessionId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', cwd: '/a', status: '' });
	assert.equal(readsFor12, 1);
});

test('findClaudeSession returns undefined for a non-positive-integer pid without reading', async () => {
	let calls = 0;
	const throwing: SessionReaders = {
		readFile: async () => { calls++; return undefined; },
		children: async () => { calls++; return []; },
	};
	assert.equal(await findClaudeSession('/cfg', 0, throwing), undefined);
	assert.equal(await findClaudeSession('/cfg', -1, throwing), undefined);
	assert.equal(await findClaudeSession('/cfg', 1.5, throwing), undefined);
	assert.equal(await findClaudeSession('/cfg', Number.NaN, throwing), undefined);
	assert.equal(await findClaudeSession('/cfg', Number.POSITIVE_INFINITY, throwing), undefined);
	assert.equal(calls, 0);
});

test('findClaudeSession returns undefined when a reader throws', async () => {
	const folder = '/cfg';
	assert.equal(await findClaudeSession(folder, 10, {
		readFile: async () => { throw new Error('boom'); },
		children: async () => [],
	}), undefined);
	assert.equal(await findClaudeSession(folder, 10, {
		readFile: async () => undefined,
		children: async () => { throw new Error('boom'); },
	}), undefined);
});
