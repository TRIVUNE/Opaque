/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The terminals of the Agents window. Each one is a tile of the window's main area, beside the page, so VS Code's own
// splitting, zooming and restoring work on them. An agent is a program that runs in such a terminal.

import { constants } from 'node:fs';
import { access } from 'node:fs/promises';
import * as path from 'node:path';

/** A program that can run in a tile. */
export interface AgentProgram {
	readonly name: string;
	/** What is typed at the prompt to start it. */
	readonly command: string;
}

/** The agents Opaque knows. Each one signs in by itself, with the user's own plan. */
const agentPrograms: readonly AgentProgram[] = [
	{ name: 'Claude Code', command: 'claude' },
	{ name: 'Codex', command: 'codex' },
	{ name: 'GitHub Copilot', command: 'copilot' },
	{ name: 'Grok Build', command: 'cursor-agent' },
	{ name: 'Gemini', command: 'gemini' },
	{ name: 'OpenCode', command: 'opencode' },
	{ name: 'Kiro', command: 'kiro-cli' },
	{ name: 'Pi', command: 'pi' },
	{ name: 'Muse Code', command: 'muse' },
	{ name: 'fx', command: 'fx' },
];

/**
 * The agents that are installed on this machine.
 * @param environment Where to look: its `PATH`, and on Windows its `PATHEXT`.
 */
export async function findAgentPrograms(environment: NodeJS.ProcessEnv, isWindows: boolean): Promise<readonly AgentProgram[]> {
	// Windows spells the name `Path`.
	const searchPath = Object.entries(environment).find(([name]) => name.toUpperCase() === 'PATH')?.[1] ?? '';
	const folders = searchPath.split(isWindows ? ';' : ':').filter(folder => path.isAbsolute(folder));
	const endings = isWindows ? (environment['PATHEXT'] ?? '.EXE;.CMD;.BAT').split(';') : [''];
	const isInstalled = async (command: string): Promise<boolean> => {
		const files = folders.flatMap(folder => endings.map(ending => path.join(folder, command + ending)));
		const found = await Promise.all(files.map(file => access(file, constants.X_OK).then(() => true, () => false)));
		return found.includes(true);
	};
	const installed = await Promise.all(agentPrograms.map(program => isInstalled(program.command)));
	return agentPrograms.filter((_program, index) => installed[index]);
}
