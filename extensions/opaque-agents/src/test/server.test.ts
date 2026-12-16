/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readEnvironmentId, readPairingUrl, serveArgs, t3Invocation } from '../server.ts';

test('starts T3 Code for this computer only, through cmd.exe on Windows', () => {
	assert.deepStrictEqual([t3Invocation('win32', serveArgs(3773)), t3Invocation('linux', serveArgs(3773)), t3Invocation('win32', ['pair'], 'keepOpen')], [
		{ file: 'cmd.exe', args: ['/d', '/c', 't3', 'serve', '--host', '127.0.0.1', '--port', '3773'] },
		{ file: 't3', args: ['serve', '--host', '127.0.0.1', '--port', '3773'] },
		{ file: 'cmd.exe', args: ['/d', '/k', 't3', 'pair'] },
	]);
});

test('recognizes T3 Code and nothing else on the port', () => {
	assert.deepStrictEqual([
		readEnvironmentId('{"environmentId":"abc","serverVersion":"0.1.16"}'),
		readEnvironmentId('{"environmentId":"abc"}'),
		readEnvironmentId('{"environmentId":"","serverVersion":"0.1.16"}'),
		readEnvironmentId('<html>another program</html>'),
		readEnvironmentId('null'),
	], ['abc', undefined, undefined, undefined, undefined]);
});

test('takes a sign-in address only for this computer', () => {
	const read = (pairUrl: string) => readPairingUrl(JSON.stringify({ pairUrl }), 3773);
	assert.deepStrictEqual([
		read('http://127.0.0.1:3773/pair#token=ONE'),
		read('http://127.0.0.1:37731/pair#token=ONE'),
		read('http://127.0.0.1:3773@evil.example/pair#token=ONE'),
		read('https://evil.example/pair#token=ONE'),
		readPairingUrl('no json', 3773),
	], ['http://127.0.0.1:3773/pair#token=ONE', undefined, undefined, undefined, undefined]);
});
