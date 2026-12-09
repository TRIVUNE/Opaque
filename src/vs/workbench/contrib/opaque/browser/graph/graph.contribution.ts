/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { localize } from '../../../../../nls.js';
import { SyncDescriptor } from '../../../../../platform/instantiation/common/descriptors.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { EditorPaneDescriptor, IEditorPaneRegistry } from '../../../../browser/editor.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { EditorExtensions, IEditorFactoryRegistry } from '../../../../common/editor.js';
import { IEditorResolverService, RegisteredEditorPriority } from '../../../../services/editor/common/editorResolverService.js';
import { GraphEditor } from './graphEditor.js';
import { GraphEditorInput, GraphEditorInputSerializer } from './graphEditorInput.js';

Registry.as<IEditorPaneRegistry>(EditorExtensions.EditorPane).registerEditorPane(
	EditorPaneDescriptor.create(
		GraphEditor,
		GraphEditor.ID,
		localize('opaqueGraph.editorPane', "Graph")
	),
	[
		new SyncDescriptor(GraphEditorInput)
	]
);

Registry.as<IEditorFactoryRegistry>(EditorExtensions.EditorFactory).registerEditorSerializer(GraphEditorInput.ID, GraphEditorInputSerializer);

/**
 * Lets any file be reopened as a graph ("Reopen Editor With..."), never as the default editor.
 */
class GraphEditorResolverContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.opaqueGraphEditorResolver';

	constructor(
		@IEditorResolverService editorResolverService: IEditorResolverService,
		@IInstantiationService instantiationService: IInstantiationService,
	) {
		super();

		this._register(editorResolverService.registerEditor(
			'*',
			{
				id: GraphEditorInput.EDITOR_ID,
				label: localize('opaqueGraph.displayName', "Graph"),
				priority: RegisteredEditorPriority.option,
			},
			{},
			{
				createEditorInput: ({ resource }) => ({ editor: instantiationService.createInstance(GraphEditorInput, resource) }),
			}
		));
	}
}

registerWorkbenchContribution2(GraphEditorResolverContribution.ID, GraphEditorResolverContribution, WorkbenchPhase.BlockStartup);
