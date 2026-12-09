/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { DisposableStore } from '../../../../../../base/common/lifecycle.js';
import { URI } from '../../../../../../base/common/uri.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';
import { StartEditorInput, StartEditorInputSerializer } from '../../../browser/start/startEditorInput.js';

suite('Opaque - StartEditorInput', () => {
	const store = ensureNoDisposablesAreLeakedInTestSuite();

	test('serializer round trip', () => {
		const disposables = store.add(new DisposableStore());
		const input = disposables.add(new StartEditorInput());

		const serializer = new StartEditorInputSerializer();
		const serialized = serializer.serialize(input);
		const restored = disposables.add(serializer.deserialize());

		assert.deepStrictEqual({
			canSerialize: serializer.canSerialize(input),
			serialized,
			restoredTypeId: restored.typeId,
			restoredName: restored.getName(),
			restoredResource: restored.resource,
		}, {
			canSerialize: true,
			serialized: '{}',
			restoredTypeId: StartEditorInput.ID,
			restoredName: 'Start',
			restoredResource: undefined,
		});
	});

	test('matches any start input and nothing else', () => {
		const disposables = store.add(new DisposableStore());
		const input = disposables.add(new StartEditorInput());
		const other = disposables.add(new StartEditorInput());

		assert.deepStrictEqual({
			matchesSelf: input.matches(input),
			matchesOther: input.matches(other),
			matchesUntypedResource: input.matches({ resource: URI.file('/src/main.ts') }),
		}, {
			matchesSelf: true,
			matchesOther: true,
			matchesUntypedResource: false,
		});
	});
});
