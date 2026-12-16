/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FolderFactsReader } from '../folderFacts.ts';
import type { Run } from '../gitInfo.ts';

function makeRun(counts: { git: number; pr: number }, responses?: { status?: string; numstat?: string; pr?: string; prByCall?: readonly (string | undefined)[] }): Run {
	return async (program, args) => {
		if (program === 'git') {
			counts.git++;
			if (args.includes('status')) {
				return responses?.status ?? '# branch.head main\n# branch.ab +0 -0\n';
			}
			if (args.includes('diff')) {
				return responses?.numstat ?? '';
			}
		}
		if (program === 'gh') {
			const index = counts.pr;
			counts.pr++;
			if (responses?.prByCall) {
				return responses.prByCall[index];
			}
			return responses?.pr ?? JSON.stringify({ number: 1, title: 'T', state: 'OPEN', isDraft: false, url: 'https://github.com/o/r/pull/1' });
		}
		return undefined;
	};
}

test('read returns folder name and git facts', async () => {
	const counts = { git: 0, pr: 0 };
	const reader = new FolderFactsReader(makeRun(counts, { status: '# branch.head main\n# branch.ab +1 -2\n1 .M N... 100644 100644 100644 abc def a.ts\n', numstat: '3\t1\ta.ts\n' }), () => 0);
	const facts = await reader.read('C:\\repo');
	assert.deepEqual(facts, {
		folder: 'C:\\repo',
		git: { branch: 'main', detached: false, ahead: 1, behind: 2, files: 1, added: 3, removed: 1 },
		pullRequest: { number: 1, title: 'T', state: 'OPEN', draft: false, url: 'https://github.com/o/r/pull/1' },
	});
});

test('git facts are cached for 5 seconds and pull request for 60 seconds', async () => {
	const counts = { git: 0, pr: 0 };
	let now = 0;
	const reader = new FolderFactsReader(makeRun(counts), () => now);
	await reader.read('C:\\repo');
	assert.deepEqual([counts.git, counts.pr], [2, 1]);
	await reader.read('C:\\repo');
	assert.deepEqual([counts.git, counts.pr], [2, 1]);
	now = 4999;
	await reader.read('C:\\repo');
	assert.deepEqual([counts.git, counts.pr], [2, 1]);
	now = 5000;
	await reader.read('C:\\repo');
	assert.deepEqual([counts.git, counts.pr], [4, 1]);
	now = 9999;
	await reader.read('C:\\repo');
	assert.deepEqual([counts.git, counts.pr], [4, 1]);
	now = 60000;
	await reader.read('C:\\repo');
	assert.deepEqual([counts.git, counts.pr], [6, 2]);
});

test('two reads for same folder at same time share one run', async () => {
	const counts = { git: 0, pr: 0 };
	let resolveStatus: ((v: string | undefined) => void) | undefined;
	let resolveDiff: ((v: string | undefined) => void) | undefined;
	let resolvePr: ((v: string | undefined) => void) | undefined;
	const run: Run = (program, args) => {
		if (program === 'git' && args.includes('status')) {
			counts.git++;
			return new Promise(resolve => { resolveStatus = resolve; });
		}
		if (program === 'git' && args.includes('diff')) {
			counts.git++;
			return new Promise(resolve => { resolveDiff = resolve; });
		}
		if (program === 'gh') {
			counts.pr++;
			return new Promise(resolve => { resolvePr = resolve; });
		}
		return Promise.resolve(undefined);
	};
	const reader = new FolderFactsReader(run, () => 0);
	const a = reader.read('C:\\repo');
	const b = reader.read('C:\\repo');
	assert.equal(counts.git, 1);
	assert.ok(resolveStatus);
	resolveStatus('# branch.head main\n# branch.ab +0 -0\n');
	await Promise.resolve();
	await Promise.resolve();
	await Promise.resolve();
	assert.equal(counts.git, 2);
	assert.ok(resolveDiff);
	resolveDiff('');
	await Promise.resolve();
	await Promise.resolve();
	await Promise.resolve();
	assert.equal(counts.pr, 1);
	assert.ok(resolvePr);
	resolvePr(JSON.stringify({ number: 1, title: 'T', state: 'OPEN', isDraft: false, url: 'https://github.com/o/r/pull/1' }));
	const [fa, fb] = await Promise.all([a, b]);
	assert.deepEqual(fa, fb);
	assert.deepEqual([counts.git, counts.pr], [2, 1]);
});

