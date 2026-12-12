/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';
import type { Box, Graph } from '../../../common/graph/graph.js';
import { folderBoxIds, upStep } from '../../../common/graph/levels.js';

function box(id: number, label: string, branch?: Graph): Box {
	return { id, label, start: 0, end: 0, inlets: [], outlets: [], branches: branch && [{ name: '', graph: branch }] };
}

suite('Opaque - Graph levels', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('folderBoxIds walks a folder path through the folder boxes', () => {
		const leaf: Graph = { name: 'b', boxes: [box(1, 'x.ts')], cords: [] };
		const middle: Graph = { name: 'a', boxes: [box(1, 'b', leaf), box(2, 'b.ts')], cords: [] };
		const top: Graph = { name: 'root', boxes: [box(1, 'z.ts'), box(2, 'a', middle)], cords: [] };
		assert.deepStrictEqual({
			twoDeep: folderBoxIds(top, 'a/b'),
			empty: folderBoxIds(top, ''),
			missingTail: folderBoxIds(top, 'a/nope'),
			fileIsNoFolder: folderBoxIds(top, 'z.ts'),
		}, { twoDeep: [2, 1], empty: [], missingTail: [2], fileIsNoFolder: [] });
	});

	test('upStep closes an opened box first, then climbs a level', () => {
		assert.deepStrictEqual({
			functionOpened: upStep('function', 1),
			functionTop: upStep('function', 0),
			fileTop: upStep('file', 0),
			fileOpened: upStep('file', 2),
			repositoryTop: upStep('repository', 0),
			repositoryOpened: upStep('repository', 1),
		}, { functionOpened: 'pop', functionTop: 'file', fileTop: 'repository', fileOpened: 'pop', repositoryTop: undefined, repositoryOpened: 'pop' });
	});
});
