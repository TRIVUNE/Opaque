/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// One terminal pane can show a Claude Code chat of the session running in it. This module finds that session and
// opens the chat; it has no `vscode` import, so its rules are tested with injected dependencies.

import * as path from 'node:path';
import type { BridgeConnection } from './bridge.ts';
import { findClaudeSession, type ClaudeSession, type SessionReaders } from './claudeSessions.ts';

/** The session and folder remembered for one pane. */
interface Remembered {
	readonly sessionId: string;
	readonly cwd: string;
}

/** Claude itself, and a PowerShell. */
const claudeProgram = /^claude(\.exe)?$/iu;
const powerShell = /^(powershell|pwsh)(\.exe)?$/iu;

/** The connection, readers and engine functions the face switcher needs. */
export interface FacesDependencies extends SessionReaders {
	readonly connection: Pick<BridgeConnection, 'call'>;
	/** The Claude config folder, from the environment and home of the extension host. */
	readonly folder: string;
	/** Whether a file exists. */
	exists(file: string): Promise<boolean>;
	addProject(folder: string): Promise<void>;
	nextUrl(again: boolean): Promise<string | undefined>;
}

/** Finds the Claude session in a terminal and opens its chat in the agents page. */
export class Faces {
	private readonly remembered = new Map<string, Remembered>();
	private readonly dependencies: FacesDependencies;

	/**
	 * @param dependencies The injected connection, session readers and engine functions.
	 */
	constructor(dependencies: FacesDependencies) {
		this.dependencies = dependencies;
	}

	/**
	 * Finds the session of the terminal's foreground process. A found session is remembered for the pane; when none
	 * is found the last one stays, so a chat of a session that just quit can still be opened. The folder is never
	 * returned to the webview.
	 * @param paneId The pane that asked.
	 * @param address The terminal address chosen by the extension.
	 */
	async find(paneId: string, address: string): Promise<{ readonly session: string | null; readonly busy: boolean; readonly saved: boolean; readonly atPrompt: boolean }> {
		const info = await this.dependencies.connection.call<{ readonly pid?: unknown; readonly foreground?: { readonly pid?: unknown; readonly name?: unknown } | null }>('terminal.get', { terminal: address });
		const pid = info.foreground?.pid;
		const program = String(info.foreground?.name ?? '');
		if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 0) {
			return { session: null, busy: false, saved: false, atPrompt: false };
		}
		const atPrompt = pid === info.pid;
		// Listing child processes takes most of a second on Windows. Nothing to find under Claude itself, or under the
		// terminal's own PowerShell at its prompt.
		const nothingBelow = claudeProgram.test(program) || (atPrompt && powerShell.test(program));
		const readers: SessionReaders = nothingBelow ? { readFile: this.dependencies.readFile, children: async () => [] } : this.dependencies;
		const found = await findClaudeSession(this.dependencies.folder, pid, readers);
		if (found === undefined) {
			return { session: null, busy: false, saved: false, atPrompt };
		}
		this.remembered.set(paneId, { sessionId: found.sessionId, cwd: found.cwd });
		return { session: found.sessionId, busy: found.status === 'busy', saved: await this.isSaved(found), atPrompt };
	}

	/** Whether Claude Code wrote the conversation down. It does so with the first message, and only a saved one can be opened or resumed. */
	private async isSaved(session: ClaudeSession): Promise<boolean> {
		const projectFolder = session.cwd.replace(/[^a-zA-Z0-9]/gu, '-');
		const file = path.join(this.dependencies.folder, 'projects', projectFolder, `${session.sessionId}.jsonl`);
		return this.dependencies.exists(file);
	}

	/**
	 * Opens the chat of a session this pane remembered. The folder comes from the session file, never from the webview.
	 * @param paneId The pane that asked.
	 * @param session The session id the pane was told about.
	 * @param again Whether the page asked for a new sign-in.
	 */
	async open(paneId: string, session: string, again: boolean): Promise<{ readonly url: string; readonly name: string }> {
		const remembered = this.remembered.get(paneId);
		if (remembered === undefined || remembered.sessionId !== session) {
			throw new Error('The terminal has no Claude session.');
		}
		const url = await this.dependencies.nextUrl(again);
		if (url === undefined) {
			throw new Error('The chat did not start.');
		}
		// Not awaited: adding the folder takes a second, and the page waits for the project while it loads.
		void this.dependencies.addProject(remembered.cwd).catch(() => undefined);
		return { url, name: JSON.stringify({ opx: 'chat', folder: remembered.cwd, session }) };
	}

	/**
	 * Opens the tools view for the folder of the terminal. The folder comes from `hc`, never from the webview.
	 * @param address The terminal address chosen by the extension.
	 */
	async tools(address: string): Promise<{ readonly url: string; readonly name: string; readonly folder: string }> {
		const info = await this.dependencies.connection.call<{ readonly cwd?: unknown; readonly foreground?: { readonly cwd?: unknown } | null }>('terminal.get', { terminal: address });
		// The terminal's `cwd` is where it started; the foreground program's is where it is now.
		const cwd = info.foreground?.cwd ?? info.cwd;
		if (typeof cwd !== 'string' || cwd === '') {
			throw new Error('The pane has no folder.');
		}
		const url = await this.dependencies.nextUrl(false);
		if (url === undefined) {
			throw new Error('The tools did not start.');
		}
		void this.dependencies.addProject(cwd).catch(() => undefined);
		return { url, name: JSON.stringify({ opx: 'tools', folder: cwd }), folder: cwd };
	}
}
