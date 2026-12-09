/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { formatPortLine, parsePortLine } from '../../../common/graph/ports.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

suite('Opaque - Port line', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('parses names with and without types', () => {
		assert.deepStrictEqual(parsePortLine('// opx in(a: number, b) out(c: string)'), {
			inlets: [{ name: 'a', type: 'number' }, { name: 'b' }],
			outlets: [{ name: 'c', type: 'string' }],
		});
	});

	test('parses empty lists', () => {
		assert.deepStrictEqual(parsePortLine('# opx in() out()'), {
			inlets: [],
			outlets: [],
		});
	});

	test('splits generic types at top-level commas only', () => {
		assert.deepStrictEqual(parsePortLine('// opx in(a: Map<string, number>, b: Array<[number, string]>) out(c)'), {
			inlets: [{ name: 'a', type: 'Map<string, number>' }, { name: 'b', type: 'Array<[number, string]>' }],
			outlets: [{ name: 'c' }],
		});
	});

	test('accepts different comment marks', () => {
		assert.deepStrictEqual(parsePortLine('# opx in(a) out(b)'), { inlets: [{ name: 'a' }], outlets: [{ name: 'b' }] });
		assert.deepStrictEqual(parsePortLine('-- opx in(a) out(b)'), { inlets: [{ name: 'a' }], outlets: [{ name: 'b' }] });
		assert.deepStrictEqual(parsePortLine('/* opx in(a) out(b) */'), { inlets: [{ name: 'a' }], outlets: [{ name: 'b' }] });
	});

	test('returns undefined when the pattern is absent or invalid', () => {
		assert.strictEqual(parsePortLine('// just a comment'), undefined);
		assert.strictEqual(parsePortLine('// opx in(: number) out(a)'), undefined);
		assert.strictEqual(parsePortLine('// opx in(a: ) out(b)'), undefined);
	});

	test('round trips through format', () => {
		const line = { inlets: [{ name: 'a', type: 'number' }, { name: 'b' }], outlets: [{ name: 'c' }] };
		assert.deepStrictEqual(parsePortLine(`// ${formatPortLine(line)}`), line);
		assert.strictEqual(formatPortLine(line), 'opx in(a: number, b) out(c)');
	});
});
