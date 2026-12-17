/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { IProcessEnvironment } from '../../../../../base/common/platform.js';
import { IShellLaunchConfig } from '../../../../../platform/terminal/common/terminal.js';

// Pure rules for terminals that stay alive when Opaque closes: their shell runs in `hc`, and VS Code shows it with
// `hc attach`. The start program (extensions/opaque-agents/src/startTerminal.ts) asks `hc` to run the shell.

/** The name of the variable that carries the request to the start program. */
export const aliveRequestVariable = 'OPAQUE_TERMINAL_START';

const maxNameLength = 32;
const historyLines = 5000;

/** What the rules know about the machine and the terminal besides its launch config. */
export interface AliveContext {
	readonly isWindows: boolean;
	/** The path of `hc`, or undefined when it was not found. */
	readonly hcPath: string | undefined;
	readonly shouldPersist: boolean;
	/** The shell integration nonce of the terminal. */
	readonly nonce: string | undefined;
}

/** What is needed to start one terminal in `hc`. */
export interface AliveLaunch {
	readonly hcPath: string;
	readonly name: string;
	/** The program of Opaque, which runs the start program as Node. */
	readonly execPath: string;
	readonly startProgram: string;
	/** Absent: the shell starts without shell integration. */
	readonly scriptsFolder?: string;
}

/**
 * The name `hc` knows the terminal by: the nonce without dashes. A UUID without dashes has 32 characters, which `hc` allows.
 * @param nonce The shell integration nonce.
 */
export function aliveTerminalName(nonce: string): string {
	return nonce.replace(/-/g, '').toLowerCase().slice(0, maxNameLength);
}

/**
 * Tells whether a terminal runs in `hc`. Task, extension, hidden, transient and reconnecting terminals stay VS Code's own.
 * @param config The launch config of the terminal.
 * @param context What is known besides the config.
 */
export function staysAlive(config: IShellLaunchConfig, context: AliveContext): boolean {
	const isOrdinary = !config.isFeatureTerminal
		&& !config.isExtensionOwnedTerminal
		&& !config.hideFromUser
		&& !config.isTransient
		&& !config.customPtyImplementation
		&& config.type !== 'Task'
		&& !config.reconnectionProperties
		&& !config.attachPersistentProcess;
	return isOrdinary && context.isWindows && context.hcPath !== undefined && context.shouldPersist
		&& !!context.nonce && !!config.executable;
}

/**
 * The command line for `cmd.exe`: run the start program as Node, then show the shell with `hc attach`.
 * ELECTRON_RUN_AS_NODE is set here because VS Code removes ELECTRON_* variables from a terminal's environment.
 * @param launch The paths and the name.
 */
export function aliveCommandLine(launch: AliveLaunch): string {
	const setNode = 'set "ELECTRON_RUN_AS_NODE=1"';
	const runStart = `"${launch.execPath}" "${launch.startProgram}"`;
	const attach = `"${launch.hcPath}" attach ${launch.name} --history ${historyLines}`;
	return `/d /s /c "${setNode}&&${runStart}&${attach}"`;
}

/** The request as the start program reads it (the interface TerminalRequest of opaque-agents). */
function requestJson(config: IShellLaunchConfig, launch: AliveLaunch): string {
	return JSON.stringify({
		hcPath: launch.hcPath,
		name: launch.name,
		executable: config.executable,
		args: config.args,
		scriptsFolder: launch.scriptsFolder,
	});
}

/**
 * The launch config that runs the terminal through the start program.
 * @param config The config VS Code wants to start.
 * @param launch The paths and the name.
 */
export function aliveShellLaunchConfig(config: IShellLaunchConfig, launch: AliveLaunch): IShellLaunchConfig {
	return {
		...config,
		executable: 'cmd.exe',
		args: aliveCommandLine(launch),
		env: { ...config.env, [aliveRequestVariable]: requestJson(config, launch) },
	};
}

/**
 * The environment of the process: a copy of the given one plus the request. VS Code builds it again from the config after a restart.
 * @param env The environment VS Code wants to pass.
 * @param config The config VS Code wants to start.
 * @param launch The paths and the name.
 */
export function aliveEnvironment(env: IProcessEnvironment, config: IShellLaunchConfig, launch: AliveLaunch): IProcessEnvironment {
	return { ...env, [aliveRequestVariable]: requestJson(config, launch) };
}
