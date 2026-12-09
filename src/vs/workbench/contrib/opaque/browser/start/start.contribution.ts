/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { localize, localize2 } from '../../../../../nls.js';
import { Action2, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../../platform/configuration/common/configurationRegistry.js';
import { SyncDescriptor } from '../../../../../platform/instantiation/common/descriptors.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { IWorkspaceContextService, WorkbenchState } from '../../../../../platform/workspace/common/workspace.js';
import { EditorPaneDescriptor, IEditorPaneRegistry } from '../../../../browser/editor.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { EditorExtensions, IEditorFactoryRegistry } from '../../../../common/editor.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { StartEditor } from './startEditor.js';
import { StartEditorInput, StartEditorInputSerializer } from './startEditorInput.js';

Registry.as<IEditorPaneRegistry>(EditorExtensions.EditorPane).registerEditorPane(
	EditorPaneDescriptor.create(
		StartEditor,
		StartEditor.ID,
		localize('opaqueStart.editorPane', "Start")
	),
	[
		new SyncDescriptor(StartEditorInput)
	]
);

Registry.as<IEditorFactoryRegistry>(EditorExtensions.EditorFactory).registerEditorSerializer(StartEditorInput.ID, StartEditorInputSerializer);

// The start page replaces VS Code's onboarding and Welcome page.
Registry.as<IConfigurationRegistry>(ConfigurationExtensions.Configuration).registerDefaultConfigurations([{
	overrides: {
		'workbench.welcomePage.experimentalOnboarding': false,
		'workbench.startupEditor': 'none',
	}
}]);

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'opaque.start.show',
			title: localize2('opaqueStart.show', "Show Start Page"),
			category: localize2('opaqueStart.category', "OPX"),
			f1: true,
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		await accessor.get(IEditorService).openEditor(new StartEditorInput(), { pinned: true });
	}
});

/**
 * Opens the start page in an empty window that has no editors.
 */
class StartEditorOpenContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.opaqueStartEditorOpen';

	constructor(
		@IWorkspaceContextService workspaceContextService: IWorkspaceContextService,
		@IEditorService editorService: IEditorService,
	) {
		super();

		if (workspaceContextService.getWorkbenchState() === WorkbenchState.EMPTY && editorService.editors.length === 0) {
			editorService.openEditor(new StartEditorInput(), { pinned: true });
		}
	}
}

registerWorkbenchContribution2(StartEditorOpenContribution.ID, StartEditorOpenContribution, WorkbenchPhase.AfterRestored);
