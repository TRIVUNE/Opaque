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

	test('places boxes in columns by data flow and in rows by code order', () => {
		const layout = layoutGraph(diamond);
		const places = diamond.boxes.map(box => {
			const place = layout.places.get(box.id);
			assert.ok(place);
			return [box.id, place.x, place.y];
		});
		assert.deepStrictEqual(places, [
			[0, 20, 20],
			[1, 160, 20],
			[2, 160, 78],
			[3, 300, 20],
		]);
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
