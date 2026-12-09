/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';
import { svgElement } from '../../../browser/graph/svgElement.js';
import type { Graph } from '../../../common/graph/graph.js';
import { layoutGraph } from '../../../common/graph/layout.js';
import { renderTree } from '../../../common/graph/render.js';

const twoBoxes: Graph = {
	name: 'f',
	boxes: [
		{ id: 0, label: 'in', start: 0, end: 0, inlets: [], outlets: ['x'] },
		{ id: 1, label: 'a<b', start: 0, end: 5, inlets: ['x'], outlets: [] },
	],
	cords: [{ from: 0, to: 1, name: 'x' }],
};

suite('Opaque - Graph SVG element', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('builds one SVG element per tree node, text as text', () => {
		const svg = svgElement(renderTree(twoBoxes, layoutGraph(twoBoxes)));
		const inlet = svg.querySelector('circle[data-side="in"]');
		assert.deepStrictEqual({
			namespace: svg.namespaceURI,
			elements: svg.querySelectorAll('*').length,
			inletName: inlet?.getAttribute('data-name'),
			label: svg.querySelector('g.box[data-id="1"] text.label')?.textContent,
		}, {
			namespace: 'http://www.w3.org/2000/svg',
			// 2 cord paths; box 0: g, rect, label, order, outlet, port text; box 1: g, rect, label, order, inlet, port text,
			// and the empty outlet of its unnamed value.
			elements: 15,
			inletName: 'x',
			label: 'a<b',
		});
	});
});
