/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import * as path from 'node:path';

/** Git facts for a folder. */
export interface GitFacts {
	readonly branch?: string;
	readonly detached: boolean;
	readonly ahead: number;
	readonly behind: number;
	readonly files: number;
	readonly added: number;
	readonly removed: number;
}

/** A pull request for the current branch. */
export interface PullRequestFacts {
	readonly number: number;
	readonly title: string;
	readonly state: 'OPEN' | 'MERGED' | 'CLOSED';
	readonly draft: boolean;
	readonly url: string;
}

/** Runs a program and returns its output, or undefined when it is missing, fails or is too slow. */
export type Run = (program: string, args: readonly string[], cwd: string) => Promise<string | undefined>;

/** Parses `git status --porcelain=v2 --branch`. */
export function parseStatus(text: string): { branch?: string; detached: boolean; ahead: number; behind: number; files: number } {
	let branch: string | undefined;
	let detached = false;
	let ahead = 0;
	let behind = 0;
	let files = 0;
	for (const line of text.split(/\r?\n/u)) {
		if (line.startsWith('# branch.head ')) {
			branch = line.slice('# branch.head '.length);
			detached = branch === '(detached)';
		} else if (line.startsWith('# branch.ab ')) {
			const match = /^# branch\.ab \+(\d+) -(\d+)$/u.exec(line);
			if (match) {
				ahead = Number(match[1]);
				behind = Number(match[2]);
			}
		} else if (line.startsWith('1 ') || line.startsWith('2 ') || line.startsWith('u ') || line.startsWith('? ')) {
			files++;
		}
	}
	return { branch, detached, ahead, behind, files };
}

/** Parses `git diff --numstat HEAD`. */
export function parseNumstat(text: string): { added: number; removed: number } {
	let added = 0;
	let removed = 0;
	for (const line of text.split(/\r?\n/u)) {
		if (!line) {
			continue;
		}
		const parts = line.split('\t');
		if (parts.length < 3) {
			continue;
		}
		const addedValue = parts[0] === '-' ? 0 : Number(parts[0]);
		const removedValue = parts[1] === '-' ? 0 : Number(parts[1]);
		added += Number.isFinite(addedValue) ? addedValue : 0;
		removed += Number.isFinite(removedValue) ? removedValue : 0;
	}
	return { added, removed };
}

/** Parses the JSON of `gh pr view --json number,title,state,isDraft,url`. */
export function parsePullRequest(text: string): PullRequestFacts | undefined {
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return undefined;
	}
	if (typeof value !== 'object' || value === null) {
		return undefined;
	}
	const record = value as Record<string, unknown>;
	if (typeof record['number'] !== 'number' || !Number.isInteger(record['number'])) {
		return undefined;
	}
	if (typeof record['title'] !== 'string') {
		return undefined;
	}
	if (record['state'] !== 'OPEN' && record['state'] !== 'MERGED' && record['state'] !== 'CLOSED') {
		return undefined;
	}
	if (typeof record['isDraft'] !== 'boolean') {
		return undefined;
	}
	if (typeof record['url'] !== 'string' || !record['url'].startsWith('https://')) {
		return undefined;
	}
	const title = record['title'].replace(/\s+/gu, ' ').trim().slice(0, 200);
	return { number: record['number'], title, state: record['state'], draft: record['isDraft'], url: record['url'] };
}

/** A repository's own config can name a program for git to start on a plain `status`. */
const safeConfig = ['-c', 'core.fsmonitor=false'];

/**
 * The full path of a program on PATH. Started by name, Windows looks in the working folder first, and the
 * working folder here is any folder a terminal is in. Relative entries of PATH are skipped for the same reason.
 */
export function findProgram(name: string, searchPath: string, platform: NodeJS.Platform, exists: (file: string) => boolean): string | undefined {
	const system = platform === 'win32' ? path.win32 : path.posix;
	const file = platform === 'win32' ? `${name}.exe` : name;
	for (const folder of searchPath.split(system.delimiter)) {
		if (system.isAbsolute(folder) && exists(system.join(folder, file))) {
			return system.join(folder, file);
		}
	}
	return undefined;
}

/** Reads git facts for a folder. */
export async function readGit(folder: string, run: Run): Promise<GitFacts | undefined> {
	const status = await run('git', [...safeConfig, 'status', '--porcelain=v2', '--branch'], folder);
	if (status === undefined) {
		return undefined;
	}
	const parsed = parseStatus(status);
	const diff = await run('git', [...safeConfig, 'diff', '--no-ext-diff', '--no-textconv', '--numstat', 'HEAD'], folder);
	const numstat = diff === undefined ? { added: 0, removed: 0 } : parseNumstat(diff);
	return { ...parsed, ...numstat };
}

/** Reads the pull request for the current branch of a folder. */
export async function readPullRequest(folder: string, run: Run): Promise<PullRequestFacts | undefined> {
	const text = await run('gh', ['pr', 'view', '--json', 'number,title,state,isDraft,url'], folder);
	if (text === undefined) {
		return undefined;
	}
	return parsePullRequest(text);
}

/** Runs a program without a shell. Never throws. */
export const runProgram: Run = (program: string, args: readonly string[], cwd: string): Promise<string | undefined> => {
	const file = findProgram(program, process.env.PATH ?? '', process.platform, existsSync);
	if (file === undefined) {
		return Promise.resolve(undefined);
	}
	return new Promise(resolve => {
		execFile(file, [...args], {
			cwd,
			timeout: 5000,
			maxBuffer: 2 * 1024 * 1024,
			windowsHide: true,
			env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GH_PROMPT_DISABLED: '1' },
		}, (error, stdout) => {
			if (error) {
				resolve(undefined);
				return;
			}
			resolve(String(stdout));
		});
	});
};
