/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';
import { TitleEventSource } from '../../../../../../platform/terminal/common/terminal.js';
import { aliveCommandLine, aliveEnvironment, AliveContext, AliveLaunch, aliveShellLaunchConfig, aliveTerminalName, staysAlive } from '../../../common/terminal/aliveTerminal.js';

suite('Opaque - aliveTerminal', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	const launch: AliveLaunch = {
		hcPath: 'C:\\Users\\A B\\hc.exe',
		name: 'abc123',
		execPath: 'C:\\Program Files\\Opaque\\Opaque.exe',
		startProgram: 'C:\\Program Files\\Opaque\\resources\\app\\extensions\\opaque-agents\\dist\\startTerminal.js',
	};
	const context: AliveContext = { isWindows: true, hcPath: launch.hcPath, shouldPersist: true, nonce: 'n' };

	test('command line keeps paths with spaces in quotes', () => {
		assert.deepStrictEqual(
			aliveCommandLine(launch),
			'/d /s /c "set "ELECTRON_RUN_AS_NODE=1"&&"C:\\Program Files\\Opaque\\Opaque.exe" "C:\\Program Files\\Opaque\\resources\\app\\extensions\\opaque-agents\\dist\\startTerminal.js"&"C:\\Users\\A B\\hc.exe" attach abc123 --history 5000"'
		);
	});

	test('changed config and environment carry the request', () => {
		const config = { executable: 'pwsh.exe', args: ['-nologo'], env: { A: '1' }, name: 'x' };
		const request = JSON.stringify({ hcPath: launch.hcPath, name: 'abc123', executable: 'pwsh.exe', args: ['-nologo'] });
		assert.deepStrictEqual({
			config: aliveShellLaunchConfig(config, launch),
			env: aliveEnvironment({ B: '2' }, config, launch),
			name: aliveTerminalName('0A1B2C3D-4E5F-6071-8293-A4B5C6D7E8F9'),
		}, {
			config: { executable: 'cmd.exe', args: aliveCommandLine(launch), env: { A: '1', OPAQUE_TERMINAL_START: request }, name: 'x' },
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
			noHc: staysAlive(shell, { ...context, hcPath: undefined }),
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
			noHc: false,
			notWindows: false,
			notPersistent: false,
			noNonce: false,
		});
	});
});
