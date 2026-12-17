/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// Finds herdr-core's `hc` program and starts or stops its server. `hc` keeps running after Opaque quits, so only
// the "Stop Agents Server" command stops it, and only through `hc server stop`.

import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import * as path from 'node:path';

/** Runs `hc` with arguments and reports its exit code. A program that cannot start reports a code of -1. */
export type HcRun = (hcPath: string, args: readonly string[]) => Promise<{ readonly code: number }>;

/** The file names of the program: the installer writes `hc.exe` as a hard link beside `herdr-core.exe`. */
const programNames = ['hc.exe', 'herdr-core.exe'];

/**
 * Finds the `hc` program: the setting first, then herdr-core's install folder, then the folders of PATH.
 * @param env The environment to read LOCALAPPDATA and PATH from.
 * @param exists Whether a file exists.
 * @param setting The value of the setting `opaqueAgents.hcPath`, if the user set one.
 */
export function findHc(env: NodeJS.ProcessEnv, exists: (path: string) => boolean, setting?: string): string | undefined {
	if (setting !== undefined && setting !== '' && exists(setting)) {
		return setting;
	}
	const folders = [
		...(env.LOCALAPPDATA === undefined ? [] : [path.join(env.LOCALAPPDATA, 'Programs', 'herdr-core')]),
		...(env.PATH ?? '').split(path.delimiter).filter(folder => folder !== ''),
	];
	for (const folder of folders) {
		for (const name of programNames) {
			const candidate = path.join(folder, name);
			if (exists(candidate)) {
				return candidate;
			}
		}
	}
	return undefined;
}

/**
 * Runs `hc` for real. Its output is not needed: the exit code tells whether the server answers. It runs in the home
 * folder, because a server it starts keeps its folder locked: in the program's own folder that would block updates.
 */
export const runHc: HcRun = (hcPath, args) => new Promise(resolve => {
	execFile(hcPath, [...args], { cwd: homedir(), windowsHide: true, timeout: 30_000 }, error => {
		resolve({ code: error === null ? 0 : typeof error.code === 'number' ? error.code : -1 });
	});
});

/**
 * Starts the server when `hc server status` says none runs.
 * @param hcPath The `hc` program.
 * @param run How to run it.
 */
export async function ensureHcRunning(hcPath: string, run: HcRun = runHc): Promise<void> {
	if ((await run(hcPath, ['server', 'status'])).code === 0) {
		return;
	}
	if ((await run(hcPath, ['server', 'start'])).code !== 0 || (await run(hcPath, ['server', 'status'])).code !== 0) {
		throw new Error(`hc server start did not bring the server up (${hcPath})`);
	}
}

/**
 * Stops the server. It parks the terminals that are kept; the next start resumes them.
 * @param hcPath The `hc` program.
 * @param run How to run it.
 */
export async function stopHc(hcPath: string, run: HcRun = runHc): Promise<void> {
	const { code } = await run(hcPath, ['server', 'stop']);
	if (code !== 0) {
		throw new Error(`hc server stop failed with code ${code}`);
	}
}
