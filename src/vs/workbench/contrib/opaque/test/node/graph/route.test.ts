/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import type { Box, Cord, Graph } from '../../../common/graph/graph.js';
import { layoutGraph, type Layout } from '../../../common/graph/layout.js';
import { placeBoxes } from '../../../common/graph/positions.js';
import { renderGraph } from '../../../common/graph/render.js';
import { routeCords, type Point } from '../../../common/graph/route.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

const fileBox = (id: number, label: string): Box => ({ id, label, file: label, start: 0, end: 0, inlets: [], outlets: [] });

/** The `d` of every drawn cord, in cord order. */
function cordPaths(graph: Graph, layout: Layout): string[] {
	return [...renderGraph(graph, layout).matchAll(/<path class="cord(?: up)?(?: type-only| stubbed)?" [^>]* d="([^"]*)"/g)].map(match => match[1]);
}

/** Points along a path of M, L, Q and C pieces, about a pixel apart. */
function samples(d: string): Point[] {
	const points: Point[] = [];
	let from: Point = { x: 0, y: 0 };
	for (const [, command, numbers] of d.matchAll(/([MLQC])([^MLQC]+)/g)) {
		const values = numbers.trim().split(' ').map(Number);
		const controls = [from];
		for (let index = 0; index < values.length; index += 2) {
			controls.push({ x: values[index], y: values[index + 1] });
		}
		from = controls[controls.length - 1];
		if (command === 'M') {
			continue;
		}
		for (let step = 0; step <= 1000; step++) {
			// De Casteljau: the same for a line, a quadratic and a cubic piece.
			let level = controls;
			while (level.length > 1) {
				level = level.slice(1).map((point, index) => ({ x: level[index].x + (point.x - level[index].x) * step / 1000, y: level[index].y + (point.y - level[index].y) * step / 1000 }));
			}
			points.push(level[0]);
		}
	}
	return points;
}

/** The cords, as "from>to", whose drawn path enters a box. */
function cordsBehindBoxes(graph: Graph, layout: Layout): string[] {
	const boxes = [...layout.places.values()];
	const paths = cordPaths(graph, layout);
	assert.strictEqual(paths.length, graph.cords.length);
	return graph.cords.filter((_, index) => samples(paths[index]).some(point => boxes.some(box =>
		point.x > box.x + 0.5 && point.x < box.x + box.width - 0.5 && point.y > box.y + 0.5 && point.y < box.y + box.height - 0.5
	))).map(cord => `${cord.from}>${cord.to}`);
}

suite('Opaque - Graph routing', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	const cycle: Graph = {
		name: 'cycle',
		boxes: [fileBox(1, 'a'), fileBox(2, 'b')],
		cords: [{ from: 1, to: 2, name: '' }, { from: 2, to: 1, name: '' }, { from: 1, to: 1, name: '' }],
	};

	test('keeps a cord that crosses no box, and takes a returning and a self cord around their own boxes', () => {
		const layout = layoutGraph(cycle);
		const paths = cordPaths(cycle, layout);
		assert.deepStrictEqual({
			shapes: paths.map(d => d.includes(' C ') ? 'curve' : 'routed'),
			behind: cordsBehindBoxes(cycle, layout),
		}, { shapes: ['curve', 'routed', 'routed'], behind: [] });
	});

	test('routes around boxes from where they were dragged to, a lit type-only cord too', () => {
		const chain: Graph = {
			name: 'chain',
			boxes: [fileBox(1, 'a'), fileBox(2, 'b'), fileBox(3, 'c')],
			cords: [{ from: 1, to: 3, name: '', typeOnly: true }, { from: 1, to: 2, name: '' }],
		};
		const layout = placeBoxes(layoutGraph(chain), chain, { 'a#0': { x: 200, y: 20 }, 'b#0': { x: 200, y: 160 }, 'c#0': { x: 200, y: 320 } });
		assert.deepStrictEqual(cordsBehindBoxes(chain, layout), []);
	});

	test('keeps the curve of a cord that has no route', () => {
		// The second box lies on the outlet's stub.
		const boxes = [{ x: 20, y: 20, width: 80, height: 50 }, { x: 20, y: 72, width: 80, height: 50 }];
		assert.deepStrictEqual(routeCords([{ start: { x: 60, y: 70 }, end: { x: 60, y: 20 } }], boxes, 200, 200), [undefined]);
	});

	test('shifts a cord that would lie on an earlier one, and keeps its ends', () => {
		const boxes = [{ x: 20, y: 100, width: 80, height: 50 }];
		const ends = { start: { x: 60, y: 50 }, end: { x: 60, y: 220 } };
		const [first, second] = routeCords([ends, ends], boxes, 300, 300);
		assert.ok(first && second);
		assert.deepStrictEqual({
			ends: [second[0], second[second.length - 1]],
			sides: [...new Set([...first, ...second].map(point => point.x))].filter(x => x !== 60).length,
		}, { ends: [ends.start, ends.end], sides: 2 });
	});

	test('draws 60 boxes and 80 cords in under a second, with no cord behind a box', () => {
		// A fixed sequence, so the graph is the same in every run.
		let seed = 7;
		const next = (limit: number): number => (seed = (seed * 48271) % 2147483647) % limit;
		const boxes = Array.from({ length: 60 }, (_, index) => fileBox(index + 1, `file${index}`));
		const cords: Cord[] = Array.from({ length: 80 }, () => ({ from: next(60) + 1, to: next(60) + 1, name: '' }));
		const graph: Graph = { name: 'big', boxes, cords };

		const started = Date.now();
		const layout = layoutGraph(graph);
		renderGraph(graph, layout);
		const elapsed = Date.now() - started;

		assert.ok(elapsed < 1000, `took ${elapsed} ms`);
		assert.deepStrictEqual(cordsBehindBoxes(graph, layout), []);
	});
});
