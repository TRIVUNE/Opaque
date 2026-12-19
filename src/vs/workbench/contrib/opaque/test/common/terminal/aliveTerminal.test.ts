/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';
import { TitleEventSource } from '../../../../../../platform/terminal/common/terminal.js';
import { aliveEnvironment, AliveContext, AliveLaunch, aliveShellLaunchConfig, aliveTerminalName, attachKillArgs, staysAlive, terminalServerPlace } from '../../../common/terminal/aliveTerminal.js';

suite('Opaque - aliveTerminal', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	const place = { pipeName: 'opaque-terminals-Rog-default', stateDir: 'C:\\Users\\A B\\AppData\\Local\\Opaque\\terminals\\default' };
	const launch: AliveLaunch = {
		attachPath: 'C:\\Program Files\\Opaque\\resources\\app\\extensions\\opaque-agents\\dist\\opaque-attach.exe',
		name: 'abc123',
		execPath: 'C:\\Program Files\\Opaque\\Opaque.exe',
		serverScript: 'C:\\Program Files\\Opaque\\resources\\app\\extensions\\opaque-agents\\dist\\terminalServer.js',
		place,
	};
	const context: AliveContext = { isWindows: true, attachPath: launch.attachPath, shouldPersist: true, nonce: 'n' };

	test('server place follows the session, the build and the environment', () => {
		const env = { USERNAME: 'Rog', LOCALAPPDATA: 'C:\\L' };
		assert.deepStrictEqual({
			good: terminalServerPlace({ ...env, OPAQUE_TERMINAL_SESSION: 'my_1' }, true),
			badBuilt: terminalServerPlace({ ...env, OPAQUE_TERMINAL_SESSION: 'a b' }, true),
			missingDev: terminalServerPlace(env, false),
			noUser: terminalServerPlace({ LOCALAPPDATA: 'C:\\L' }, true),
			noLocalAppData: terminalServerPlace({ USERNAME: 'Rog' }, true),
		}, {
			good: { pipeName: 'opaque-terminals-Rog-my_1', stateDir: 'C:\\L\\Opaque\\terminals\\my_1' },
			badBuilt: { pipeName: 'opaque-terminals-Rog-default', stateDir: 'C:\\L\\Opaque\\terminals\\default' },
			missingDev: { pipeName: 'opaque-terminals-Rog-dev', stateDir: 'C:\\L\\Opaque\\terminals\\dev' },
			noUser: undefined,
			noLocalAppData: undefined,
		});
	});

	test('kill arguments name the server and the terminal', () => {
		assert.deepStrictEqual(attachKillArgs(place, 'abc123'), ['--pipe', place.pipeName, '--state', place.stateDir, '--kill', 'abc123']);
	});

	test('changed config and environment carry the request', () => {
		const config = { executable: 'pwsh.exe', args: ['-nologo'], env: { A: '1' }, name: 'x' };
		const request = JSON.stringify({ executable: 'pwsh.exe', args: ['-nologo'] });
		assert.deepStrictEqual({
			config: aliveShellLaunchConfig(config, launch),
			env: aliveEnvironment({ B: '2' }, config, launch),
			name: aliveTerminalName('0A1B2C3D-4E5F-6071-8293-A4B5C6D7E8F9'),
		}, {
			config: {
				executable: launch.attachPath,
				args: ['--pipe', place.pipeName, '--state', place.stateDir, '--name', 'abc123', '--history', '5000', '--node', launch.execPath, '--server', launch.serverScript],
				env: { A: '1', OPAQUE_TERMINAL_START: request },
				name: 'x',
			},
			env: { B: '2', OPAQUE_TERMINAL_START: request },
			name: '0a1b2c3d4e5f60718293a4b5c6d7e8f9',
		});
	});

	test('which configs stay alive', () => {
		const shell = { executable: 'pwsh.exe' };
		assert.deepStrictEqual({
			plain: staysAlive(shell, context),
			feature: staysAlive({ ...shell, isFeatureTerminal: true }, context),
			task: staysAlive({ ...shell, type: 'Task' }, context),
			hidden: staysAlive({ ...shell, hideFromUser: true }, context),
			attached: staysAlive({ ...shell, attachPersistentProcess: { id: 1, pid: 1, title: '', titleSource: TitleEventSource.Api, cwd: '', shellIntegrationNonce: 'n' } }, context),
			noExecutable: staysAlive({}, context),
			noAttach: staysAlive(shell, { ...context, attachPath: undefined }),
			notWindows: staysAlive(shell, { ...context, isWindows: false }),
			notPersistent: staysAlive(shell, { ...context, shouldPersist: false }),
			noNonce: staysAlive(shell, { ...context, nonce: undefined }),
		}, {
			plain: true,
			feature: false,
			task: false,
			hidden: false,
			attached: false,
			noExecutable: false,
			noAttach: false,
			notWindows: false,
			notPersistent: false,
			noNonce: false,
		});
	});
});