test('pull request is asked only when folder has a branch and is not detached', async () => {
	const counts = { git: 0, pr: 0 };
	const reader = new FolderFactsReader(makeRun(counts, { status: '# branch.head (detached)\n# branch.ab +0 -0\n' }), () => 0);
	const facts = await reader.read('C:\\repo');
	assert.equal(counts.pr, 0);
	assert.equal(facts.pullRequest, undefined);
	assert.equal(facts.git?.detached, true);

	const counts2 = { git: 0, pr: 0 };
	const reader2 = new FolderFactsReader(makeRun(counts2, { status: '# branch.ab +0 -0\n' }), () => 0);
	const facts2 = await reader2.read('C:\\repo');
	assert.equal(counts2.pr, 0);
	assert.equal(facts2.pullRequest, undefined);
});

test('pull request is asked again when branch changes even inside 60 seconds', async () => {
	const counts = { git: 0, pr: 0 };
	let now = 0;
	let branch = 'main';
	const run: Run = async (program, args) => {
		if (program === 'git' && args.includes('status')) {
			counts.git++;
			return `# branch.head ${branch}\n# branch.ab +0 -0\n`;
		}
		if (program === 'git' && args.includes('diff')) {
			counts.git++;
			return '';
		}
		if (program === 'gh') {
			counts.pr++;
			return JSON.stringify({ number: counts.pr, title: branch, state: 'OPEN', isDraft: false, url: `https://github.com/o/r/pull/${counts.pr}` });
		}
		return undefined;
	};
	const reader = new FolderFactsReader(run, () => now);
	const first = await reader.read('C:\\repo');
	assert.equal(first.pullRequest?.number, 1);
	now = 10000;
	branch = 'feature';
	const second = await reader.read('C:\\repo');
	assert.equal(second.pullRequest?.number, 2);
	assert.equal(counts.pr, 2);
});

test('forget drops git facts but keeps pull request', async () => {
	const counts = { git: 0, pr: 0 };
	let now = 0;
	const reader = new FolderFactsReader(makeRun(counts), () => now);
	await reader.read('C:\\repo');
	assert.deepEqual([counts.git, counts.pr], [2, 1]);
	reader.forget('C:\\repo');
	await reader.read('C:\\repo');
	assert.deepEqual([counts.git, counts.pr], [4, 1]);
});

test('keeps at most 50 folders and drops the one read longest ago', async () => {
	const counts = { git: 0, pr: 0 };
	let now = 0;
	const reader = new FolderFactsReader(makeRun(counts), () => now);
	for (let i = 0; i < 50; i++) {
		await reader.read(`C:\\repo${i}`);
		now++;
	}
	// touch repo0 to make it most recent (within cache TTL)
	now = 10;
	await reader.read('C:\\repo0');
	assert.equal(counts.git, 100);
	// add 51st, evicts repo1 (oldest lastRead=1)
	await reader.read('C:\\repo50');
	assert.equal(counts.git, 102);
	// repo1 evicted -> fresh read
	await reader.read('C:\\repo1');
	assert.equal(counts.git, 104);
	// repo0 still cached (was touched)
	await reader.read('C:\\repo0');
	assert.equal(counts.git, 104);
});

test('never throws when run fails', async () => {
	const run: Run = async () => undefined;
	const reader = new FolderFactsReader(run, () => 0);
	const facts = await reader.read('C:\\repo');
	assert.deepEqual(facts, { folder: 'C:\\repo' });
});

test('the pull request is gone after the folder leaves its branch', async () => {
	let now = 0;
	let branch = 'main';
	const base = makeRun({ git: 0, pr: 0 });
	const run: Run = async (program, args, folder) => program === 'git' && args.includes('status') ? `# branch.head ${branch}\n` : base(program, args, folder);
	const reader = new FolderFactsReader(run, () => now);
	const before = await reader.read('repo');
	now = 5000;
	branch = '(detached)';
	const after = await reader.read('repo');
	assert.deepEqual([before.pullRequest?.number, after.pullRequest], [1, undefined]);
});
