/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// Decides how a terminal's shell starts: which program, which arguments and which environment. It is pure, so the
// start program (startTerminal.ts) and its tests share it. The shell arguments copy VS Code's shell integration.

import * as path from 'node:path';

/** What Opaque asks the start program for, as JSON in the variable OPAQUE_TERMINAL_START. */
export interface TerminalRequest {
	readonly hcPath: string;
	readonly name: string;
	readonly executable: string;
	/** A string is a finished command line, as VS Code allows on Windows. */
	readonly args?: readonly string[] | string;
	/** The folder of VS Code's shell integration scripts. Absent: start the shell without them. */
	readonly scriptsFolder?: string;
}

/** How to start the shell: an argument list, or a finished command line, and the variables it needs. */
export interface ShellStart {
	readonly argv?: readonly string[];
	readonly line?: string;
	readonly env: Readonly<Record<string, string>>;
}

const noShellEnv: Readonly<Record<string, string>> = {};
const shellIntegrationVariables = { VSCODE_INJECTION: '1', VSCODE_STABLE: '0' };
const powerShellNoLogoArgs = ['-nol', '-nologo'];
const powerShellLoginArgs = ['-login', '-l'];
const bashLoginArgs = ['--login', '-l'];
const bashInteractiveArgs = ['-i', '--interactive'];
/** The variables that only the start program needs: they are not passed to the shell. */
const droppedEnvironmentName = /^(ELECTRON_RUN_AS_NODE|OPAQUE_TERMINAL_START|HC_)/i;

/**
 * Decides how the shell starts.
 * @param request What Opaque asked for.
 */
export function shellStart(request: TerminalRequest): ShellStart {
	if (typeof request.args === 'string') {
		return { line: `"${request.executable}" ${request.args}`, env: noShellEnv };
	}
	const args = request.args ?? [];
	const scriptsFolder = request.scriptsFolder;
	const name = path.win32.basename(request.executable).toLowerCase();
	if (scriptsFolder !== undefined && (name === 'powershell.exe' || name === 'pwsh.exe')) {
		return powerShellStart(request.executable, args, scriptsFolder);
	}
	if (scriptsFolder !== undefined && name === 'bash.exe') {
		return bashStart(request.executable, args, scriptsFolder);
	}
	return plainStart(request.executable, args);
}

/**
 * Makes the environment for the shell: the given one, without what only the start program needs, plus `added`.
 * @param env The environment of the start program.
 * @param added The variables the shell needs.
 */
export function shellEnvironment(env: NodeJS.ProcessEnv, added: Readonly<Record<string, string>>): Record<string, string> {
	const kept: Record<string, string> = {};
	for (const [variable, value] of Object.entries(env)) {
		if (value !== undefined && !droppedEnvironmentName.test(variable)) {
			kept[variable] = value;
		}
	}
	return { ...kept, ...added };
}

/** A shell with its arguments as they are, and no integration. */
function plainStart(executable: string, args: readonly string[]): ShellStart {
	return { argv: [executable, ...args], env: noShellEnv };
}

/** PowerShell with the integration script loaded at start. Other arguments start it without the integration. */
function powerShellStart(executable: string, args: readonly string[], scriptsFolder: string): ShellStart {
	const isLogin = isPowerShellLogin(args);
	if (!isPowerShellImplied(args) && !isLogin) {
		return plainStart(executable, args);
	}
	const loginArgs = isLogin ? ['-l'] : [];
	const loadScript = `try { . "${scriptsFolder}\\shellIntegration.ps1" } catch {}`;
	return {
		argv: [executable, ...loginArgs, '-noexit', '-command', loadScript],
		env: { ...shellIntegrationVariables, VSCODE_A11Y_MODE: '0' },
	};
}

/** Bash with its integration script as the init file. Other arguments start it without the integration. */
function bashStart(executable: string, args: readonly string[], scriptsFolder: string): ShellStart {
	const isLogin = isBashLogin(args);
	if (args.length !== 0 && !isLogin) {
		return plainStart(executable, args);
	}
	const loginVariables: Readonly<Record<string, string>> = isLogin ? { VSCODE_SHELL_LOGIN: '1' } : noShellEnv;
	return {
		argv: [executable, '--init-file', `${scriptsFolder}/shellIntegration-bash.sh`],
		env: { ...shellIntegrationVariables, ...loginVariables },
	};
}

/** No arguments, or only -NoLogo. */
function isPowerShellImplied(args: readonly string[]): boolean {
	const lower = args.map(arg => arg.toLowerCase());
	return lower.length === 0 || lower.length === 1 && powerShellNoLogoArgs.includes(lower[0]);
}

/** Only a login flag, optionally with -NoLogo. */
function isPowerShellLogin(args: readonly string[]): boolean {
	const lower = args.map(arg => arg.toLowerCase());
	const hasLogin = lower.some(arg => powerShellLoginArgs.includes(arg));
	const hasNoLogo = lower.some(arg => powerShellNoLogoArgs.includes(arg));
	return lower.length === 1 && hasLogin || lower.length === 2 && hasLogin && hasNoLogo;
}

/** Only the login flag, ignoring the interactive flag. */
function isBashLogin(args: readonly string[]): boolean {
	const lower = args.map(arg => arg.toLowerCase()).filter(arg => !bashInteractiveArgs.includes(arg));
	return lower.length === 1 && bashLoginArgs.includes(lower[0]);
}
