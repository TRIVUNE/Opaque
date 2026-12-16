/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { ensureHcRunning, findHc, stopHc, type HcRun } from '../hc/server.ts';

const installed = path.join('C:\\Users\\me\\AppData\\Local', 'Programs', 'herdr-core', 'hc.exe');
const installedLong = path.join('C:\\Users\\me\\AppData\\Local', 'Programs', 'herdr-core', 'herdr-core.exe');

test('finds hc in LOCALAPPDATA', () => {
	assert.deepStrictEqual([
		findHc({ LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local' }, file => file === installed),
		findHc({ LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local' }, file => file === installedLong),
	], [installed, installedLong]);
});

test('prefers the setting', () => {
	assert.equal(findHc({ LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local' }, () => true, 'D:\\tools\\hc.exe'), 'D:\\tools\\hc.exe');
});

test('falls back to PATH when the setting file is missing', () => {
	const onPath = path.join('D:\\bin', 'hc.exe');
	assert.equal(findHc({ PATH: ['C:\\x', 'D:\\bin'].join(path.delimiter) }, file => file === onPath, 'E:\\gone\\hc.exe'), onPath);
});

test('reports a missing binary', () => {
	assert.equal(findHc({ LOCALAPPDATA: 'C:\\L', PATH: 'C:\\a' + path.delimiter + 'C:\\b' }, () => false), undefined);
});

test('starts the server only when status reports none', async () => {
	const calls: string[][] = [];
	const run: HcRun = async (_hc, args) => {
		calls.push([...args]);
		return { code: args[1] === 'status' && calls.length === 1 ? 5 : 0 };
	};
	await ensureHcRunning('hc', run);
	await ensureHcRunning('hc', async (_hc, args) => { calls.push([...args]); return { code: 0 }; });
	assert.deepStrictEqual(calls, [['server', 'status'], ['server', 'start'], ['server', 'status'], ['server', 'status']]);
});

test('says so when the server will not start', async () => {
	await assert.rejects(ensureHcRunning('hc', async () => ({ code: 1 })), /hc server start/u);
});

test('stops the server through hc', async () => {
	const calls: string[][] = [];
	await stopHc('hc', async (_hc, args) => { calls.push([...args]); return { code: 0 }; });
	assert.deepStrictEqual(calls, [['server', 'stop']]);
});
