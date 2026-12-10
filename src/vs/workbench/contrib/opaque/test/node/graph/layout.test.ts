/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import type { Graph } from '../../../common/graph/graph.js';
import { layoutGraph } from '../../../common/graph/layout.js';
import { renderGraph } from '../../../common/graph/render.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

const diamond: Graph = {
	name: 'diamond',
	boxes: [
		{ id: 0, label: 'in', start: 0, end: 0, inlets: [], outlets: ['a'] },
		{ id: 1, label: 'f', start: 0, end: 0, inlets: ['a'], outlets: ['b'] },
		{ id: 2, label: 'g', start: 0, end: 0, inlets: ['a'], outlets: ['c'] },
		{ id: 3, label: 'h', start: 0, end: 0, inlets: ['b', 'c'], outlets: [] },
	],
	cords: [
		{ from: 0, to: 1, name: 'a' },
		{ from: 0, to: 2, name: 'a' },
		{ from: 1, to: 3, name: 'b' },
		{ from: 2, to: 3, name: 'c' },
	],
};

suite('Opaque - Graph layout', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('places boxes in rows by data flow and left to right by code order', () => {
		const layout = layoutGraph(diamond);
		const places = diamond.boxes.map(box => {
			const place = layout.places.get(box.id);
			assert.ok(place);
			return [box.id, place.x, place.y];
		});
		assert.deepStrictEqual(places, [
			[0, 70, 20],
			[1, 20, 130],
			[2, 120, 130],
			[3, 70, 240],
		]);
	});

	test('orders a row so that the cords do not cross', () => {
		const crossing: Graph = {
			name: 'crossing',
			boxes: [
				{ id: 0, label: 'in', start: 0, end: 0, inlets: [], outlets: ['a'] },
				{ id: 1, label: 'f', start: 0, end: 0, inlets: ['a'], outlets: ['b'] },
				{ id: 2, label: 'g', start: 0, end: 0, inlets: ['a'], outlets: ['c'] },
				{ id: 3, label: 'h', start: 0, end: 0, inlets: ['c'], outlets: [] },
				{ id: 4, label: 'i', start: 0, end: 0, inlets: ['b'], outlets: [] },
			],
			cords: [
				{ from: 0, to: 1, name: 'a' },
				{ from: 0, to: 2, name: 'a' },
				{ from: 1, to: 4, name: 'b' },
				{ from: 2, to: 3, name: 'c' },
			],
		};
		const layout = layoutGraph(crossing);
		const lowest = Math.max(...[...layout.places.values()].map(place => place.y));
		const lastRow = [...layout.places.entries()]
			.filter(([, place]) => place.y === lowest)
			.sort(([, a], [, b]) => a.x - b.x)
			.map(([id]) => id);
		assert.deepStrictEqual(lastRow, [4, 3]);
	});

	test('draws every cord of the diamond downwards', () => {
		const layout = layoutGraph(diamond);
		for (const cord of diamond.cords) {
			const from = layout.places.get(cord.from);
			const to = layout.places.get(cord.to);
			assert.ok(from && to);
			assert.ok(from.y + from.height < to.y, 'cord goes down');
		}
	});

	test('places ten boxes without overlaps and inside the drawing', () => {
		const boxes: Graph['boxes'] = [
			{ id: 0, label: 'start', start: 0, end: 0, inlets: [], outlets: ['a'] },
		];
		const cords: Graph['cords'] = [];
		for (let id = 1; id < 10; id++) {
			const inlets = id === 1 ? ['a'] : ['a', `c${id - 1}`];
			boxes.push({ id, label: 'x'.repeat(id) + ` step ${id}`, start: 0, end: 0, inlets, outlets: [`c${id}`] });
			cords.push({ from: 0, to: id, name: 'a' });
			if (id > 1) {
				cords.push({ from: id - 1, to: id, name: `c${id - 1}` });
			}
		}

		const layout = layoutGraph({ name: 'chain', boxes, cords });
		const places = [...layout.places.values()];
		assert.strictEqual(places.length, 10);
		for (const place of places) {
			assert.ok(place.x >= 0 && place.y >= 0);
			assert.ok(place.x + place.width <= layout.width);
			assert.ok(place.y + place.height <= layout.height);
		}
		for (const a of places) {
			for (const b of places) {
				if (a === b) {
					continue;
				}
				const overlaps = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
				assert.ok(!overlaps, 'two boxes overlap');
			}
		}
	});

	test('draws the branches of a control box inside it, side by side', () => {
		const branch = (name: string): Graph => ({
			name,
			boxes: [
				{ id: 0, label: 'in', start: 0, end: 0, inlets: [], outlets: ['x'] },
				{ id: 1, label: 'g', start: 0, end: 0, inlets: ['x'], outlets: [] },
			],
			cords: [{ from: 0, to: 1, name: 'x' }],
		});
		const group: Graph = {
			name: 'f',
			boxes: [
				{ id: 0, label: 'in', start: 0, end: 0, inlets: [], outlets: ['x'] },
				{ id: 1, label: 'if x', start: 0, end: 0, inlets: ['x'], outlets: [], kind: 'control', branches: [{ name: 'then', graph: branch('then') }, { name: 'else', graph: branch('else') }] },
			],
			cords: [{ from: 0, to: 1, name: 'x' }],
		};

		const layout = layoutGraph(group);
		const place = layout.places.get(1);
		assert.ok(place?.branches);
		assert.deepStrictEqual({
			group: [place.x, place.y, place.width, place.height],
			branches: place.branches.map(inner => ({
				name: inner.name,
				dx: inner.dx,
				dy: inner.dy,
				width: inner.width,
				height: inner.height,
				boxes: [...inner.layout.places.entries()].map(([id, innerPlace]) => [id, innerPlace.x, innerPlace.y, innerPlace.width, innerPlace.height]),
			})),
			drawing: [layout.width, layout.height],
		}, {
			group: [20, 130, 276, 166],
			branches: [
				{ name: 'then', dx: 12, dy: 50, width: 120, height: 90, boxes: [[1, 20, 20, 80, 50]] },
				{ name: 'else', dx: 144, dy: 50, width: 120, height: 90, boxes: [[1, 20, 20, 80, 50]] },
			],
			drawing: [316, 316],
		});
	});

	test('draws a control box three levels deep as a plain box', () => {
		const wrap = (inside: Graph): Graph => ({
			name: 'w',
			boxes: [
				{ id: 0, label: 'in', start: 0, end: 0, inlets: [], outlets: [] },
				{ id: 1, label: 'if', start: 0, end: 0, inlets: [], outlets: [], kind: 'control', branches: [{ name: 'then', graph: inside }] },
			],
			cords: [],
		});
		const leaf: Graph = { name: 'leaf', boxes: [{ id: 0, label: 'in', start: 0, end: 0, inlets: [], outlets: [] }], cords: [] };

		const first = layoutGraph(wrap(wrap(wrap(leaf)))).places.get(1);
		const second = first?.branches?.[0].layout.places.get(1);
		const third = second?.branches?.[0].layout.places.get(1);
		assert.deepStrictEqual([first?.branches?.length, second?.branches?.length, third?.branches, third?.height], [1, 1, undefined, 50]);
	});

	test('renders one group per box and one path per cord', () => {
		const svg = renderGraph(diamond, layoutGraph(diamond));
		assert.strictEqual(svg.match(/class="box"/g)?.length, 4);
		assert.strictEqual(svg.match(/class="cord"/g)?.length, 4);
	});

	test('escapes text taken from the source', () => {
		const untrusted: Graph = {
			name: 'escape',
			boxes: [{ id: 0, label: 'a<b && "c"', start: 0, end: 0, inlets: [], outlets: [] }],
			cords: [],
		};
		const svg = renderGraph(untrusted, layoutGraph(untrusted));
		assert.ok(svg.includes('a&lt;b &amp;&amp; &quot;c&quot;'));
		assert.ok(!svg.includes('<b'));
	});
});
