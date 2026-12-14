/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';
import { cordKey, parseCordColours, withCordColour } from '../../../common/graph/cordColours.js';

suite('Opaque - Graph cord colours', () => {

	ensureNoDisposablesAreLeakedInTestSuite();

	test('sets, changes and removes the colour of a cord', () => {
		const key = cordKey('a', 'b', 'x');
		const red = withCordColour({}, key, 'red');
		const blue = withCordColour(red, key, 'blue');
		assert.deepStrictEqual({ red, blue, removed: withCordColour(blue, key, undefined) }, {
			red: { 'a>b x': 'red' },
			blue: { 'a>b x': 'blue' },
			removed: {},
		});
	});

	test('reads saved colours and drops what is not a colour or not saved text', () => {
		const text = JSON.stringify({ 'graph one': { 'a>b x': 'green', 'c>d y': 'pink', 'e>f z': 3 }, 'graph two': 'nonsense' });
		assert.deepStrictEqual({
			saved: parseCordColours(text),
			none: parseCordColours(undefined),
			broken: parseCordColours('{'),
			notAnObject: parseCordColours('5'),
		}, {
			saved: { 'graph one': { 'a>b x': 'green' }, 'graph two': {} },
			none: {},
			broken: {},
			notAnObject: {},
		});
	});
});
