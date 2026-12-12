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

		const input = disposables.add(instantiationService.createInstance(GraphEditorInput, resource, 'function'));
		const sameResource = disposables.add(instantiationService.createInstance(GraphEditorInput, URI.file('/src/main.ts'), 'function'));
		const otherResource = disposables.add(instantiationService.createInstance(GraphEditorInput, URI.file('/src/other.ts'), 'function'));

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

	test('level decides matches, name and the reading of old saved data', () => {
		const disposables = store.add(new DisposableStore());
		const instantiationService = workbenchInstantiationService(undefined, disposables);
		const resource = URI.file('/src/main.ts');
		const functionInput = disposables.add(instantiationService.createInstance(GraphEditorInput, resource, 'function'));
		const fileInput = disposables.add(instantiationService.createInstance(GraphEditorInput, resource, 'file'));
		const serializer = new GraphEditorInputSerializer();
		const oldWorkspace = disposables.add(serializer.deserialize(instantiationService, JSON.stringify({ resource: resource.toJSON(), isWorkspace: true })));
		const oldFile = disposables.add(serializer.deserialize(instantiationService, JSON.stringify({ resource: resource.toJSON() })));
		const restoredFile = disposables.add(serializer.deserialize(instantiationService, serializer.serialize(fileInput)!));

		assert.deepStrictEqual({
			sameLevelMatches: functionInput.matches(disposables.add(instantiationService.createInstance(GraphEditorInput, resource, 'function'))),
			otherLevelMatches: functionInput.matches(fileInput),
			fileName: fileInput.getName(),
			oldWorkspace: oldWorkspace.level,
			oldFile: oldFile.level,
			restoredFile: restoredFile.level,
		}, { sameLevelMatches: true, otherLevelMatches: false, fileName: 'main.ts (File Graph)', oldWorkspace: 'repository', oldFile: 'function', restoredFile: 'file' });
	});

	test('is unsaved while its file is, and saves the file', async () => {
		const disposables = store.add(new DisposableStore());
		const instantiationService = workbenchInstantiationService(undefined, disposables);
		const accessor = instantiationService.createInstance(TestServiceAccessor);
		disposables.add(toDisposable(() => (accessor.textFileService.files as TextFileEditorModelManager).dispose()));
		const resource = URI.file('/src/main.ts');
		const input = disposables.add(instantiationService.createInstance(GraphEditorInput, resource, 'function'));
		let dirtyEvents = 0;
		disposables.add(input.onDidChangeDirty(() => dirtyEvents++));

		const model = disposables.add(await accessor.textFileService.files.resolve(resource));
		model.textEditorModel?.setValue('changed');
		const dirtyAfterEdit = input.isDirty();
		const saved = await input.save(0);

		assert.deepStrictEqual({ dirtyAfterEdit, savedIsInput: saved === input, dirtyAfterSave: input.isDirty(), dirtyEvents }, { dirtyAfterEdit: true, savedIsInput: true, dirtyAfterSave: false, dirtyEvents: 2 });
	});
});
