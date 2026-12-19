/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { win32 } from '../../../../../base/common/path.js';
import { IProcessEnvironment } from '../../../../../base/common/platform.js';
import { IShellLaunchConfig } from '../../../../../platform/terminal/common/terminal.js';

// Pure rules for terminals that stay alive when Opaque closes: their shell runs in our own terminal server, and VS Code
// shows it with our attach program (opaque-attach). The attach program finds or starts the server
// (extensions/opaque-agents/src/terminalServer/), which starts the shell the request names.

/** The name of the variable that carries the request to the terminal server, through the attach program's environment. */
export const aliveRequestVariable = 'OPAQUE_TERMINAL_START';

const maxNameLength = 32;
const historyLines = 5000;

/** What the rules know about the machine and the terminal besides its launch config. */
export interface AliveContext {
	readonly isWindows: boolean;
	/** The path of the attach program, or undefined when it was not found. */
	readonly attachPath: string | undefined;
	readonly shouldPersist: boolean;
	/** The shell integration nonce of the terminal. */
	readonly nonce: string | undefined;
	readonly keepAlive: boolean;
}

/** One shell the terminal server keeps, as `--list` reports it. */
export interface KeptShell {
	readonly name: string;
	readonly pid: number;
	readonly cols: number;
	readonly rows: number;
	readonly viewer: boolean;
	readonly cwd: string;
	readonly memoryBytes: number | null;
}

/** Where the terminal server of a session listens and keeps its state. */
export interface ServerPlace {
	readonly pipeName: string;
	readonly stateDir: string;
}

/** What is needed to start one terminal in the terminal server. */
export interface AliveLaunch {
	readonly attachPath: string;
	readonly name: string;
	/** The program of Opaque, which runs the server and the start program as Node. */
	readonly execPath: string;
	readonly serverScript: string;
	readonly place: ServerPlace;
	/** Absent: the shell starts without shell integration. */
	readonly scriptsFolder?: string;
}

/**
 * The place of the terminal server of this user and session, or undefined when the environment lacks USERNAME or LOCALAPPDATA.
 * The session is OPAQUE_TERMINAL_SESSION when valid, else `default` for a built Opaque and `dev` for a dev build, so a dev build never shares a server with an installed one.
 * @param env The environment of the backend.
 * @param isBuilt Whether this is a built Opaque.
 */
export function terminalServerPlace(env: IProcessEnvironment, isBuilt: boolean): ServerPlace | undefined {
	const userName = env.USERNAME;
	const localAppData = env.LOCALAPPDATA;
	if (!userName || !localAppData) {
		return undefined;
	}
	const requested = env.OPAQUE_TERMINAL_SESSION;
	const session = requested !== undefined && /^[A-Za-z0-9_-]{1,32}$/.test(requested) ? requested : (isBuilt ? 'default' : 'dev');
	return {
		pipeName: `opaque-terminals-${userName}-${session}`,
		stateDir: win32.join(localAppData, 'Opaque', 'terminals', session),
	};
}

/**
 * The name the terminal server knows the terminal by: the nonce without dashes. A UUID without dashes has 32 characters, which the server allows.
 * @param nonce The shell integration nonce.
 */
export function aliveTerminalName(nonce: string): string {
	return nonce.replace(/-/g, '').toLowerCase().slice(0, maxNameLength);
}

/**
 * Tells whether a terminal runs in the terminal server. Task, extension, hidden, transient and reconnecting terminals stay VS Code's own.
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
	return isOrdinary && context.keepAlive && context.isWindows && context.attachPath !== undefined && context.shouldPersist
		&& !!context.nonce && !!config.executable;
}

/** The request as the terminal server reads it (StartRequest in opaque-agents' protocol.ts; the name goes on the attach command line). */
function requestJson(config: IShellLaunchConfig, launch: AliveLaunch): string {
	return JSON.stringify({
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
		executable: launch.attachPath,
		args: [
			'--pipe', launch.place.pipeName,
			'--state', launch.place.stateDir,
			'--name', launch.name,
			'--history', String(historyLines),
			'--node', launch.execPath,
			'--server', launch.serverScript,
		],
		env: { ...config.env, [aliveRequestVariable]: requestJson(config, launch) },
	};
}

/**
 * The arguments that make the attach program kill a terminal.
 * @param place The place of the terminal server.
 * @param name The name of the terminal.
 */
export function attachKillArgs(place: ServerPlace, name: string): string[] {
	return ['--pipe', place.pipeName, '--state', place.stateDir, '--kill', name];
}

/** The arguments that make the attach program write the list of kept shells to a file. */
export function attachListArgs(place: ServerPlace, outFile: string): string[] {
	return ['--pipe', place.pipeName, '--state', place.stateDir, '--list', '--out', outFile];
}

/** The arguments that make the attach program end the terminal server and every kept shell. */
export function attachQuitArgs(place: ServerPlace): string[] {
	return ['--pipe', place.pipeName, '--state', place.stateDir, '--quit'];
}

function isKeptShell(value: unknown): value is KeptShell {
	if (typeof value !== 'object' || value === null) {
		return false;
	}
	const shell = value as Record<string, unknown>;
	return typeof shell.name === 'string'
		&& typeof shell.pid === 'number'
		&& typeof shell.cols === 'number'
		&& typeof shell.rows === 'number'
		&& typeof shell.viewer === 'boolean'
		&& typeof shell.cwd === 'string'
		&& (shell.memoryBytes === null || typeof shell.memoryBytes === 'number');
}

/** The shells in the file `--list` wrote, or undefined when the text is not in the shape of the contract. */
export function parseKeptList(text: string): KeptShell[] | undefined {
	let parsed: unknown;
	try {
		parsed = JSON.parse(text);
	} catch {
		return undefined;
	}
	const terminals = typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>).terminals : undefined;
	if (!Array.isArray(terminals) || !terminals.every(isKeptShell)) {
		return undefined;
	}
	return terminals;
}

/** The memory as text, for example `312 MB`, or undefined when it is not known. */
export function formatMemory(bytes: number | null): string | undefined {
	if (bytes === null) {
		return undefined;
	}
	const mega = 1024 * 1024;
	if (bytes >= 1024 * mega) {
		return `${(bytes / (1024 * mega)).toFixed(1)} GB`;
	}
	if (bytes >= mega) {
		return `${Math.round(bytes / mega)} MB`;
	}
	return `${Math.round(bytes / 1024)} KB`;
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
