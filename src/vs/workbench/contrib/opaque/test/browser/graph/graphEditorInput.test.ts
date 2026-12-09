/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { DisposableStore } from '../../../../../../base/common/lifecycle.js';
import { URI } from '../../../../../../base/common/uri.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';
import { workbenchInstantiationService } from '../../../../../test/browser/workbenchTestServices.js';
import { GraphEditorInput, GraphEditorInputSerializer } from '../../../browser/graph/graphEditorInput.js';

suite('Opaque - GraphEditorInput', () => {
	const store = ensureNoDisposablesAreLeakedInTestSuite();

	test('serializer round trip and matches', () => {
		const disposables = store.add(new DisposableStore());
		const instantiationService = workbenchInstantiationService(undefined, disposables);
		const resource = URI.file('/src/main.ts');

		const input = disposables.add(new GraphEditorInput(resource));
		const sameResource = disposables.add(new GraphEditorInput(URI.file('/src/main.ts')));
		const otherResource = disposables.add(new GraphEditorInput(URI.file('/src/other.ts')));

		const serializer = new GraphEditorInputSerializer();
		const serialized = serializer.serialize(input);
		const restored = disposables.add(serializer.deserialize(instantiationService, serialized!));

		assert.deepStrictEqual({
			canSerialize: serializer.canSerialize(input),
			restoredResource: restored.resource.toString(),
			restoredTypeId: restored.typeId,
			name: input.getName(),
			matchesRestored: input.matches(restored),
			matchesSameResource: input.matches(sameResource),
			matchesOtherResource: input.matches(otherResource),
			matchesUntypedGraph: input.matches({ resource, options: { override: GraphEditorInput.EDITOR_ID } }),
			matchesUntypedTextEditor: input.matches({ resource, options: { override: 'default' } }),
		}, {
			canSerialize: true,
			restoredResource: resource.toString(),
			restoredTypeId: GraphEditorInput.ID,
			name: 'main.ts (Graph)',
			matchesRestored: true,
			matchesSameResource: true,
			matchesOtherResource: false,
			matchesUntypedGraph: true,
			matchesUntypedTextEditor: false,
		});
	});
});
