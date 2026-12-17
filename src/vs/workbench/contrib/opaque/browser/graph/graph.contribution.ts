/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { Codicon } from '../../../../../base/common/codicons.js';
import { KeyCode, KeyMod } from '../../../../../base/common/keyCodes.js';
import { Disposable } from '../../../../../base/common/lifecycle.js';
import { Schemas } from '../../../../../base/common/network.js';
import { URI } from '../../../../../base/common/uri.js';
import { isCodeEditor } from '../../../../../editor/browser/editorBrowser.js';
import { RedoCommand, UndoCommand } from '../../../../../editor/browser/editorExtensions.js';
import { EditorContextKeys } from '../../../../../editor/common/editorContextKeys.js';
import { localize, localize2 } from '../../../../../nls.js';
import { Action2, MenuId, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { ICommandService } from '../../../../../platform/commands/common/commands.js';
import { Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../../platform/configuration/common/configurationRegistry.js';
import { ContextKeyExpr } from '../../../../../platform/contextkey/common/contextkey.js';
import { SyncDescriptor } from '../../../../../platform/instantiation/common/descriptors.js';
import { IInstantiationService, ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { KeybindingWeight } from '../../../../../platform/keybinding/common/keybindingsRegistry.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { IUndoRedoService } from '../../../../../platform/undoRedo/common/undoRedo.js';
import { EditorPaneDescriptor, IEditorPaneRegistry } from '../../../../browser/editor.js';
import { REOPEN_ACTIVE_EDITOR_WITH_COMMAND_ID } from '../../../../browser/parts/editor/editorCommands.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { ActiveEditorContext, EditorAreaFocusContext, ResourceContextKey } from '../../../../common/contextkeys.js';
import { ExplorerFolderContext, VIEW_ID as EXPLORER_VIEW_ID } from '../../../files/common/files.js';
import { DEFAULT_EDITOR_ASSOCIATION, EditorExtensions, IEditorFactoryRegistry } from '../../../../common/editor.js';
import { IEditorResolverService, RegisteredEditorPriority } from '../../../../services/editor/common/editorResolverService.js';
import { IEditorService, SIDE_GROUP } from '../../../../services/editor/common/editorService.js';
import { GraphEditor, IGraphEditorOptions } from './graphEditor.js';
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
				// An untyped open names the level in its options (the graph's own level changes do); any other open is a function graph.
				createEditorInput: ({ resource, options }) => ({ editor: instantiationService.createInstance(GraphEditorInput, resource, (options as IGraphEditorOptions | undefined)?.level ?? 'function') }),
			}
		));
	}
}

registerWorkbenchContribution2(GraphEditorResolverContribution.ID, GraphEditorResolverContribution, WorkbenchPhase.BlockStartup);

const category = localize2('opaqueGraph.category', "Opaque");

/**
 * Swaps the active text editor for the graph of the same file in place, at the cursor, and the graph back for the text.
 */
class ToggleGraphViewAction extends Action2 {

