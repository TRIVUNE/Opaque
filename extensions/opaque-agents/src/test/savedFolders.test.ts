/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { decodeCwdReport, SavedFolders } from '../terminalServer/savedFolders.ts';

const dayMs = 24 * 60 * 60 * 1000;

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms));
}

describe('decodeCwdReport', () => {
	test('decodes a PowerShell report: doubled backslashes and \\x3b', () => {
		assert.equal(decodeCwdReport('P;Cwd=C:\\\\Users\\x3bme'), 'C:\\Users;me');
	});

	test('stops at the nonce of a Git Bash report', () => {
		assert.equal(decodeCwdReport('P;Cwd=C:\\\\work;4f2a-nonce'), 'C:\\work');
	});

	test('gives nothing for a payload that is not a folder report', () => {
		assert.deepStrictEqual(['A', 'P;IsWindows=True', ''].map(decodeCwdReport), [undefined, undefined, undefined]);
	});
});

describe('SavedFolders', () => {
	let stateDir = '';
	let folder = '';

	beforeEach(() => {
		stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opaque-saved-folders-'));
		folder = fs.mkdtempSync(path.join(os.tmpdir(), 'opaque-saved-target-'));
	});

	afterEach(() => {
		fs.rmSync(stateDir, { recursive: true, force: true });
		fs.rmSync(folder, { recursive: true, force: true });
	});

	const file = (): string => path.join(stateDir, 'terminals.json');

	test('a new instance reads back a folder that was set', async () => {
		(await SavedFolders.load(stateDir)).set('a', folder);
		await sleep(1500);
		assert.equal((await SavedFolders.load(stateDir)).folderOf('a'), folder);
	});

	test('a folder that does not exist, or a relative path, gives nothing', async () => {
		const missing = path.join(folder, 'gone');
		const saved = await SavedFolders.load(stateDir);
		saved.set('missing', missing);
		saved.set('relative', 'some\\folder');
		await sleep(1500);
		const loaded = await SavedFolders.load(stateDir);
		assert.deepStrictEqual([loaded.folderOf('missing'), loaded.folderOf('relative')], [undefined, undefined]);
	});

	test('an entry saved 31 days ago is dropped on load', async () => {
		const old = { cwd: folder, savedAt: Date.now() - 31 * dayMs };
		const fresh = { cwd: folder, savedAt: Date.now() - 1 * dayMs };
		fs.writeFileSync(file(), JSON.stringify({ version: 1, terminals: { old, fresh } }));
		const loaded = await SavedFolders.load(stateDir);
		assert.deepStrictEqual([loaded.folderOf('old'), loaded.folderOf('fresh')], [undefined, folder]);
	});

	test('a broken file means no saved folders and does not throw', async () => {
		fs.writeFileSync(file(), '{ not json');
		assert.equal((await SavedFolders.load(stateDir)).folderOf('a'), undefined);
	});

	test('a removed entry is gone after a reload', async () => {
		const saved = await SavedFolders.load(stateDir);
		saved.set('a', folder);
		await sleep(1500);
		saved.remove('a');
		await sleep(1500);
		assert.equal((await SavedFolders.load(stateDir)).folderOf('a'), undefined);
	});

	test('a shell that stays in one folder keeps its entry fresh, so it is not dropped after 30 days', async () => {
		const savedAt = Date.now() - 2 * dayMs;
		fs.writeFileSync(file(), JSON.stringify({ version: 1, terminals: { a: { cwd: folder, savedAt } } }));
		(await SavedFolders.load(stateDir)).set('a', folder);
		await sleep(1500);
		const entry = (JSON.parse(fs.readFileSync(file(), 'utf8')) as { terminals: Record<string, { savedAt: number }> }).terminals.a;
		assert.ok(entry.savedAt > savedAt + dayMs, `savedAt stayed ${entry.savedAt}`);
	});
});
