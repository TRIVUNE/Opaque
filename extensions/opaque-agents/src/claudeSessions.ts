/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import * as path from 'node:path';

/** A Claude Code session discovered from a process session file. */
export interface ClaudeSession {
	readonly sessionId: string;
	readonly cwd: string;
	readonly status: string;
}

/** Readers used to inspect session files and process descendants. */
export interface SessionReaders {
	readFile(path: string): Promise<string | undefined>;
	children(pid: number): Promise<readonly number[]>;
}

const sessionIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const maxLevels = 3;
const maxProcesses = 50;

/**
 * Returns the Claude config folder. Uses `CLAUDE_CONFIG_DIR` when it is a
 * non-empty string, otherwise `<home>/.claude`.
 */
export function claudeFolder(env: Readonly<Record<string, string | undefined>>, home: string): string {
	const configured = env['CLAUDE_CONFIG_DIR'];
	if (typeof configured === 'string' && configured.length > 0) {
		return configured;
	}
	return path.join(home, '.claude');
}

/**
 * Parses a session JSON file for a process. Returns the session only when the
 * pid matches, the session id is a UUID, and the cwd is a non-empty string.
 * Returns `undefined` for broken or mismatched data and never throws.
 */
export function parseSessionFile(text: string, pid: number): ClaudeSession | undefined {
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return undefined;
	}
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		return undefined;
	}
	const record = value as Record<string, unknown>;
	if (record['pid'] !== pid) {
		return undefined;
	}
	const sessionId = record['sessionId'];
	if (typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)) {
		return undefined;
	}
	const cwd = record['cwd'];
	if (typeof cwd !== 'string' || cwd.length === 0) {
		return undefined;
	}
	const rawStatus = record['status'];
	if (rawStatus !== undefined && typeof rawStatus !== 'string') {
		return undefined;
	}
	const status = typeof rawStatus === 'string' ? rawStatus : '';
	return { sessionId, cwd, status };
}

function isPositiveInteger(value: number): boolean {
	return Number.isInteger(value) && value > 0;
}

async function readSession(folder: string, pid: number, readers: SessionReaders): Promise<ClaudeSession | undefined> {
	try {
		const filePath = path.join(folder, 'sessions', `${pid}.json`);
		const text = await readers.readFile(filePath);
		if (typeof text !== 'string') {
			return undefined;
		}
		return parseSessionFile(text, pid);
	} catch {
		return undefined;
	}
}

async function readChildren(pid: number, readers: SessionReaders): Promise<readonly number[]> {
	try {
		return await readers.children(pid);
	} catch {
		return [];
	}
}

/**
 * Finds the Claude session for a process. Checks the process's own session file
 * first, then walks descendants breadth first (max 3 levels, max 50 processes).
 * Returns a descendant session only when exactly one descendant has a valid
 * file. Returns `undefined` for invalid pids, missing/ambiguous sessions, or
 * reader errors.
 */
export async function findClaudeSession(folder: string, pid: number, readers: SessionReaders): Promise<ClaudeSession | undefined> {
	if (!isPositiveInteger(pid)) {
		return undefined;
	}
	try {
		const own = await readSession(folder, pid, readers);
		if (own !== undefined) {
			return own;
		}

		const seen = new Set<number>();
		seen.add(pid);
		let frontier: number[] = [pid];
		let found: ClaudeSession | undefined;
		let scanned = 0;

		let limitReached = false;
		for (let level = 0; level < maxLevels && !limitReached; level++) {
			const next: number[] = [];
			for (const current of frontier) {
				const children = await readChildren(current, readers);
				for (const child of children) {
					if (seen.has(child)) {
						continue;
					}
					seen.add(child);
					scanned++;
					if (scanned > maxProcesses) {
						limitReached = true;
						break;
					}
					const session = await readSession(folder, child, readers);
					if (session !== undefined) {
						if (found !== undefined) {
							return undefined;
						}
						found = session;
					}
					next.push(child);
				}
				if (limitReached) {
					break;
				}
			}
			if (next.length === 0) {
				break;
			}
			frontier = next;
		}

		return found;
	} catch {
		return undefined;
	}
}
