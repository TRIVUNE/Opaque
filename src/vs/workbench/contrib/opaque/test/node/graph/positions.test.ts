/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import type { Graph } from '../../../common/graph/graph.js';
import { layoutGraph } from '../../../common/graph/layout.js';
import { boxKey, placeBoxes } from '../../../common/graph/positions.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

suite('Opaque - Graph positions', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('keys of two boxes with the same label differ', () => {
		const graph: Graph = {
			name: 'same',
			boxes: [
				{ id: 0, label: 'in', start: 0, end: 0, inlets: [], outlets: ['a'] },
				{ id: 1, label: 'log', start: 0, end: 0, inlets: ['a'], outlets: [] },
				{ id: 2, label: 'log', start: 0, end: 0, inlets: ['a'], outlets: [] },
			],
			cords: [],
		};
		assert.deepStrictEqual(graph.boxes.map(box => boxKey(box, graph.boxes)), ['#params', 'log#0', 'log#1']);
	});

	test('keys of a cut label and the label it is cut from differ', () => {
		const graph: Graph = {
			name: 'cut',
			boxes: [
				{ id: 1, label: 'x'.repeat(40), start: 0, end: 0, inlets: [], outlets: [] },
				{ id: 2, label: `${'x'.repeat(40)}…`, start: 0, end: 0, inlets: [], outlets: [] },
			],
			cords: [],
		};
		assert.deepStrictEqual(graph.boxes.map(box => boxKey(box, graph.boxes)), [`${'x'.repeat(40)}#0`, `${'x'.repeat(40)}#1`]);
	});

	test('placeBoxes moves only the kept box and grows the drawing', () => {
		const graph: Graph = {
			name: 'move',
			boxes: [
				{ id: 0, label: 'in', start: 0, end: 0, inlets: [], outlets: ['a'] },
				{ id: 1, label: 'log', start: 0, end: 0, inlets: ['a'], outlets: [] },
			],
			cords: [{ from: 0, to: 1, name: 'a' }],
		};
		const layout = layoutGraph(graph);
		const placed = placeBoxes(layout, graph, { 'log#0': { x: 300, y: 400 } });
		const original = layout.places.get(1);
		const moved = placed.places.get(1);
		const kept = layout.places.get(0);
		assert.deepStrictEqual({
			kept: { x: kept?.x, y: kept?.y },
			original: { x: original?.x, y: original?.y },
			moved: { x: moved?.x, y: moved?.y, width: moved?.width, height: moved?.height },
			grew: { width: placed.width > layout.width, height: placed.height > layout.height },
		}, {
			kept: { x: 22.5, y: 20 },
			original: { x: 20, y: 102 },
			moved: { x: 300, y: 400, width: original?.width, height: original?.height },
			grew: { width: true, height: true },
		});
	});
});
