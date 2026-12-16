/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { engineEnvironment, readSignInUrl } from '../engine.ts';

test('gives agents no API key and none of OPX\'s own variables', () => {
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
