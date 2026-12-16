/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The agents engine: our own copy of T3 Code's server, started by OPX on this computer. No vscode in this file.

import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { homedir } from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
/** The engine's port. It is fixed, because the page's sign-ins belong to its address. */
const port = 3775;
/** The agents page, on this computer only. */
export const pageUrl = `http://127.0.0.1:${port}`;
const startTimeoutMs = 60_000;

/** Variables an agent must not get: API keys would replace the user's plan, and the rest belongs to OPX itself. */
const removedVariables = /^(ANTHROPIC_API_KEY|ANTHROPIC_AUTH_TOKEN|OPENAI_API_KEY|NODE_OPTIONS|CLAUDECODE|CLAUDE_CODE_.*|VSCODE_.*|ELECTRON_.*)$/u;

/**
 * The environment of the engine and of every agent it starts.
 * @param environment OPX's own environment.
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

export class AgentsEngine {
	private process: ChildProcess | undefined;
	private starting: Promise<string | undefined> | undefined;
	private readonly program: string;
	private readonly home = path.join(homedir(), '.opx', 'agents');

	/** @param program The engine's main file. */
	constructor(program: string) {
		this.program = program;
	}

	/** Starts the engine unless it runs, here or in another OPX window. Returns its id, or undefined when it does not start. */
	start(): Promise<string | undefined> {
		this.starting ??= this.startNow().finally(() => this.starting = undefined);
		return this.starting;
	}

	/** Makes a one-time sign-in address. It is a secret: it is never logged or stored. */
	async createSignInUrl(): Promise<string | undefined> {
		try {
			const args = [this.program, 'auth', 'pairing', 'create', '--label', 'OPX', '--ttl', '5m', '--base-url', pageUrl, '--json'];
			const { stdout } = await run(process.execPath, args, { env: this.environment(), cwd: homedir(), timeout: 30_000, windowsHide: true });
			return readSignInUrl(stdout);
		} catch {
			return undefined;
		}
	}

	/** Stops the engine, if this window started it. */
	dispose(): void {
		this.process?.kill();
		this.process = undefined;
	}

	private environment(): NodeJS.ProcessEnv {
		// OPX's own program runs the engine as Node.js, so the user needs no other install.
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

	private async startNow(): Promise<string | undefined> {
		const running = await this.id();
		if (running !== undefined) {
			return running;
		}
		const child = spawn(process.execPath, [this.program, 'serve', '--host', '127.0.0.1', '--port', String(port)], { env: this.environment(), cwd: homedir(), stdio: 'ignore', windowsHide: true });
		this.process = child;
		let ended = false;
		child.on('error', () => ended = true);
		child.on('exit', () => ended = true);
		for (const deadline = Date.now() + startTimeoutMs; !ended && Date.now() < deadline;) {
			const id = await this.id();
			if (id !== undefined) {
				return id;
			}
			await new Promise(resolve => setTimeout(resolve, 300));
		}
		return undefined;
	}
}
