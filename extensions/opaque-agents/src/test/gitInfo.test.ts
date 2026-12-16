/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseNumstat, parsePullRequest, parseStatus, readGit, readPullRequest, findProgram } from '../gitInfo.ts';

test('parseStatus reads branch, ahead, behind and changed files', () => {
	assert.deepEqual(parseStatus([
		'# branch.head main',
		'# branch.ab +1 -2',
		'1 .M N... 100644 100644 100644 abc def src/a.ts',
		'2 .M N... 100644 100644 100644 abc def R100 src/b.ts	src/c.ts',
		'u .M N... 100644 100644 100644 abc def ghi src/d.ts',
		'? src/e.ts',
	].join('\n')), { branch: 'main', detached: false, ahead: 1, behind: 2, files: 4 });
});

test('parseStatus ignores ignored files and keeps detached state', () => {
	assert.deepEqual(parseStatus([
		'# branch.head (detached)',
		'# branch.ab +0 -0',
		'! ignored.log',
		'1 .M N... 100644 100644 100644 abc def src/a.ts',
	].join('\n')), { branch: '(detached)', detached: true, ahead: 0, behind: 0, files: 1 });
});

test('parseStatus returns empty facts for empty text', () => {
	assert.deepEqual(parseStatus(''), { branch: undefined, detached: false, ahead: 0, behind: 0, files: 0 });
});

test('parseNumstat sums added and removed and counts binary as 0', () => {
	assert.deepEqual(parseNumstat([
		'10\t2\tsrc/a.ts',
		'-\t-\timage.png',
		'3\t0\tsrc/b.ts',
	].join('\n')), { added: 13, removed: 2 });
});

test('parseNumstat returns zeros for empty text', () => {
	assert.deepEqual(parseNumstat(''), { added: 0, removed: 0 });
});

test('parsePullRequest reads a pull request and cleans the title', () => {
	assert.deepEqual(parsePullRequest(JSON.stringify({
		number: 12,
		title: 'Fix\tbar\nnow',
		state: 'OPEN',
		isDraft: true,
		url: 'https://github.com/o/r/pull/12',
	})), { number: 12, title: 'Fix bar now', state: 'OPEN', draft: true, url: 'https://github.com/o/r/pull/12' });
});

test('parsePullRequest cuts a long title to 200 characters', () => {
	const title = 'x'.repeat(250);
	assert.deepEqual(parsePullRequest(JSON.stringify({
		number: 1,
		title,
		state: 'MERGED',
		isDraft: false,
		url: 'https://github.com/o/r/pull/1',
	}))?.title, 'x'.repeat(200));
});

test('parsePullRequest rejects wrong or incomplete data', () => {
	assert.equal(parsePullRequest('not json'), undefined);
	assert.equal(parsePullRequest(JSON.stringify({ number: 1, title: 't', state: 'OPEN', isDraft: false })), undefined);
	assert.equal(parsePullRequest(JSON.stringify({ number: '1', title: 't', state: 'OPEN', isDraft: false, url: 'https://x.test' })), undefined);
	assert.equal(parsePullRequest(JSON.stringify({ number: 1, title: 2, state: 'OPEN', isDraft: false, url: 'https://x.test' })), undefined);
	assert.equal(parsePullRequest(JSON.stringify({ number: 1, title: 't', state: 'OPEN', isDraft: 'no', url: 'https://x.test' })), undefined);
	assert.equal(parsePullRequest(JSON.stringify({ number: 1, title: 't', state: 'OPEN', isDraft: false, url: 'http://x.test' })), undefined);
});

test('readGit combines status and numstat', async () => {
	const run = async (program: string, args: readonly string[]): Promise<string | undefined> => {
		assert.equal(program, 'git');
		assert.deepEqual(args.slice(0, 2), ['-c', 'core.fsmonitor=false']);
		if (args.includes('status')) {
			return '# branch.head main\n# branch.ab +0 -0\n1 .M N... 100644 100644 100644 abc def src/a.ts\n';
		}
		if (args.includes('diff')) {
			return '5\t1\tsrc/a.ts\n';
		}
		return undefined;
	};
	assert.deepEqual(await readGit('C:\\repo', run), { branch: 'main', detached: false, ahead: 0, behind: 0, files: 1, added: 5, removed: 1 });
});

test('readGit returns undefined when status fails and zeros when diff fails', async () => {
	assert.equal(await readGit('C:\\repo', async () => undefined), undefined);
	const run = async (_program: string, args: readonly string[]): Promise<string | undefined> => {
		if (args.includes('status')) {
			return '# branch.head main\n# branch.ab +0 -0\n';
		}
		return undefined;
	};
	assert.deepEqual(await readGit('C:\\repo', run), { branch: 'main', detached: false, ahead: 0, behind: 0, files: 0, added: 0, removed: 0 });
});

test('readPullRequest returns parsed pull request or undefined', async () => {
	const pr = JSON.stringify({ number: 7, title: 'T', state: 'CLOSED', isDraft: false, url: 'https://github.com/o/r/pull/7' });
	assert.deepEqual(await readPullRequest('C:\\repo', async () => pr), { number: 7, title: 'T', state: 'CLOSED', draft: false, url: 'https://github.com/o/r/pull/7' });
	assert.equal(await readPullRequest('C:\\repo', async () => undefined), undefined);
});

test('findProgram never takes a program from the working folder', () => {
	const planted = new Set(['git.exe', '.\\git.exe', 'C:\\Git\\cmd\\git.exe']);
	const find = (searchPath: string) => findProgram('git', searchPath, 'win32', file => planted.has(file));
	assert.deepEqual([find('.;;bin;C:\\Git\\cmd'), find('.;bin'), find('')], ['C:\\Git\\cmd\\git.exe', undefined, undefined]);
});