	constructor() {
		super({
			id: 'opaqueGraph.toggle',
			title: localize2('opaqueGraph.toggle', "Toggle Graph View"),
			category,
			icon: Codicon.typeHierarchy,
			f1: true,
			keybinding: {
				weight: KeybindingWeight.WorkbenchContrib,
				primary: KeyMod.CtrlCmd | KeyMod.Alt | KeyCode.KeyG,
				when: ContextKeyExpr.or(EditorContextKeys.editorTextFocus, ContextKeyExpr.and(ActiveEditorContext.isEqualTo(GraphEditor.ID), EditorAreaFocusContext)),
			},
			menu: {
				id: MenuId.EditorTitle,
				group: 'navigation',
				when: ResourceContextKey.Scheme.isEqualTo(Schemas.file),
			},
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const editorService = accessor.get(IEditorService);
		const commandService = accessor.get(ICommandService);
		// Reopening carries the text editor's selection in the options; the graph shows the function at its start.
		if (editorService.activeEditor instanceof GraphEditorInput) {
			if (editorService.activeEditor.level === 'repository') {
				return; // a folder has no text to swap to
			}
			await commandService.executeCommand(REOPEN_ACTIVE_EDITOR_WITH_COMMAND_ID, DEFAULT_EDITOR_ASSOCIATION.id);
		} else if (isCodeEditor(editorService.activeTextEditorControl)) {
			await commandService.executeCommand(REOPEN_ACTIVE_EDITOR_WITH_COMMAND_ID, GraphEditorInput.EDITOR_ID);
		}
	}
}

/**
 * Opens the graph of the active text editor's file beside it, at the cursor.
 */
class OpenGraphViewToSideAction extends Action2 {

	constructor() {
		super({
			id: 'opaqueGraph.openToSide',
			title: localize2('opaqueGraph.openToSide', "Open Graph View to the Side"),
			category,
			f1: true,
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const editorService = accessor.get(IEditorService);
		const control = editorService.activeTextEditorControl;
		if (!isCodeEditor(control) || !control.hasModel()) {
			return;
		}
		await editorService.openEditor({ resource: control.getModel().uri, options: { override: GraphEditorInput.EDITOR_ID, selection: control.getSelection() } }, SIDE_GROUP);
	}
}

/**
 * Goes one step up in the active graph: closes the last opened box, else shows the parent level (function, file, repository).
 */
class GraphUpAction extends Action2 {

	constructor() {
		super({
			id: 'opaqueGraph.up',
			title: localize2('opaqueGraph.up', "Graph: Up One Level"),
			category,
			f1: true,
			keybinding: {
				weight: KeybindingWeight.WorkbenchContrib,
				primary: KeyMod.Alt | KeyCode.UpArrow,
				// Not inside a code box's text editor: there Alt+Up moves lines.
				when: ContextKeyExpr.and(ActiveEditorContext.isEqualTo(GraphEditor.ID), EditorAreaFocusContext, EditorContextKeys.editorTextFocus.toNegated()),
			},
		});
	}

	run(accessor: ServicesAccessor): void {
		const pane = accessor.get(IEditorService).activeEditorPane;
		if (pane instanceof GraphEditor) {
			pane.up();
		}
	}
}

/**
 * Adds a code box in the active graph editor.
 */
class AddCodeBoxAction extends Action2 {

	constructor() {
		super({
			id: 'opaqueGraph.addCodeBox',
			title: localize2('opaqueGraph.addCodeBox', "Add Code Box"),
			category,
			f1: true,
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const pane = accessor.get(IEditorService).activeEditorPane;
		if (pane instanceof GraphEditor) {
			await pane.addCodeBox();
		}
	}
}

/**
 * Forgets the boxes dragged in the active graph editor and draws its automatic layout again.
 */
class TidyGraphAction extends Action2 {

	constructor() {
		super({
			id: 'opaqueGraph.tidy',
			title: localize2('opaqueGraph.tidy', "Tidy Graph"),
			category,
			f1: true,
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const pane = accessor.get(IEditorService).activeEditorPane;
		if (pane instanceof GraphEditor) {
			pane.tidy();
		}
	}
}

/**
 * Sets the ports of the selected box in the active graph editor.
 */
class SetPortsAction extends Action2 {

	constructor() {
		super({
			id: 'opaqueGraph.setPorts',
			title: localize2('opaqueGraph.setPorts', "Set Ports of Box"),
			category,
			f1: true,
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const pane = accessor.get(IEditorService).activeEditorPane;
		if (pane instanceof GraphEditor) {
			await pane.setPorts();
		}
	}
}

/**
 * Opens the workspace graph of a folder: the folder the Explorer shows, else the first workspace folder.
 */
class ShowWorkspaceGraphAction extends Action2 {

	constructor() {
		super({
			id: 'opaqueGraph.showWorkspace',
			title: localize2('opaqueGraph.showWorkspace', "Show Workspace Graph"),
			category,
			icon: Codicon.typeHierarchy,
			f1: true,
			menu: [{
				id: MenuId.ExplorerContext,
				when: ExplorerFolderContext,
				group: 'navigation',
				order: 100,
			}, {
				id: MenuId.ViewTitle,
				when: ContextKeyExpr.equals('view', EXPLORER_VIEW_ID),
				group: 'navigation',
				order: 100,
			}],
		});
	}

	async run(accessor: ServicesAccessor, folder?: unknown): Promise<void> {
		// The Explorer's title bar passes no folder: show the first workspace folder.
		const folderUri = (URI.isUri(folder) ? folder : undefined) ?? accessor.get(IWorkspaceContextService).getWorkspace().folders[0]?.uri;
		if (!folderUri) {
			return;
		}
		const input = accessor.get(IInstantiationService).createInstance(GraphEditorInput, folderUri, 'repository');
		await accessor.get(IEditorService).openEditor(input);
	}
}

Registry.as<IConfigurationRegistry>(ConfigurationExtensions.Configuration).registerConfiguration({
	id: 'opaqueGraph',
	title: localize('opaqueGraph.configurationTitle', "Graph View"),
	type: 'object',
	properties: {
		'opaqueGraph.cordStyle': {
			type: 'string',
			enum: ['curved', 'straight'],
			enumDescriptions: [
				localize('opaqueGraph.cordStyle.curved', "Cords are curves."),
				localize('opaqueGraph.cordStyle.straight', "Cords are straight lines from outlet to inlet, as in Max."),
			],
			default: 'curved',
			description: localize('opaqueGraph.cordStyle', "How the graph view draws the cords between boxes."),
		},
	},
});

registerAction2(ToggleGraphViewAction);
registerAction2(ShowWorkspaceGraphAction);
registerAction2(OpenGraphViewToSideAction);
registerAction2(GraphUpAction);
registerAction2(AddCodeBoxAction);
registerAction2(SetPortsAction);
registerAction2(TidyGraphAction);

/**
 * Undo and redo in the Graph pane act on its file's text edits, which is where every graph edit lives.
 * Returns false when the active editor is not a graph, so the next implementation runs.
 */
function undoRedoInActiveGraph(accessor: ServicesAccessor, undo: boolean): boolean | Promise<void> {
	const input = accessor.get(IEditorService).activeEditor;
	if (!(input instanceof GraphEditorInput)) {
		return false;
	}
	const undoRedoService = accessor.get(IUndoRedoService);
	return (undo ? undoRedoService.undo(input.resource) : undoRedoService.redo(input.resource)) ?? true;
}

// The same priority custom editors use, below the explorer's and the focused text editor's.
UndoCommand.addImplementation(105, 'opaque-graph', accessor => undoRedoInActiveGraph(accessor, true));
RedoCommand.addImplementation(105, 'opaque-graph', accessor => undoRedoInActiveGraph(accessor, false));
