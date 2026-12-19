/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { test } from 'node:test';
import { measureProcessTrees, parseProcessTable, sumProcessTrees, type ProcessRow } from '../terminalServer/processMemory.ts';

const row = (pid: number, parent: number, bytes: number): ProcessRow => ({ pid, parent, bytes });

test('the memory of a shell is its own and all its descendants', () => {
	const table = [row(1, 0, 1000), row(10, 1, 200), row(11, 10, 30), row(12, 10, 4), row(20, 1, 5000), row(99, 0, 7)];
	assert.deepStrictEqual(
		sumProcessTrees(table, [10, 11, 20, 99]),
		new Map([[10, 234], [11, 30], [20, 5000], [99, 7]]),
	);
});

test('a pid that is not in the table has no measure', () => {
	assert.deepStrictEqual(sumProcessTrees([row(10, 1, 200)], [10, 777]), new Map([[10, 200], [777, null]]));
});

test('a parent cycle counts every process once and ends', () => {
	const table = [row(10, 12, 100), row(11, 10, 20), row(12, 11, 3)];
	assert.deepStrictEqual(sumProcessTrees(table, [10]), new Map([[10, 123]]));
});

test('parses the JSON of PowerShell: a list, a single object, and bad input', () => {
	const list = '[{"ProcessId":4,"ParentProcessId":0,"WorkingSetSize":8192},{"ProcessId":5,"ParentProcessId":4,"WorkingSetSize":null}]';
	const single = '{"ProcessId":4,"ParentProcessId":0,"WorkingSetSize":8192}';
	assert.deepStrictEqual(
		[parseProcessTable(list), parseProcessTable(single), parseProcessTable('nope'), parseProcessTable('[1,"x",{"ProcessId":"a"}]')],
		[[row(4, 0, 8192), row(5, 4, 0)], [row(4, 0, 8192)], undefined, []],
	);
});

test('measures a running process, and says null for a pid that does not exist', { timeout: 20_000 }, async () => {
	const child = spawn('C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', ['-NoLogo', '-NoProfile', '-Command', 'Start-Sleep 30'], { windowsHide: true });
	try {
		const measured = await measureProcessTrees([child.pid ?? 0, 2_000_000_000]);
		assert.deepStrictEqual(
			{ running: (measured.get(child.pid ?? 0) ?? 0) > 1_000_000, missing: measured.get(2_000_000_000) },
			{ running: true, missing: null },
		);
	} finally {
		child.kill();
	}
});
