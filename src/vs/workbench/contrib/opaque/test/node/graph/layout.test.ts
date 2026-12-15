/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import type { Graph } from '../../../common/graph/graph.js';
import { LANE_WIDTH, layoutGraph, MAX_ROW_WIDTH, type Layout } from '../../../common/graph/layout.js';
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
			[0, 50, 20],
			[1, 20, 102],
			[2, 80, 102],
			[3, 50, 184],
		]);
	});

	test('makes a box with a long text wider than one with the same label', () => {
		const graph: Graph = {
			name: 'wide',
			boxes: [
				{ id: 1, label: 'f', start: 0, end: 0, inlets: [], outlets: [] },
				{ id: 2, label: 'f', text: 'f(alpha, beta, gamma, delta, epsilon, zeta)', start: 0, end: 0, inlets: [], outlets: [] },
			],
			cords: [],
		};
		const layout = layoutGraph(graph);
		const plain = layout.places.get(1);
		const long = layout.places.get(2);
		assert.deepStrictEqual((long?.width ?? 0) > (plain?.width ?? 0), true);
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
			group: [20, 102, 196, 110],
			branches: [
				{ name: 'then', dx: 12, dy: 36, width: 80, height: 62, boxes: [[1, 20, 20, 40, 22]] },
				{ name: 'else', dx: 104, dy: 36, width: 80, height: 62, boxes: [[1, 20, 20, 40, 22]] },
			],
			drawing: [236, 232],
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
		assert.deepStrictEqual([first?.branches?.length, second?.branches?.length, third?.branches, third?.height], [1, 1, undefined, 22]);
	});

	// A graph of its parameters box and the given boxes, numbered from 1; a number is a control box that holds that many plain boxes.
	const holding = (contents: (number | Graph)[]): Graph => {
		const plain = (id: number) => ({ id, label: 'g', start: 0, end: 0, inlets: [], outlets: [] });
		const inside = (content: number | Graph): Graph => typeof content === 'number'
			? { name: 'then', boxes: Array.from({ length: content + 1 }, (_, id) => plain(id)), cords: [] }
			: content;
		return {
			name: 'f',
			boxes: [plain(0), ...contents.map((content, index) => ({ ...plain(index + 1), kind: 'control' as const, branches: [{ name: 'then', graph: inside(content) }] }))],
			cords: [],
		};
	};
	const openIds = (layout: Layout): number[] => [...layout.places].filter(([, place]) => place.branches).map(([id]) => id).sort((a, b) => a - b);

	test('closes the first of the control boxes that hold the most when the graph shows more than 50 boxes', () => {
		assert.deepStrictEqual(openIds(layoutGraph(holding([20, 20, 20]))), [2, 3]);
	});

	test('closes the biggest inner control box before the loop that holds it', () => {
		const layout = layoutGraph(holding([holding([20, 25, 15])]));
		const loop = layout.places.get(1)?.branches?.[0].layout;
		assert.deepStrictEqual({ top: openIds(layout), inner: loop && openIds(loop) }, { top: [1], inner: [1, 3] });
	});

	test('closes nothing in a graph of 50 boxes or fewer', () => {
		const open = (shown: number): number[] => {
			const graph = holding([5]);
			graph.boxes.push(...Array.from({ length: shown - 7 }, (_, index) => ({ id: index + 2, label: 'g', start: 0, end: 0, inlets: [], outlets: [] })));
			return openIds(layoutGraph(graph));
		};
		assert.deepStrictEqual({ forty: open(40), fifty: open(50), fiftyOne: open(51) }, { forty: [1], fifty: [1], fiftyOne: [] });
	});

	test('opens the control boxes of an inner graph that is shown on its own, though they are closed in the whole graph', () => {
		const graph = holding([holding([10, 10]), holding([10, 10]), holding([10, 10])]);
		const inside = graph.boxes[1].branches?.[0].graph;
		const inPlace = layoutGraph(graph).places.get(1)?.branches?.[0].layout;
		assert.deepStrictEqual({ inPlace: inPlace && openIds(inPlace), onItsOwn: inside && openIds(layoutGraph(inside)) }, { inPlace: [], onItsOwn: [1, 2] });
	});

	test('makes a closed box 2 characters wider than the same box with no branches', () => {
		const label = 'for each of the items';
		const graph = holding([20, 20, 20]);
		const closed: Graph = { ...graph, boxes: graph.boxes.map(box => ({ ...box, label })) };
		const bare: Graph = { ...closed, boxes: closed.boxes.map(({ branches, ...box }) => box) };
		assert.deepStrictEqual((layoutGraph(closed).places.get(1)?.width ?? 0) - (layoutGraph(bare).places.get(1)?.width ?? 0), 14);
	});

	test('puts a box below the boxes it imports, whatever the order of the ids', () => {
		const fileBox = (id: number, label: string) => ({ id, label, file: label, start: 0, end: 0, inlets: [], outlets: [] });
		const repository: Graph = {
			name: 'repository',
			boxes: [fileBox(1, 'a'), fileBox(2, 'b'), fileBox(3, 'c')],
			cords: [{ from: 3, to: 1, name: '' }, { from: 3, to: 2, name: '' }, { from: 2, to: 1, name: '' }],
		};
		const layout = layoutGraph(repository);
		assert.deepStrictEqual(repository.boxes.map(box => [box.id, layout.places.get(box.id)?.y]), [[1, 184], [2, 102], [3, 20]]);
	});

	test('gives a cord that skips rows a lane beside the boxes of each row it passes', () => {
		const fileBox = (id: number, label: string) => ({ id, label, file: label, start: 0, end: 0, inlets: [], outlets: [] });
		const chain: Graph = {
			name: 'chain',
			boxes: [fileBox(1, 'base'), fileBox(2, 'platform'), fileBox(3, 'editor'), fileBox(4, 'workbench')],
			cords: [[1, 2], [1, 3], [1, 4], [2, 3], [3, 4]].map(([from, to]) => ({ from, to, name: '' })),
		};
		const layout = layoutGraph(chain);
		const overlapping = [...layout.routes.values()].flat().filter(point => [...layout.places.values()].some(place =>
			point.y >= place.y && point.y <= place.y + place.height && point.x + LANE_WIDTH / 2 > place.x && point.x - LANE_WIDTH / 2 < place.x + place.width));
		assert.deepStrictEqual({
			keys: [...layout.routes.keys()],
			waypoints: [...layout.routes.values()].map(points => points.length),
			overlapping,
		}, { keys: ['1>3', '1>4'], waypoints: [1, 2], overlapping: [] });
	});

	test('makes a cord more than 3 rows long a stub cord, with no lane', () => {
		const fileBox = (id: number) => ({ id, label: String(id), file: String(id), start: 0, end: 0, inlets: [], outlets: [] });
		const chain: Graph = {
			name: 'chain',
			boxes: [1, 2, 3, 4, 5].map(fileBox),
			cords: [[1, 2], [2, 3], [3, 4], [4, 5], [1, 4], [1, 5]].map(([from, to]) => ({ from, to, name: String(to) })),
		};
		const layout = layoutGraph(chain);
		assert.deepStrictEqual({
			stubs: [...layout.stubs].map(cord => `${cord.from}>${cord.to}`),
			lanes: [...layout.routes.keys()],
		}, { stubs: ['1>5'], lanes: ['1>4'] });
	});

	test('makes a cord over a tall box a stub cord even when it skips only one row', () => {
		// Box 1 feeds the last box over the control boxes between them; a tall box also makes its own cord to the next row long. Its branches hold a chain of boxes, so it is tall or short as asked.
		const stubbed = (chainLength: number, rowsApart: number) => {
			const inner = (name: string): Graph => ({
				name,
				boxes: Array.from({ length: chainLength }, (_, id) => ({ id, label: 'g', start: 0, end: 0, inlets: [], outlets: [] })),
				cords: Array.from({ length: chainLength - 1 }, (_, id) => ({ from: id, to: id + 1, name: 'x' })),
			});
			const middle = Array.from({ length: rowsApart - 1 }, (_, index) => index + 2);
			const last = rowsApart + 1;
			const graph: Graph = {
				name: 'tall',
				boxes: [
					{ id: 1, label: 'a', file: 'a', start: 0, end: 0, inlets: [], outlets: [] },
					...middle.map(id => ({ id, label: 'if', start: 0, end: 0, inlets: [], outlets: [], kind: 'control' as const, branches: [{ name: 'then', graph: inner('then') }] })),
					{ id: last, label: 'z', file: 'z', start: 0, end: 0, inlets: [], outlets: [] },
				],
				cords: [...middle.map((id, index) => ({ from: index === 0 ? 1 : id - 1, to: id, name: 'p' })), { from: last - 1, to: last, name: 'q' }, { from: 1, to: last, name: 'long' }],
			};
			return [...layoutGraph(graph).stubs].map(cord => `${cord.from}>${cord.to}`);
		};
		assert.deepStrictEqual({
			tall: stubbed(6, 2),
			short: stubbed(1, 2),
			fourShort: stubbed(1, 4),
			threeShort: stubbed(1, 3),
		}, { tall: ['2>3', '1>3'], short: [], fourShort: ['1>5'], threeShort: [] });
	});

	test('makes the cords of an outlet that feeds 5 or more boxes stub cords, with no lane', () => {
		// Box 1 sends one cord of each name to the boxes listed; box 2 also feeds box 3, so box 3 sits two rows down.
		const stubbed = (users: [name: string, to: number, typeOnly?: true][]) => {
			const graph: Graph = {
				name: 'fan',
				boxes: [1, 2, 3, 4, 5, 6, 7].map(id => ({ id, label: String(id), file: String(id), start: 0, end: 0, inlets: [], outlets: [] })),
				cords: [{ from: 2, to: 3, name: '' }, ...users.map(([name, to, typeOnly]) => ({ from: 1, to, name, typeOnly }))],
			};
			graph.cords.push({ from: 1, to: 2, name: 'other' });
			const layout = layoutGraph(graph);
			return { stubs: layout.stubs.size, lanes: [...layout.routes.keys()] };
		};
		assert.deepStrictEqual({
			five: stubbed([['x', 3], ['x', 4], ['x', 5], ['x', 6], ['x', 7]]),
			four: stubbed([['x', 3], ['x', 4], ['x', 5], ['x', 6]]),
			twoNames: stubbed([['x', 3], ['x', 4], ['x', 5], ['y', 6], ['y', 7]]),
			typeUser: stubbed([['x', 3], ['x', 4], ['x', 5], ['x', 6], ['x', 7, true]]),
		}, {
			five: { stubs: 5, lanes: [] },
			four: { stubs: 0, lanes: ['1>3'] },
			twoNames: { stubs: 0, lanes: ['1>3'] },
			typeUser: { stubs: 0, lanes: ['1>3'] },
		});
	});

	test('makes every cord of a folder box that feeds or is fed by 5 or more boxes a stub cord', () => {
		// Folder 1 has one outlet per box it feeds, each named after that box, so the outlet rule never sees its fan-out.
		const stubbed = (feeds: number) => {
			const ids = Array.from({ length: feeds + 1 }, (_, index) => index + 1);
			const graph: Graph = {
				name: 'folders',
				boxes: ids.map(id => ({ id, label: String(id), kind: 'folder' as const, start: 0, end: 0, inlets: [], outlets: [] })),
				cords: ids.slice(1).map(to => ({ from: 1, to, name: String(to) })),
			};
			return layoutGraph(graph).stubs.size;
		};
		assert.deepStrictEqual({ four: stubbed(4), five: stubbed(5) }, { four: 0, five: 5 });
	});

	test('keeps no route in a graph without cords that skip rows', () => {
		assert.strictEqual(layoutGraph(diamond).routes.size, 0);
	});

	test('breaks a cycle at the cord into the box that is imported most, which runs up', () => {
		const fileBox = (id: number, label: string) => ({ id, label, file: label, start: 0, end: 0, inlets: [], outlets: [] });
		const cycle: Graph = {
			name: 'cycle',
			boxes: [fileBox(1, 'a'), fileBox(2, 'b')],
			cords: [{ from: 1, to: 2, name: '' }, { from: 2, to: 1, name: '' }],
		};
		const layout = layoutGraph(cycle);
		assert.deepStrictEqual(cycle.boxes.map(box => [box.id, layout.places.get(box.id)?.y]), [[1, 20], [2, 102]]);
		assert.strictEqual(renderGraph(cycle, layout).match(/class="cord up"/g)?.length, 1);
	});

	test('wraps a wide layer into rows and puts boxes without cords last, by label', () => {
		const fileBox = (id: number, label: string) => ({ id, label, file: label, start: 0, end: 0, inlets: [], outlets: [] });
		const importers = Array.from({ length: 40 }, (_, index) => fileBox(index + 2, `file${String(index).padStart(2, '0')}`));
		const wide: Graph = {
			name: 'wide',
			boxes: [fileBox(1, 'root'), ...importers, fileBox(42, 'zeta'), fileBox(43, 'alpha')],
			cords: importers.map(box => ({ from: 1, to: box.id, name: '' })),
		};
		const layout = layoutGraph(wide);
		const rows = new Map<number, number[]>();
		for (const box of wide.boxes) {
			const y = layout.places.get(box.id)?.y ?? 0;
			rows.set(y, [...(rows.get(y) ?? []), box.id]);
		}
		const lines = [...rows.entries()].sort(([a], [b]) => a - b).map(([, ids]) => ids);
		const widths = lines.map(ids => {
			const places = ids.map(id => layout.places.get(id)!);
			return Math.max(...places.map(place => place.x + place.width)) - Math.min(...places.map(place => place.x));
		});
		assert.deepStrictEqual({ sizes: lines.map(ids => ids.length), fits: widths.every(width => width <= MAX_ROW_WIDTH), last: [...lines[lines.length - 1]].sort((a, b) => (layout.places.get(a)?.x ?? 0) - (layout.places.get(b)?.x ?? 0)) }, { sizes: [1, 16, 16, 8, 2], fits: true, last: [43, 42] });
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

	test('closes a box with two branches, and a box inside its second branch first', () => {
		const plain = (count: number): Graph => ({ name: 'b', cords: [], boxes: Array.from({ length: count }, (_value, index) => ({ id: index + 1, label: 'x', start: 0, end: 0, inlets: [], outlets: [] })) });
		const control = (id: number, branches: Graph[]): Graph['boxes'][number] => ({ id, label: 'c', start: 0, end: 0, inlets: [], outlets: [], kind: 'control', branches: branches.map(graph => ({ name: 'b', graph })) });
		const twoBranches: Graph = { name: 'f', cords: [], boxes: [control(1, [plain(40), plain(30)]), control(2, [plain(20)])] };
		const elseHoldsMost: Graph = { name: 'f', cords: [], boxes: [control(1, [plain(10), { name: 'b', cords: [], boxes: [control(1, [plain(45)])] }])] };
		const whole = layoutGraph(twoBranches).places;
		const outer = layoutGraph(elseHoldsMost).places.get(1);
		assert.deepStrictEqual({
			twoBranchesOpen: !!whole.get(1)?.branches,
			oneBranchOpen: !!whole.get(2)?.branches,
			outerOpen: !!outer?.branches,
			innerOfSecondOpen: !!outer?.branches?.[1].layout.places.get(1)?.branches,
		}, { twoBranchesOpen: false, oneBranchOpen: true, outerOpen: true, innerOfSecondOpen: false });
	});
});
