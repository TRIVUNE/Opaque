/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import * as assert from 'node:assert';
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { findAgentPrograms } from '../tiles.ts';

test('offers only the agents that are installed', async () => {
	const isWindows = process.platform === 'win32';
	const folder = await mkdtemp(path.join(tmpdir(), 'opx-tiles-'));
	try {
		for (const name of ['claude', 'other']) {
			const file = path.join(folder, isWindows ? `${name}.CMD` : name);
			await writeFile(file, '');
			await chmod(file, 0o755);
		}
		const found = await findAgentPrograms({ Path: [folder, 'relative'].join(path.delimiter), PATHEXT: '.EXE;.CMD' }, isWindows);
		assert.deepStrictEqual(found.map(program => program.command), ['claude']);
	} finally {
		await rm(folder, { recursive: true });
	}
});
