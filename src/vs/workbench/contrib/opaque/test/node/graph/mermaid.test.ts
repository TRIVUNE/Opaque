/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import type { Box, Graph } from '../../../common/graph/graph.js';
import { toMermaid } from '../../../common/graph/mermaid.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

/** A plain statement box; the offsets and ports are not part of the Mermaid text. */
function statement(id: number, label: string): Box {
	return { id, label, start: 0, end: 0, inlets: [], outlets: [] };
}

suite('Opaque - Graph Mermaid', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('writes subgraphs for boxes with branches, nodes for the rest, cords last, and escapes quotes', () => {
		const graph: Graph = {
			name: 'workspace',
			boxes: [
				{
					...statement(1, 'src'),
					branches: [{
						name: 'files',
						graph: {
							name: 'src',
							boxes: [statement(1, 'main.ts'), statement(2, 'a "b".ts')],
							cords: [{ from: 2, to: 1, name: '' }],
						},
					}],
				},
				statement(2, 'lib'),
			],
			cords: [{ from: 2, to: 1, name: 'x' }],
		};
		assert.deepStrictEqual(toMermaid(graph), [
			'flowchart LR',
			'    subgraph n1["src"]',
			'        n1_1["main.ts"]',
			'        n1_2["a #quot;b#quot;.ts"]',
			'        n1_2 --> n1_1',
			'    end',
			'    n2["lib"]',
			'    n2 -->|"x"| n1',
		].join('\n'));
	});

	test('writes a named subgraph per branch when a box has two branches', () => {
		const graph: Graph = {
			name: 'choice',
			boxes: [
				{
					...statement(3, 'if ready'),
					branches: [
						{ name: 'then', graph: { name: 'then', boxes: [statement(1, 'start()')], cords: [] } },
						{ name: 'else', graph: { name: 'else', boxes: [statement(1, 'wait()')], cords: [] } },
					],
				},
			],
			cords: [],
		};
		assert.deepStrictEqual(toMermaid(graph), [
			'flowchart LR',
			'    subgraph n3["if ready"]',
			'        subgraph n3_b0["then"]',
			'            n3_b0_1["start()"]',
			'        end',
			'        subgraph n3_b1["else"]',
			'            n3_b1_1["wait()"]',
			'        end',
			'    end',
		].join('\n'));
	});
});
