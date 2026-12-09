/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';

const editCoveragePath = path.join(import.meta.dirname, '../../../../opaque/docs/research/EDIT_COVERAGE.md');

test('the edit coverage table matches opaque/docs/research/EDIT_COVERAGE.md', () => {
	// Its own process with --liftoff-only, as in coverage.test.ts: many grammars in one process run V8 out of memory.
	const fresh = execFileSync(process.execPath, ['--liftoff-only', path.join(import.meta.dirname, 'editCoverage.ts')], { encoding: 'utf8' });
	const committed = fs.readFileSync(editCoveragePath, 'utf8').replace(/\r\n/g, '\n');
	assert.strictEqual(fresh, committed, 'Regenerate it: node --liftoff-only extensions/opaque-graph/src/test/editCoverage.ts --write');
});
