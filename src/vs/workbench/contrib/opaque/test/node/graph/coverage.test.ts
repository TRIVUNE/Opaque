/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import * as fs from 'fs';
import * as path from '../../../../../../base/common/path.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';
import { runLiftoffOnly } from './graphLoader.js';

const coveragePath = path.join(process.cwd(), 'opaque/docs/research/COVERAGE.md');

suite('Opaque - Graph coverage', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('the coverage table matches opaque/docs/research/COVERAGE.md', function () {
		this.timeout(120_000);
		// Its own process with --liftoff-only, as in grammars.test.ts: many grammars in one process run V8 out of memory.
		const fresh = runLiftoffOnly('coverage.js');
		const committed = fs.readFileSync(coveragePath, 'utf8').replace(/\r\n/g, '\n');
		assert.strictEqual(fresh, committed, 'Regenerate it: node --liftoff-only out/vs/workbench/contrib/opaque/test/node/graph/coverage.js --write');
	});
});
