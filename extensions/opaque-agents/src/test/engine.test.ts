/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { engineEnvironment, keeperAddress, readSignInUrl } from '../engine.ts';

test('gives agents no API key and none of Opaque\'s own variables', () => {
	assert.deepStrictEqual(engineEnvironment({ PATH: 'p', ANTHROPIC_API_KEY: 'k', OPENAI_API_KEY: 'k', VSCODE_PID: '1', ELECTRON_RUN_AS_NODE: '1', CLAUDE_CONFIG_DIR: 'c' }, 'home'), {
		PATH: 'p', CLAUDE_CONFIG_DIR: 'c', T3CODE_HOME: 'home', T3CODE_TELEMETRY_ENABLED: 'false',
	});
});

test('takes a sign-in address only for this computer\'s engine', () => {
	const read = (pairUrl: string) => readSignInUrl(JSON.stringify({ pairUrl }));
	assert.deepStrictEqual([read('http://127.0.0.1:3775/pair#token=ONE'), read('http://127.0.0.1:3775@evil.example/pair#token=ONE'), readSignInUrl('no json')], [
		'http://127.0.0.1:3775/pair?host=http%3A%2F%2F127.0.0.1%3A3775#token=ONE', undefined, undefined,
	]);
});

test('the keeper runs the program while somebody holds it, and stops it afterwards', { timeout: 20_000 }, async () => {
	const home = mkdtempSync(path.join(tmpdir(), 'opx-keeper-'));
	const mark = path.join(home, 'alive');
	const program = path.join(home, 'program.mjs');
	writeFileSync(program, `import fs from 'node:fs'; setInterval(() => fs.writeFileSync(${JSON.stringify(mark)}, String(Date.now())), 50);`);
	const address = keeperAddress(process.platform, home);
	const start = () => spawn(process.execPath, ['--experimental-strip-types', path.resolve(import.meta.dirname, '..', 'keeper.ts'), address, '400', program], { stdio: 'ignore' });
	const hold = async () => {
		for (;;) {
			const socket = connect(address);
			if (await new Promise(resolve => socket.on('connect', () => resolve(true)).on('error', () => resolve(false)))) {
				return socket;
			}
			await wait(50);
		}
	};
	const read = () => existsSync(mark) ? readFileSync(mark, 'utf8') : '';
	// While the program runs, wait for its next heartbeat: starting node can take longer than any fixed time on a busy computer.
	const beatsWhileRunning = async () => {
		const before = read();
		const deadline = Date.now() + 10_000;
		while (Date.now() < deadline) {
			await wait(50);
			if (read() !== before) {
				return true;
			}
		}
		return false;
	};
	// After the program ended nothing writes the mark, so a fixed look is exact.
	const beatsAfterEnd = async () => {
		const before = read();
		await wait(700);
		return read() !== before;
	};
	const keeper = start();
	const ended = new Promise(resolve => keeper.on('exit', resolve));
	const first = await hold();
	const second = await hold();
	const withTwo = await beatsWhileRunning();
	first.destroy();
	await wait(600);
	const withOne = await beatsWhileRunning();
	second.destroy();
	await ended;
	assert.deepStrictEqual([withTwo, withOne, await beatsAfterEnd()], [true, true, false]);
	rmSync(home, { recursive: true, force: true });
});
