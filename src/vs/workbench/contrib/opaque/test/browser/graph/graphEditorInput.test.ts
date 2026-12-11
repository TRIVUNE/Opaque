/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { DisposableStore, toDisposable } from '../../../../../../base/common/lifecycle.js';
import { URI } from '../../../../../../base/common/uri.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';
import { TextFileEditorModelManager } from '../../../../../services/textfile/common/textFileEditorModelManager.js';
import { TestServiceAccessor, workbenchInstantiationService } from '../../../../../test/browser/workbenchTestServices.js';
import { GraphEditorInput, GraphEditorInputSerializer } from '../../../browser/graph/graphEditorInput.js';

suite('Opaque - GraphEditorInput', () => {
	const store = ensureNoDisposablesAreLeakedInTestSuite();

	test('serializer round trip and matches', () => {
		const disposables = store.add(new DisposableStore());
		const instantiationService = workbenchInstantiationService(undefined, disposables);
		const resource = URI.file('/src/main.ts');

		const input = disposables.add(instantiationService.createInstance(GraphEditorInput, resource, false));
		const sameResource = disposables.add(instantiationService.createInstance(GraphEditorInput, URI.file('/src/main.ts'), false));
		const otherResource = disposables.add(instantiationService.createInstance(GraphEditorInput, URI.file('/src/other.ts'), false));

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

	test('is unsaved while its file is, and saves the file', async () => {
		const disposables = store.add(new DisposableStore());
		const instantiationService = workbenchInstantiationService(undefined, disposables);
		const accessor = instantiationService.createInstance(TestServiceAccessor);
		disposables.add(toDisposable(() => (accessor.textFileService.files as TextFileEditorModelManager).dispose()));
		const resource = URI.file('/src/main.ts');
		const input = disposables.add(instantiationService.createInstance(GraphEditorInput, resource, false));
		let dirtyEvents = 0;
		disposables.add(input.onDidChangeDirty(() => dirtyEvents++));

		const model = disposables.add(await accessor.textFileService.files.resolve(resource));
		model.textEditorModel?.setValue('changed');
		const dirtyAfterEdit = input.isDirty();
		const saved = await input.save(0);

		assert.deepStrictEqual({ dirtyAfterEdit, savedIsInput: saved === input, dirtyAfterSave: input.isDirty(), dirtyEvents }, { dirtyAfterEdit: true, savedIsInput: true, dirtyAfterSave: false, dirtyEvents: 2 });
	});
});
