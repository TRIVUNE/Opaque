/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import type { Graph } from '../../../common/graph/graph.js';
import { layoutGraph, MAX_ROW_WIDTH } from '../../../common/graph/layout.js';
import { renderGraph, renderTree } from '../../../common/graph/render.js';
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

	test('draws the text of a box and its whole line as the tooltip', () => {
		const graph: Graph = {
			name: 'f',
			boxes: [{ id: 1, label: 'g', text: 'g(a, b…', full: 'g(a, b, c, d)', start: 0, end: 5, inlets: [], outlets: [] }],
			cords: [],
		};
		const svg = renderGraph(graph, layoutGraph(graph));
		assert.deepStrictEqual({
			titles: [...svg.matchAll(/<title>([^<]*)<\/title>/g)].map(match => match[1]),
			labels: [...svg.matchAll(/<text class="label"[^>]*>([^<]*)<\/text>/g)].map(match => match[1]),
		}, { titles: ['g(a, b, c, d)'], labels: ['g(a, b…'] });
	});

	test('marks ports and cords with the data the page reads', () => {
		const svg = renderGraph(twoBoxes, layoutGraph(twoBoxes));
		const found = [
			'data-box="0" data-name="x" data-side="out"',
			'data-box="1" data-name="x" data-side="in"',
			'data-from="0" data-to="1" data-name="x"',
		].map(attribute => svg.includes(attribute));
		assert.deepStrictEqual(found, [true, true, true]);
	});

	test('draws a cord with an expected type as a mismatch', () => {
		const graph: Graph = { ...twoBoxes, cords: [{ from: 0, to: 1, name: 'x', expected: 'string' }] };
		const svg = renderGraph(graph, layoutGraph(graph));
		assert.deepStrictEqual([svg.includes('class="cord mismatch"'), svg.includes('data-expected="string"')], [true, true]);
	});

	test('gives a statement with no outlet an empty outlet to name its value from', () => {
		const svg = renderGraph(twoBoxes, layoutGraph(twoBoxes));
		assert.ok(svg.includes('class="outlet unnamed"'));
		assert.ok(svg.includes('data-box="1" data-name="" data-side="out"'));
	});

	test('gives no empty outlet to a statement that holds no value', () => {
		const importBox: Graph = { ...twoBoxes, boxes: [twoBoxes.boxes[0], { ...twoBoxes.boxes[1], noValue: true }] };
		assert.strictEqual(renderGraph(importBox, layoutGraph(importBox)).includes('class="outlet unnamed"'), false);
	});

	test('gives a closed box the way to open it, with the branch it lies in when that is a later one', () => {
		const loop = (id: number): Graph['boxes'][number] => ({ id, label: 'for x', start: 0, end: 0, inlets: [], outlets: [], kind: 'control', branches: [{ name: 'body', graph: { name: 'body', boxes: [], cords: [] } }] });
		const first = loop(2);
		const later = loop(3);
		const graph: Graph = { name: 'f', cords: [], boxes: [{ id: 1, label: 'if x', start: 0, end: 0, inlets: [], outlets: [], kind: 'control', branches: [{ name: 'then', graph: { name: 'then', boxes: [first], cords: [] } }, { name: 'else', graph: { name: 'else', boxes: [later], cords: [] } }] }] };
		const svg = renderGraph(graph, layoutGraph(graph, 1, MAX_ROW_WIDTH, new Set([first, later])));
		assert.deepStrictEqual({ markers: svg.match(/class="opens"/g)?.length, ways: [...svg.matchAll(/data-opens="([^"]*)"/g)].map(match => match[1]) }, { markers: 2, ways: ['1 2', '1:1 3'] });
	});

	test('draws the branches of a control box inside it, with nothing in them for the pane to find', () => {
		const branch = (name: string, label: string): Graph => ({
			name,
			boxes: [
				{ id: 0, label: 'in', start: 0, end: 0, inlets: [], outlets: ['x'] },
				{ id: 1, label, start: 0, end: 0, inlets: ['x'], outlets: [] },
			],
			cords: [{ from: 0, to: 1, name: 'x' }],
		});
		const group: Graph = {
			name: 'f',
			boxes: [
				twoBoxes.boxes[0],
				{ id: 1, label: 'if x', start: 0, end: 5, inlets: ['x'], outlets: [], kind: 'control', branches: [{ name: 'then', graph: branch('then', 'doThis') }, { name: 'else', graph: branch('else', 'doThat') }] },
			],
			cords: twoBoxes.cords,
		};

		const svg = renderGraph(group, layoutGraph(group));
		const inside = svg.slice(svg.indexOf('<g class="group"'));
		assert.deepStrictEqual({
			groups: svg.match(/<g class="group"/g)?.length,
			names: [...svg.matchAll(/class="branch-name"[^>]*>(\w+)</g)].map(match => match[1]),
			labels: [inside.includes('>doThis<'), inside.includes('>doThat<')],
			innerBoxes: inside.match(/<g class="box inner"/g)?.length,
			innerData: inside.match(/data-/g)?.length,
		}, { groups: 2, names: ['then', 'else'], labels: [true, true], innerBoxes: 2, innerData: undefined });
	});

	test('marks a box that hides its branches as one that opens, and no other box', () => {
		const leaf: Graph = { name: 'then', boxes: [], cords: [] };
		const branches = [{ name: 'then', graph: leaf }];
		const full: Graph = { name: 'then', boxes: Array.from({ length: 61 }, (_, id) => ({ id, label: 'g', start: 0, end: 0, inlets: [], outlets: [] })), cords: [] };
		const marked = (box: Partial<Graph['boxes'][number]>, level: number) => {
			const graph: Graph = { name: 'f', boxes: [{ id: 1, label: 'if x', start: 0, end: 5, inlets: [], outlets: [], ...box }], cords: [] };
			return renderGraph(graph, layoutGraph(graph, level)).includes('<text class="opens"');
		};
		assert.deepStrictEqual({
			closed: marked({ kind: 'control', branches: [{ name: 'then', graph: full }] }, 1),
			tooDeep: marked({ kind: 'control', branches }, 3),
			noBranches: marked({ kind: 'control' }, 3),
			open: marked({ kind: 'control', branches }, 1),
		}, { closed: true, tooDeep: true, noBranches: false, open: false });
	});

	test('draws a cord that runs up as dashed and a counted cord with its count', () => {
		const fileBox = (id: number, label: string) => ({ id, label, file: label, start: 0, end: 0, inlets: [], outlets: [] });
		const cycle: Graph = {
			name: 'cycle',
			boxes: [fileBox(1, 'a'), fileBox(2, 'b')],
			cords: [{ from: 1, to: 2, name: '', count: 3 }, { from: 2, to: 1, name: '' }],
		};
		const svg = renderGraph(cycle, layoutGraph(cycle));
		assert.deepStrictEqual({
			up: svg.match(/class="cord up"/g)?.length,
			down: svg.match(/class="cord"/g)?.length,
			counts: [...svg.matchAll(/class="cord-count"[^>]*>(\d+)</g)].map(match => match[1]),
		}, { up: 1, down: 1, counts: ['3'] });
	});

	test('draws a routed cord through its lane and puts its count beside the lane', () => {
		const fileBox = (id: number, label: string) => ({ id, label, file: label, start: 0, end: 0, inlets: [], outlets: [] });
		const chain: Graph = {
			name: 'chain',
			boxes: [fileBox(1, 'a'), fileBox(2, 'b'), fileBox(3, 'c')],
			cords: [{ from: 1, to: 2, name: '' }, { from: 2, to: 3, name: '' }, { from: 1, to: 3, name: '', count: 12 }],
		};
		const layout = layoutGraph(chain);
		const lane = layout.routes.get('1>3')?.[0];
		assert.ok(lane);
		const svg = renderGraph(chain, layout);
		const routed = svg.match(/class="cord" data-from="1" data-to="3"[^>]* d="([^"]*)"/)?.[1] ?? '';
		assert.deepStrictEqual({
			throughLane: routed.includes(` ${lane.x} ${lane.y}`),
			count: svg.match(/class="cord-count" x="([^"]*)" y="([^"]*)" text-anchor="start">12</)?.slice(1),
		}, { throughLane: true, count: [String(lane.x + 8), String(lane.y)] });
	});

	test('goes around a box in the way, and keeps the plain curve when asked not to route', () => {
		const fileBox = (id: number) => ({ id, label: String(id), file: String(id), start: 0, end: 0, inlets: [], outlets: [] });
		const column: Graph = { name: 'column', boxes: [fileBox(1), fileBox(2), fileBox(3)], cords: [{ from: 1, to: 3, name: '' }] };
		const place = (y: number) => ({ x: 100, y, width: 80, height: 40 });
		const layout = { places: new Map([[1, place(0)], [2, place(100)], [3, place(200)]]), routes: new Map(), stubs: new Set<Graph['cords'][number]>(), width: 400, height: 260 };
		const cordPath = (route: boolean) => renderTree(column, layout, route).children?.find(node => node.attributes.class === 'cord')?.attributes.d ?? '';
		assert.deepStrictEqual([cordPath(true).includes(' Q '), cordPath(false).includes(' Q '), cordPath(false).includes(' C ')], [true, false, true]);
	});

	test('draws up to 8 ports on a side full size, and more as small tabs, with no port names in the box', () => {
		const names = Array.from({ length: 9 }, (_, index) => `p${index}`);
		const shown = (count: number) => {
			const graph: Graph = { name: 'f', boxes: [{ id: 0, label: 'in', start: 0, end: 0, inlets: [], outlets: names.slice(0, count) }], cords: [] };
			const layout = layoutGraph(graph);
			const svg = renderGraph(graph, layout);
			return {
				width: layout.places.get(0)?.width,
				ports: svg.match(/data-side="out"/g)?.length,
				labels: svg.match(/class="port"/g)?.length ?? 0,
				tabs: svg.match(/ r="4"/g)?.length ?? 0,
			};
		};
		assert.deepStrictEqual([shown(8), shown(9)], [
			{ width: 128, ports: 8, labels: 0, tabs: 0 },
			{ width: 90, ports: 9, labels: 0, tabs: 9 },
		]);
	});

	test('draws a cord into its toPort inlet, and into the top centre when no inlet matches', () => {
		const graph: Graph = {
			name: 'f',
			boxes: [
				{ id: 1, label: 'math.ts', start: 0, end: 0, inlets: [], outlets: ['add'] },
				{ id: 2, label: 'main.ts', start: 0, end: 0, inlets: ['other.ts', 'math.ts'], outlets: [] },
			],
			cords: [{ from: 1, to: 2, name: 'add', toPort: 'math.ts' }, { from: 1, to: 2, name: 'missing' }],
		};
		const layout = layoutGraph(graph);
		const place = layout.places.get(2)!;
		const ends = [...renderGraph(graph, layout).matchAll(/class="cord" [^>]* d="[^"]* (\S+) (\S+)"/g)].map(match => [Number(match[1]), Number(match[2])]);
		assert.deepStrictEqual(ends, [[place.x + place.width * 3 / 4, place.y], [place.x + place.width / 2, place.y]]);
	});

	test('marks a type-only cord, its hit area and its count to hide, and gives it no lane', () => {
		const fileBox = (id: number, label: string) => ({ id, label, file: label, start: 0, end: 0, inlets: [], outlets: [] });
		const chain: Graph = {
			name: 'chain',
			boxes: [fileBox(1, 'a'), fileBox(2, 'b'), fileBox(3, 'c')],
			cords: [{ from: 1, to: 2, name: '' }, { from: 2, to: 3, name: '' }, { from: 1, to: 3, name: '', count: 2, typeOnly: true }],
		};
		const layout = layoutGraph(chain);
		const svg = renderGraph(chain, layout);
		assert.deepStrictEqual({
			lanes: layout.routes.size,
			marked: [...svg.matchAll(/class="(cord[^"]*type-only)" data-from="1" data-to="3"/g)].map(match => match[1]),
			boxOrder: [1, 2, 3].map(id => layout.places.get(id)!.y),
		}, { lanes: 0, marked: ['cord-hit type-only', 'cord type-only', 'cord-count type-only'], boxOrder: [20, 102, 184] });
	});

	test('draws the order number of a call cord below its outlet', () => {
		const graph: Graph = {
			name: 'file',
			boxes: [
				{ id: 1, label: 'run', start: 0, end: 0, inlets: [], outlets: ['b', 'a'] },
				{ id: 2, label: 'b', start: 0, end: 0, inlets: [], outlets: [] },
				{ id: 3, label: 'a', start: 0, end: 0, inlets: [], outlets: [] },
			],
			cords: [{ from: 1, to: 2, name: 'b', order: 1 }, { from: 1, to: 3, name: 'a', order: 2 }],
		};
		const layout = layoutGraph(graph);
		const place = layout.places.get(1)!;
		const numbers = [...renderGraph(graph, layout).matchAll(/class="cord-order" data-from="1" data-to="(\d)" data-name="\w" data-to-port="\w" x="([^"]*)" y="([^"]*)">(\d)</g)].map(match => match.slice(1).map(Number));
		assert.deepStrictEqual(numbers, [
			[2, place.x + place.width / 4 + 4, place.y + place.height + 16, 1],
			[3, place.x + place.width * 3 / 4 + 4, place.y + place.height + 16, 2],
		]);
	});

	test('draws the cords of a busy outlet as one outlet stub and a stub at each inlet, hidden until lit', () => {
		const names = ['b', 'c', 'd', 'e', 'f'];
		const busy: Graph = {
			name: 'busy',
			boxes: [
				{ id: 1, label: 'a', start: 0, end: 0, inlets: [], outlets: ['value'] },
				...names.map((label, index) => ({ id: index + 2, label, start: 0, end: 0, inlets: ['value'], outlets: [] })),
			],
			cords: names.map((_, index) => ({ from: 1, to: index + 2, name: 'value', order: index + 1, count: 2 })),
		};
		const layout = layoutGraph(busy);
		const place = layout.places.get(1)!;
		const svg = renderGraph(busy, layout);
		assert.deepStrictEqual({
			cords: svg.match(/class="cord stubbed"/g)?.length,
			hits: svg.match(/class="cord-hit stubbed"/g)?.length,
			counts: svg.match(/class="cord-count stubbed" data-from="1"/g)?.length,
			outletStubs: svg.match(/data-stub="out:/g)?.length,
			inletStubs: svg.match(/data-stub="in:/g)?.length,
			names: svg.match(/class="stub-name"/g)?.length ?? 0,
			linked: svg.match(new RegExp(`data-stubs="out:${place.x + place.width / 2},${place.y + place.height} in:`, 'g'))?.length,
			orderUnderName: svg.includes(` y="${place.y + place.height + 30}">1</text>`),
		}, { cords: 5, hits: 5, counts: 5, outletStubs: 1, inletStubs: 5, names: 6, linked: 20, orderUnderName: true });
	});

	test('names a long cord stub after the other box when the cord has no name, and still routes it around boxes', () => {
		const fileBox = (id: number, label: string) => ({ id, label, file: label, start: 0, end: 0, inlets: [], outlets: [] });
		const chain: Graph = {
			name: 'chain',
			boxes: [fileBox(1, 'a-rather-long-label.ts'), fileBox(2, 'b'), fileBox(3, 'c'), fileBox(4, 'd'), fileBox(5, 'e')],
			cords: [[1, 2], [2, 3], [3, 4], [4, 5], [1, 5]].map(([from, to]) => ({ from, to, name: '' })),
		};
		const layout = layoutGraph(chain);
		const svg = renderGraph(chain, layout);
		assert.deepStrictEqual({
			lanes: layout.routes.size,
			routed: /class="cord stubbed" data-from="1" data-to="5"[^>]* d="[^"]* Q /.test(svg),
			titles: [...svg.matchAll(/<title>([^<]*)<\/title>/g)].map(match => match[1]),
			names: [...svg.matchAll(/class="stub-name"[^>]*>([^<]*)</g)].map(match => match[1]),
		}, { lanes: 0, routed: true, titles: ['e', 'a-rather-long-label.ts'], names: ['e', 'a-rat…'] });
	});

	test('writes every element, attribute and text in a fixed order', () => {
		const controlBox: Graph = {
			name: 'f',
			boxes: [
				twoBoxes.boxes[0],
				{ id: 1, label: 'if x', start: 0, end: 5, inlets: ['x'], outlets: [], kind: 'control', exits: ['return'] },
			],
			cords: twoBoxes.cords,
		};
		assert.strictEqual(renderGraph(controlBox, layoutGraph(controlBox)), [
			'<svg xmlns="http://www.w3.org/2000/svg" width="141" height="144">',
			'<path class="cord-hit" data-from="0" data-to="1" data-name="x" data-to-port="x" d="M 70.5 42 C 70.5 82 70.5 62 70.5 102"/>',
			'<path class="cord" data-from="0" data-to="1" data-name="x" data-to-port="x" d="M 70.5 42 C 70.5 82 70.5 62 70.5 102"/>',
			'<g class="box" data-id="0">',
			'<rect class="box-rect" x="50.5" y="20" width="40" height="22"/>',
			'<text class="label" x="56.5" y="35">in</text>',
			'<text class="order" x="46.5" y="35" text-anchor="end">0</text>',
			'<circle class="outlet" cx="70.5" cy="42" r="5" data-box="0" data-name="x" data-side="out"/>',
			'</g>',
			'<g class="box" data-id="1">',
			'<rect class="box-rect control" x="20" y="102" width="101" height="22"/>',
			'<text class="label" x="26" y="117">if x</text>',
			'<text class="order" x="16" y="117" text-anchor="end">1</text>',
			'<circle class="inlet hot" cx="70.5" cy="102" r="5" data-box="1" data-name="x" data-side="in"/>',
			'<text class="exit" x="115" y="117" text-anchor="end">return</text>',
			'</g>',
			'</svg>',
		].join('\n'));
	});

	test('draws a cord as a curve, or as one straight line when the style is straight', () => {
		const wide: Graph = { ...twoBoxes, boxes: [{ ...twoBoxes.boxes[0], outlets: ['x', 'y'] }, { ...twoBoxes.boxes[1], label: 'a much longer label than before' }] };
		const layout = layoutGraph(wide);
		const cordPath = (style: 'curved' | 'straight') => renderTree(wide, layout, true, style).children!.find(node => node.attributes.class === 'cord')!.attributes.d.replace(/[-0-9. ]+/g, ' ').trim();
		assert.deepStrictEqual({ curved: cordPath('curved'), straight: cordPath('straight') }, { curved: 'M C', straight: 'M L' });
	});
});
