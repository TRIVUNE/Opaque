/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import type { Box, Graph } from '../../../common/graph/graph.js';
import { readPlan } from '../../../common/graph/plan.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

const plan = [
	'# Plan',
	'',
	'## Core',
	'',
	'- [x] UI1. Draw the boxes',
	'- [ ] UI2. Draw the cords, after UI1 is done',
	'',
	'## Later',
	'',
	'- [ ] SY1. Read plans, using UI1',
	'  - a sub-bullet is not a box',
	'- [ ] SY2. Write plans',
	'',
].join('\n');

/** The parts of a box the snapshot compares: its place in the plan is checked through the offsets. */
function summary(box: Box, source: string): object {
	return {
		id: box.id,
		label: box.label,
		done: box.done,
		kind: box.kind,
		inlets: box.inlets,
		outlets: box.outlets,
		line: source.slice(box.start, box.end).split('\n')[0],
		inner: box.branches?.[0].graph.boxes.map(inner => summary(inner, source)),
		innerCords: box.branches?.[0].graph.cords,
	};
}

suite('Opaque - Plan graph', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('draws headings as group boxes, checklist items as boxes inside them, and ids as cords', () => {
		const graph: Graph = readPlan(plan, 'PLAN.md');
		assert.deepStrictEqual({ boxes: graph.boxes.map(box => summary(box, plan)), cords: graph.cords }, {
			boxes: [
				{
					id: 1, label: 'Core', done: undefined, kind: 'control', inlets: [], outlets: ['UI1'], line: '## Core',
					inner: [
						{ id: 1, label: 'UI1. Draw the boxes', done: true, kind: undefined, inlets: [], outlets: ['', 'UI1'], line: '- [x] UI1. Draw the boxes', inner: undefined, innerCords: undefined },
						{ id: 2, label: 'UI2. Draw the cords, after UI1 is done', done: undefined, kind: undefined, inlets: ['', 'UI1'], outlets: [], line: '- [ ] UI2. Draw the cords, after UI1 is done', inner: undefined, innerCords: undefined },
					],
					innerCords: [{ from: 1, to: 2, name: '' }, { from: 1, to: 2, name: 'UI1' }],
				},
				{
					id: 2, label: 'Later', done: undefined, kind: 'control', inlets: ['UI1'], outlets: [], line: '## Later',
					inner: [
						{ id: 1, label: 'SY1. Read plans, using UI1', done: undefined, kind: undefined, inlets: [], outlets: [''], line: '- [ ] SY1. Read plans, using UI1', inner: undefined, innerCords: undefined },
						{ id: 2, label: 'SY2. Write plans', done: undefined, kind: undefined, inlets: [''], outlets: [], line: '- [ ] SY2. Write plans', inner: undefined, innerCords: undefined },
					],
					innerCords: [{ from: 1, to: 2, name: '' }],
				},
			],
			cords: [{ from: 1, to: 2, name: 'UI1' }],
		});
	});

	test('gives no box to a heading with no checklist items', () => {
		const graph = readPlan('## Notes\n\nJust text.\n\n- a plain bullet\n\n## Work\n\n- [ ] one\n', 'PLAN.md');
		assert.deepStrictEqual(graph.boxes.map(box => box.label), ['Work']);
	});
});
