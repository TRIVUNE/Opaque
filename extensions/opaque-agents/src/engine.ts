/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The agents engine: our own copy of T3 Code's server, started by Opaque on this computer. No vscode in this file.

import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { connect, type Socket } from 'node:net';
import { homedir } from 'node:os';
import * as path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
/** The engine's port. It is fixed, because the page's sign-ins belong to its address. */
const port = 3775;
/** The agents page, on this computer only. */
export const pageUrl = `http://127.0.0.1:${port}`;
const startTimeoutMs = 60_000;

/** Variables an agent must not get: API keys would replace the user's plan, and the rest belongs to Opaque itself. */
const removedVariables = /^(ANTHROPIC_API_KEY|ANTHROPIC_AUTH_TOKEN|OPENAI_API_KEY|NODE_OPTIONS|CLAUDECODE|CLAUDE_CODE_.*|VSCODE_.*|ELECTRON_.*)$/u;

/**
 * What a terminal that runs an agent changes in the environment: the removed variables are taken out.
 * @param environment Opaque's own environment.
 */
export function agentTerminalEnvironment(environment: NodeJS.ProcessEnv): Record<string, null> {
	return Object.fromEntries(Object.keys(environment).filter(name => removedVariables.test(name) && !/^(VSCODE|ELECTRON)_/u.test(name)).map(name => [name, null]));
}

/**
 * The environment of the engine and of every agent it starts.
 * @param environment Opaque's own environment.
 * @param home The engine's folder.
 */
export function engineEnvironment(environment: NodeJS.ProcessEnv, home: string): NodeJS.ProcessEnv {
	const kept = Object.entries(environment).filter(([name]) => !removedVariables.test(name));
	return { ...Object.fromEntries(kept), T3CODE_HOME: home, T3CODE_TELEMETRY_ENABLED: 'false' };
}

/**
 * Reads the one-time sign-in address the engine made. An address of any other server is refused.
 * @param output What the engine printed.
 */
export function readSignInUrl(output: string): string | undefined {
	try {
		const { pairUrl } = JSON.parse(output) as { pairUrl?: unknown };
		return typeof pairUrl === 'string' && pairUrl.startsWith(`${pageUrl}/pair#`) ? pairUrl.replace('/pair#', `/pair?host=${encodeURIComponent(pageUrl)}#`) : undefined;
	} catch {
		return undefined;
	}
}

/** How long the engine goes on without any window, so closing one window and opening another keeps it running. */
const graceMs = 10_000;

/**
 * The address where the keeper of the engine listens, on this computer only.
 * @param platform The operating system.
 * @param home The engine's folder. Every home has its own keeper.
 */
export function keeperAddress(platform: NodeJS.Platform, home: string): string {
	const id = createHash('sha256').update(home).digest('hex').slice(0, 16);
	return platform === 'win32' ? `\\\\.\\pipe\\opx-agents-${id}` : path.join(home, `keeper-${id}.sock`);
}

/** The agents engine as one window sees it. It runs while any window holds it; see `keeper.ts`. */
export class AgentsEngine {
	private hold: Socket | undefined;
	private starting: Promise<string | undefined> | undefined;
	private readonly program: string;
	private readonly keeper: string;
	private readonly home = path.join(homedir(), '.opx', 'agents');

	/**
	 * @param program The engine's main file.
	 * @param keeper The program that runs the engine for all windows.
	 */
	constructor(program: string, keeper: string) {
		this.program = program;
		this.keeper = keeper;
	}

	/** Holds the engine, and starts it unless it runs. Returns its id, or undefined when it does not start. */
	start(): Promise<string | undefined> {
		this.starting ??= this.startNow().finally(() => this.starting = undefined);
		return this.starting;
	}

	/** Makes a one-time sign-in address. It is a secret: it is never logged or stored. */
	async createSignInUrl(): Promise<string | undefined> {
		try {
			const args = [this.program, 'auth', 'pairing', 'create', '--label', 'Opaque', '--ttl', '5m', '--base-url', pageUrl, '--json'];
			const { stdout } = await run(process.execPath, args, { env: this.environment(), cwd: homedir(), timeout: 30_000, windowsHide: true });
			return readSignInUrl(stdout);
		} catch {
			return undefined;
		}
	}

	/**
	 * Makes a folder known to the engine, so chats can work in it. A folder it knows already stays as it is.
	 * @param folder The folder's path. It is passed as one argument, never through a shell.
	 */
	async addProject(folder: string): Promise<void> {
		try {
			await run(process.execPath, [this.program, 'project', 'add', folder], { env: this.environment(), cwd: homedir(), timeout: 60_000, windowsHide: true });
		} catch {
			// It was known already, or the page says that the folder cannot be used.
		}
	}

	/** Lets the engine go. It stops when no other window holds it. */
	dispose(): void {
		this.hold?.destroy();
		this.hold = undefined;
	}

	private environment(): NodeJS.ProcessEnv {
		// Opaque's own program runs the engine as Node.js, so the user needs no other install.
		return { ...engineEnvironment(process.env, this.home), ELECTRON_RUN_AS_NODE: '1' };
	}

	private async id(): Promise<string | undefined> {
		try {
			const response = await fetch(`${pageUrl}/.well-known/t3/environment`, { signal: AbortSignal.timeout(2000) });
			const { environmentId } = await response.json() as { environmentId?: unknown };
			return response.ok && typeof environmentId === 'string' ? environmentId : undefined;
		} catch {
			return undefined;
		}
	}

	private connect(): Promise<boolean> {
		return new Promise(resolve => {
			const hold = connect(keeperAddress(process.platform, this.home));
			hold.on('error', () => resolve(false));
			hold.on('connect', () => {
				this.hold = hold;
				resolve(true);
			});
			hold.on('close', () => {
				if (this.hold === hold) {
					this.hold = undefined;
				}
			});
		});
	}

	private async startNow(): Promise<string | undefined> {
		const deadline = Date.now() + startTimeoutMs;
		mkdirSync(this.home, { recursive: true });
		if (this.hold === undefined && !await this.connect()) {
			const engineArgs = [this.program, 'serve', '--host', '127.0.0.1', '--port', String(port)];
			const address = keeperAddress(process.platform, this.home);
			const child = spawn(process.execPath, [this.keeper, address, String(graceMs), ...engineArgs], { env: this.environment(), cwd: homedir(), detached: true, stdio: 'ignore', windowsHide: true });
			child.on('error', () => undefined);
			child.unref();
			while (!await this.connect()) {
				if (Date.now() > deadline) {
					return undefined;
				}
				await wait(200);
			}
		}
		while (this.hold !== undefined && Date.now() < deadline) {
			const id = await this.id();
			if (id !== undefined) {
				return id;
			}
			await wait(300);
		}
		return undefined;
	}
}
