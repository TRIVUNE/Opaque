/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import * as fs from 'fs';
import * as path from '../../../../../../base/common/path.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';
import { runLiftoffOnly } from './graphLoader.js';

const editCoveragePath = path.join(process.cwd(), 'opaque/docs/research/EDIT_COVERAGE.md');

suite('Opaque - Graph edit coverage', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('the edit coverage table matches opaque/docs/research/EDIT_COVERAGE.md', function () {
		this.timeout(120_000);
		// Its own process with --liftoff-only, as in coverage.test.ts: many grammars in one process run V8 out of memory.
		const fresh = runLiftoffOnly('editCoverage.js');
		const committed = fs.readFileSync(editCoveragePath, 'utf8').replace(/\r\n/g, '\n');
		assert.strictEqual(fresh, committed, 'Regenerate it: node --liftoff-only out/vs/workbench/contrib/opaque/test/node/graph/editCoverage.js --write');
	});
});
