/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';
import type { Box, Graph } from '../../../common/graph/graph.js';
import { branchTitle, folderSteps, openedSteps, parseOpenSteps, stepKeyName, upStep } from '../../../common/graph/levels.js';

function box(id: number, label: string, branch?: Graph): Box {
	return { id, label, start: 0, end: 0, inlets: [], outlets: [], branches: branch && [{ name: '', graph: branch }] };
}

suite('Opaque - Graph levels', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('folderSteps walks a folder path through the folder boxes', () => {
		const leaf: Graph = { name: 'b', boxes: [box(1, 'x.ts')], cords: [] };
		const middle: Graph = { name: 'a', boxes: [box(1, 'b', leaf), box(2, 'b.ts')], cords: [] };
		const top: Graph = { name: 'root', boxes: [box(1, 'z.ts'), box(2, 'a', middle)], cords: [] };
		assert.deepStrictEqual({
			twoDeep: folderSteps(top, 'a/b'),
			empty: folderSteps(top, ''),
			missingTail: folderSteps(top, 'a/nope'),
			fileIsNoFolder: folderSteps(top, 'z.ts'),
		}, { twoDeep: [{ id: 2, branch: 0 }, { id: 1, branch: 0 }], empty: [], missingTail: [{ id: 2, branch: 0 }], fileIsNoFolder: [] });
	});

	const graphOf = (name: string, ...boxes: Box[]): Graph => ({ name, boxes, cords: [] });
	const loop = box(5, 'for x', graphOf('body'));
	const condition: Box = { ...box(1, 'if x'), branches: [{ name: 'then', graph: graphOf('then', box(2, 'a()')) }, { name: 'else', graph: graphOf('else', loop) }] };
	const walked = (path: { id: number; branch: number }[]) => openedSteps(graphOf('f', condition), path).map(step => [step.box.id, step.branch, step.graph.name]);

	test('openedSteps walks into a later branch and on into a box that lies in it', () => {
		assert.deepStrictEqual(walked([{ id: 1, branch: 1 }, { id: 5, branch: 0 }]), [[1, 1, 'else'], [5, 0, 'body']]);
	});

	test('openedSteps shows the first branch when the branch of a step no longer exists', () => {
		assert.deepStrictEqual(walked([{ id: 1, branch: 2 }]), [[1, 0, 'then']]);
	});

	test('openedSteps stops at the first id that is no box with branches', () => {
		assert.deepStrictEqual(walked([{ id: 1, branch: 0 }, { id: 2, branch: 0 }, { id: 5, branch: 0 }]), [[1, 0, 'then']]);
	});

	test('branchTitle says then and else where the grammar says consequence and alternative', () => {
		assert.deepStrictEqual(['consequence', 'alternative', 'except_clause', 'body'].map(branchTitle), ['then', 'else', 'except', 'body']);
	});

	test('parseOpenSteps reads the branch after a colon, and the first branch without one', () => {
		assert.deepStrictEqual(parseOpenSteps('1:2 5'), [{ id: 1, branch: 2 }, { id: 5, branch: 0 }]);
	});

	test('stepKeyName is the label for the first branch and differs for each later one', () => {
		const names = [0, 1, 2].map(branch => stepKeyName(condition, branch));
		assert.deepStrictEqual([names[0], new Set(names).size], ['if x', 3]);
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
