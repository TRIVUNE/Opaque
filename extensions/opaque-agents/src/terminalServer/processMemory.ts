/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { execFile } from 'node:child_process';

const queryTimeoutMs = 5000;
const processTableScript = 'Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,WorkingSetSize | Select-Object ProcessId,ParentProcessId,WorkingSetSize | ConvertTo-Json -Compress';

/** One row of the process table. */
export interface ProcessRow {
	readonly pid: number;
	readonly parent: number;
	readonly bytes: number;
}

/**
 * Reads the JSON that PowerShell prints for the process table (a list, or one object when only one process exists).
 * @returns The rows, or undefined when the text is not JSON.
 */
export function parseProcessTable(text: string): ProcessRow[] | undefined {
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return undefined;
	}
	const entries: unknown[] = Array.isArray(value) ? value : [value];
	return entries.flatMap(entry => {
		const row = readRow(entry);
		return row === undefined ? [] : [row];
	});
}

function readRow(entry: unknown): ProcessRow | undefined {
	if (typeof entry !== 'object' || entry === null) {
		return undefined;
	}
	const { ProcessId, ParentProcessId, WorkingSetSize } = entry as Record<string, unknown>;
	if (typeof ProcessId !== 'number' || typeof ParentProcessId !== 'number') {
		return undefined;
	}
	return { pid: ProcessId, parent: ParentProcessId, bytes: typeof WorkingSetSize === 'number' ? WorkingSetSize : 0 };
}

/**
 * Sums the working set of each root process and all its descendants, each process once.
 * @returns For each root: the bytes, or null when the root is not in the table.
 */
export function sumProcessTrees(table: readonly ProcessRow[], roots: readonly number[]): Map<number, number | null> {
	const bytesOf = new Map(table.map(row => [row.pid, row.bytes]));
	const childrenOf = new Map<number, number[]>();
	for (const row of table) {
		childrenOf.set(row.parent, [...childrenOf.get(row.parent) ?? [], row.pid]);
	}
	return new Map(roots.map(root => [root, bytesOf.has(root) ? sumTree(root, bytesOf, childrenOf) : null]));
}

function sumTree(root: number, bytesOf: ReadonlyMap<number, number>, childrenOf: ReadonlyMap<number, readonly number[]>): number {
	const visited = new Set<number>();
	const pending = [root];
	let total = 0;
	for (let pid = pending.pop(); pid !== undefined; pid = pending.pop()) {
		if (visited.has(pid)) {
			continue;
		}
		visited.add(pid);
		total += bytesOf.get(pid) ?? 0;
		pending.push(...childrenOf.get(pid) ?? []);
	}
	return total;
}

/**
 * Measures the memory of process trees with one PowerShell query.
 * @returns For each root: the bytes, or null when it could not be measured.
 */
export async function measureProcessTrees(roots: readonly number[]): Promise<Map<number, number | null>> {
	const table = await readProcessTable();
	return table === undefined ? new Map(roots.map(root => [root, null])) : sumProcessTrees(table, roots);
}

function readProcessTable(): Promise<ProcessRow[] | undefined> {
	return new Promise(resolve => {
		execFile('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', processTableScript], { windowsHide: true, timeout: queryTimeoutMs, maxBuffer: 16 * 1024 * 1024 }, (error, stdout) => {
			resolve(error === null ? parseProcessTable(stdout) : undefined);
		});
	});
}
