/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { formatPortLine, parsePortInput, parsePortLine } from '../../../common/graph/ports.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';

suite('Opaque - Port line', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('parses names with and without types', () => {
		assert.deepStrictEqual(parsePortLine('// opaque in(a: number, b) out(c: string)'), {
			inlets: [{ name: 'a', type: 'number' }, { name: 'b' }],
			outlets: [{ name: 'c', type: 'string' }],
		});
	});

	test('still reads the older word opx', () => {
		assert.deepStrictEqual(parsePortLine('// opx in(a) out(b)'), parsePortLine('// opaque in(a) out(b)'));
	});

	test('parses empty lists', () => {
		assert.deepStrictEqual(parsePortLine('# opaque in() out()'), {
			inlets: [],
			outlets: [],
		});
	});

	test('splits generic types at top-level commas only', () => {
		assert.deepStrictEqual(parsePortLine('// opaque in(a: Map<string, number>, b: Array<[number, string]>) out(c)'), {
			inlets: [{ name: 'a', type: 'Map<string, number>' }, { name: 'b', type: 'Array<[number, string]>' }],
			outlets: [{ name: 'c' }],
		});
	});

	test('accepts different comment marks', () => {
		assert.deepStrictEqual(parsePortLine('# opaque in(a) out(b)'), { inlets: [{ name: 'a' }], outlets: [{ name: 'b' }] });
		assert.deepStrictEqual(parsePortLine('-- opaque in(a) out(b)'), { inlets: [{ name: 'a' }], outlets: [{ name: 'b' }] });
		assert.deepStrictEqual(parsePortLine('/* opaque in(a) out(b) */'), { inlets: [{ name: 'a' }], outlets: [{ name: 'b' }] });
	});

	test('returns undefined when the pattern is absent or invalid', () => {
		assert.strictEqual(parsePortLine('// just a comment'), undefined);
		assert.strictEqual(parsePortLine('// opaque in(: number) out(a)'), undefined);
		assert.strictEqual(parsePortLine('// opaque in(a: ) out(b)'), undefined);
	});

	test('reads typed ports only when the whole text fits and every name is an identifier', () => {
		assert.deepStrictEqual([
			parsePortInput(' in(a: number, b) out(c) '),
			parsePortInput('in(a b) out(c)'),
			parsePortInput('in(a) out(c) junk'),
			parsePortInput('in(a) out(1c)'),
		], [
			{ line: { inlets: [{ name: 'a', type: 'number' }, { name: 'b' }], outlets: [{ name: 'c' }] } },
			{ error: 'name', name: 'a b' },
			{ error: 'shape' },
			{ error: 'name', name: '1c' },
		]);
	});

	test('round trips through format', () => {
		const line = { inlets: [{ name: 'a', type: 'number' }, { name: 'b' }], outlets: [{ name: 'c' }] };
		assert.deepStrictEqual(parsePortLine(`// ${formatPortLine(line)}`), line);
		assert.strictEqual(formatPortLine(line), 'opaque in(a: number, b) out(c)');
	});
});
