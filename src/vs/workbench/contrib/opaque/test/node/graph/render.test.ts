/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import type { Graph } from '../../../common/graph/graph.js';
import { layoutGraph } from '../../../common/graph/layout.js';
import { renderGraph } from '../../../common/graph/render.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

const twoBoxes: Graph = {
	name: 'f',
	boxes: [
		{ id: 0, label: 'in', start: 0, end: 0, inlets: [], outlets: ['x'] },
		{ id: 1, label: 'g', start: 0, end: 5, inlets: ['x'], outlets: [] },
	],
	cords: [{ from: 0, to: 1, name: 'x' }],
};

suite('Opaque - Graph render', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('marks ports and cords with the data the page reads', () => {
		const svg = renderGraph(twoBoxes, layoutGraph(twoBoxes));
		const found = [
			'data-box="0" data-name="x" data-side="out"',
			'data-box="1" data-name="x" data-side="in"',
			'data-from="0" data-to="1" data-name="x"',
		].map(attribute => svg.includes(attribute));
		assert.deepStrictEqual(found, [true, true, true]);
	});
});
