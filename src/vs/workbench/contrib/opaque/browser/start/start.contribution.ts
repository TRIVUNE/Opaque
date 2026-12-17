/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { localize, localize2 } from '../../../../../nls.js';
import { Action2, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../../platform/configuration/common/configurationRegistry.js';
import { SyncDescriptor } from '../../../../../platform/instantiation/common/descriptors.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { EditorPaneDescriptor, IEditorPaneRegistry } from '../../../../browser/editor.js';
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

// No Welcome page: an empty window shows VS Code's own view (the faint Opaque mark and the shortcut list); the start page
// opens from the command "Show Start Page". VS Code's first-launch onboarding (sign-in, theme, keymap) stays.
Registry.as<IConfigurationRegistry>(ConfigurationExtensions.Configuration).registerDefaultConfigurations([{
	overrides: {
		'workbench.startupEditor': 'none',
	}
}]);

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'opaque.start.show',
			title: localize2('opaqueStart.show', "Show Start Page"),
			category: localize2('opaqueStart.category', "Opaque"),
			f1: true,
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		await accessor.get(IEditorService).openEditor(new StartEditorInput(), { pinned: true });
	}
});
