/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shellEnvironment, shellStart, type TerminalRequest } from '../terminalServer/shellStart.ts';

const scripts = 'C:\\Opx\\shell';
const windowsPowerShell = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
const pwsh = 'C:\\Program Files\\PowerShell\\7\\pwsh.exe';
const bash = 'C:\\Program Files\\Git\\bin\\bash.exe';
const cmd = 'C:\\Windows\\System32\\cmd.exe';
const powerShellCommand = 'try { . "C:\\Opx\\shell\\shellIntegration.ps1" } catch {}';
const powerShellEnv = { VSCODE_INJECTION: '1', VSCODE_STABLE: '0', VSCODE_A11Y_MODE: '0' };

function request(executable: string, args?: readonly string[] | string): TerminalRequest {
	return { hcPath: 'C:\\hc.exe', name: 'shell', executable, args, scriptsFolder: scripts };
}

test('starts each shell with its integration arguments', () => {
	assert.deepStrictEqual([
		shellStart(request(windowsPowerShell)),
		shellStart(request(pwsh, ['-NoLogo'])),
		shellStart(request(pwsh, ['-l'])),
		shellStart(request(bash)),
		shellStart(request(bash, ['--login'])),
		shellStart(request(cmd, ['/d'])),
		shellStart(request(bash, ['-c', 'ls'])),
		shellStart(request(cmd, 'dir /b')),
		shellStart({ ...request(pwsh), scriptsFolder: undefined }),
	], [
		{ argv: [windowsPowerShell, '-noexit', '-command', powerShellCommand], env: powerShellEnv },
		{ argv: [pwsh, '-noexit', '-command', powerShellCommand], env: powerShellEnv },
		{ argv: [pwsh, '-l', '-noexit', '-command', powerShellCommand], env: powerShellEnv },
		{ argv: [bash, '--init-file', 'C:\\Opx\\shell/shellIntegration-bash.sh'], env: { VSCODE_INJECTION: '1', VSCODE_STABLE: '0' } },
		{ argv: [bash, '--init-file', 'C:\\Opx\\shell/shellIntegration-bash.sh'], env: { VSCODE_INJECTION: '1', VSCODE_STABLE: '0', VSCODE_SHELL_LOGIN: '1' } },
		{ argv: [cmd, '/d'], env: {} },
		{ argv: [bash, '-c', 'ls'], env: {} },
		{ line: `"${cmd}" dir /b`, env: {} },
		{ argv: [pwsh], env: {} },
	]);
});

test('drops the variables only the start program needs and adds the given ones', () => {
	assert.deepStrictEqual(shellEnvironment({
		PATH: 'C:\\bin',
		ELECTRON_RUN_AS_NODE: '1',
		OPAQUE_TERMINAL_START: '{}',
		HC_SERVER: 'x',
		hc_path: 'y',
		UNSET: undefined,
		KEEP: 'k',
	}, { VSCODE_INJECTION: '1' }), { PATH: 'C:\\bin', KEEP: 'k', VSCODE_INJECTION: '1' });
});
