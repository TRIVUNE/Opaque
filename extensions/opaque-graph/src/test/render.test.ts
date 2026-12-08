/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Graph } from '../graph.ts';
import { layoutGraph } from '../layout.ts';
import { renderGraph } from '../render.ts';

const twoBoxes: Graph = {
	name: 'f',
	boxes: [
		{ id: 0, label: 'in', start: 0, end: 0, inlets: [], outlets: ['x'] },
		{ id: 1, label: 'g', start: 0, end: 5, inlets: ['x'], outlets: [] },
	],
	cords: [{ from: 0, to: 1, name: 'x' }],
};

test('marks ports and cords with the data the page reads', () => {
	const svg = renderGraph(twoBoxes, layoutGraph(twoBoxes));
	const found = [
		'data-box="0" data-name="x" data-side="out"',
		'data-box="1" data-name="x" data-side="in"',
		'data-from="0" data-to="1" data-name="x"',
	].map(attribute => svg.includes(attribute));
	assert.deepStrictEqual(found, [true, true, true]);
});
