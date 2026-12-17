/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { getActiveWindow } from '../../../../../base/browser/dom.js';
import { Direction as GridDirection } from '../../../../../base/browser/ui/grid/grid.js';
import { Codicon } from '../../../../../base/common/codicons.js';
import { KeyCode, KeyMod } from '../../../../../base/common/keyCodes.js';
import { Disposable } from '../../../../../base/common/lifecycle.js';
import { hasKey, isObject } from '../../../../../base/common/types.js';
import { localize2 } from '../../../../../nls.js';
import { Action2, MenuId, MenuRegistry, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { ICommandService } from '../../../../../platform/commands/common/commands.js';
import { ContextKeyExpr } from '../../../../../platform/contextkey/common/contextkey.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { KeybindingWeight } from '../../../../../platform/keybinding/common/keybindingsRegistry.js';
import { ICreateTerminalOptions, ITerminalConfigurationService, ITerminalGroupService, ITerminalInstance, ITerminalService, Direction, terminalEditorId } from '../../../terminal/browser/terminal.js';
import { getCwdForSplit } from '../../../terminal/browser/terminalActions.js';
import { TerminalContextMenuGroup } from '../../../terminal/browser/terminalMenus.js';
import { TerminalContextKeys } from '../../../terminal/common/terminalContextKey.js';
import { DEFAULT_COMMANDS_TO_SKIP_SHELL, TerminalCommandId } from '../../../terminal/common/terminal.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { ActiveEditorContext } from '../../../../common/contextkeys.js';
import type { TerminalTiles } from './terminalTiles.js';
import { ITerminalTilesService } from './terminalTilesService.js';

/** How many characters a resize moves, as in VS Code's own resize of terminal panes. */
const resizeCellCount = 4;

/** The keys work in the terminal of the panel only. The terminal editor keeps the keys of the opaque-terminal extension. */
const inPanelTerminal = ContextKeyExpr.and(TerminalContextKeys.focus, TerminalContextKeys.editorFocus.negate());
const keybindingWeight = KeybindingWeight.WorkbenchContrib + 1;
const category = localize2('opaqueTerminalCategory', "Opaque");

const directions = [
	{
		name: 'Left', direction: Direction.Left,
		focusTitle: localize2('opaqueTerminalFocusLeft', "Focus Terminal Left"),
		resizeTitle: localize2('opaqueTerminalResizeLeft', "Resize Terminal Left"),
		key: KeyCode.LeftArrow,
	},
	{
		name: 'Right', direction: Direction.Right,
		focusTitle: localize2('opaqueTerminalFocusRight', "Focus Terminal Right"),
		resizeTitle: localize2('opaqueTerminalResizeRight', "Resize Terminal Right"),
		key: KeyCode.RightArrow,
	},
	{
		name: 'Up', direction: Direction.Up,
		focusTitle: localize2('opaqueTerminalFocusAbove', "Focus Terminal Above"),
		resizeTitle: localize2('opaqueTerminalResizeUp', "Resize Terminal Up"),
		key: KeyCode.UpArrow,
	},
	{
		name: 'Down', direction: Direction.Down,
		focusTitle: localize2('opaqueTerminalFocusBelow', "Focus Terminal Below"),
		resizeTitle: localize2('opaqueTerminalResizeDown', "Resize Terminal Down"),
		key: KeyCode.DownArrow,
	},
];

const splitRightTitle = localize2('opaqueTerminalSplitRight', "Split Terminal Right");
const splitDownTitle = localize2('opaqueTerminalSplitDown', "Split Terminal Down");
const toggleZoomTitle = localize2('opaqueTerminalToggleZoom', "Toggle Terminal Zoom");

function isProfile(value: object): boolean {
	return hasKey(value, { profileName: true });
}

/**
 * Splits the active terminal of the panel to one side. Without an active terminal in the panel, VS Code's own split
 * runs, so a terminal in the editor still splits as before.
 */
async function splitActive(accessor: ServicesAccessor, gridDirection: GridDirection, args: unknown): Promise<void> {
	// The accessor works only until the first await, so every service is taken here.
	const groupService = accessor.get(ITerminalGroupService);
	const terminalService = accessor.get(ITerminalService);
	const commandService = accessor.get(ICommandService);
	const tilesService = accessor.get(ITerminalTilesService);
	const workspaceFolders = accessor.get(IWorkspaceContextService).getWorkspace().folders;
	const configurationService = accessor.get(ITerminalConfigurationService);
	const active = groupService.activeInstance;
	if (!active) {
		await commandService.executeCommand(TerminalCommandId.Split, args);
		return;
	}

	// The same options as VS Code's Split action: a profile or creation options passed in as the argument.
	const optionsOrProfile = isObject(args) ? args : undefined;
	const options: ICreateTerminalOptions | undefined = optionsOrProfile && isProfile(optionsOrProfile)
		? { config: optionsOrProfile as ICreateTerminalOptions['config'] }
		: optionsOrProfile;
	const cwd = await getCwdForSplit(active, workspaceFolders, commandService, configurationService);
	if (cwd === undefined) {
		return;
	}

	const placement = tilesService.placeNext({ beside: active, direction: gridDirection });
	try {
		const instance = await terminalService.createTerminal({ location: { parentTerminal: active }, config: options?.config, cwd });
		await terminalService.focusInstance(instance);
	} finally {
		placement.dispose();
	}
}

function registerSplit(id: string, title: typeof splitRightTitle, gridDirection: GridDirection, key: KeyCode, icon?: typeof Codicon.splitVertical): void {
	registerAction2(class extends Action2 {
		constructor() {
			super({
				id,
				title,
				category,
				icon,
				precondition: ContextKeyExpr.or(TerminalContextKeys.processSupported, TerminalContextKeys.webExtensionContributedProfile),
				// The opaque-terminal extension has a command of the same title for a terminal editor, so the palette shows only one of them.
				menu: { id: MenuId.CommandPalette, when: ActiveEditorContext.notEqualsTo(terminalEditorId) },
				keybinding: {
					primary: KeyMod.CtrlCmd | KeyMod.Shift | key,
					weight: keybindingWeight,
					when: inPanelTerminal
				},
			});
		}
		run(accessor: ServicesAccessor, args?: unknown): Promise<void> {
			return splitActive(accessor, gridDirection, args);
		}
	});
}

registerSplit('opaque.terminal.splitRight', splitRightTitle, GridDirection.Right, KeyCode.KeyD);
registerSplit('opaque.terminal.splitDown', splitDownTitle, GridDirection.Down, KeyCode.KeyE, Codicon.splitVertical);

/** The tiles of the group of the active terminal, with the active terminal. */
function activeTiles(accessor: ServicesAccessor): { instance: ITerminalInstance; tiles: TerminalTiles } | undefined {
	const instance = accessor.get(ITerminalGroupService).activeInstance;
	const tiles = instance && accessor.get(ITerminalTilesService).tilesOf(instance);
	return instance && tiles ? { instance, tiles } : undefined;
}

for (const entry of directions) {
	registerAction2(class extends Action2 {
		constructor() {
			super({
				id: `opaque.terminal.focus${entry.name}`,
				title: entry.focusTitle,
				category,
				f1: true,
				keybinding: {
					primary: KeyMod.CtrlCmd | KeyMod.Alt | entry.key,
					weight: keybindingWeight,
					when: inPanelTerminal
				},
			});
		}
		async run(accessor: ServicesAccessor): Promise<void> {
			const active = activeTiles(accessor);
			const target = active?.tiles.neighbour(active.instance, entry.direction);
			if (target) {
				accessor.get(ITerminalGroupService).setActiveInstance(target);
				await accessor.get(ITerminalService).focusInstance(target);
			}
		}
	});

	registerAction2(class extends Action2 {
		constructor() {
			super({
				id: `opaque.terminal.resize${entry.name}`,
				title: entry.resizeTitle,
				category,
				f1: true,
				keybinding: {
					primary: KeyMod.CtrlCmd | KeyMod.Alt | KeyMod.Shift | entry.key,
					weight: keybindingWeight,
					when: inPanelTerminal
				},
			});
		}
		run(accessor: ServicesAccessor): void {
			const groupService = accessor.get(ITerminalGroupService);
			const active = activeTiles(accessor);
			if (!active) {
				return;
			}
			// The same size as TerminalGroup.resizePane: 4 characters.
			const font = accessor.get(ITerminalConfigurationService).getFont(getActiveWindow());
			const isHorizontal = entry.direction === Direction.Left || entry.direction === Direction.Right;
			const charSize = isHorizontal ? font.charWidth : font.charHeight;
			if (charSize && active.tiles.resize(active.instance, entry.direction, charSize * resizeCellCount)) {
				return;
			}
			// No neighbour on that axis: the group is in a part of the window, which VS Code resizes.
			groupService.activeGroup?.resizePane(entry.direction);
		}
	});
}

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'opaque.terminal.toggleZoom',
			title: toggleZoomTitle,
			category,
			f1: true,
			keybinding: {
				primary: KeyMod.CtrlCmd | KeyMod.Shift | KeyCode.Enter,
				weight: keybindingWeight,
				when: inPanelTerminal
			},
		});
	}
	run(accessor: ServicesAccessor): void {
		const active = activeTiles(accessor);
		active?.tiles.toggleZoom(active.instance);
	}
});

// A terminal sends every key to its shell unless the key's command is in this list, so without it Ctrl+Alt+arrows and
// Ctrl+Shift+Enter never reach these commands. VS Code offers no way to add to the list, and a default for the setting
// `terminal.integrated.commandsToSkipShell` would replace the opaque-agents extension's default (array defaults are not merged).
DEFAULT_COMMANDS_TO_SKIP_SHELL.push(
	'opaque.terminal.splitRight',
	'opaque.terminal.splitDown',
	'opaque.terminal.toggleZoom',
	...directions.flatMap(entry => [`opaque.terminal.focus${entry.name}`, `opaque.terminal.resize${entry.name}`]),
);

// Split Down and Toggle Zoom next to Split in the menu of a terminal; Split Down also as an icon after VS Code's Split icon.
MenuRegistry.appendMenuItems([
	{
		id: MenuId.TerminalInstanceContext,
		item: { command: { id: 'opaque.terminal.splitDown', title: splitDownTitle }, group: TerminalContextMenuGroup.Create, order: 2 }
	},
	{
		id: MenuId.TerminalInstanceContext,
		item: { command: { id: 'opaque.terminal.toggleZoom', title: toggleZoomTitle }, group: TerminalContextMenuGroup.Create, order: 3 }
	},
	{
		id: MenuId.ViewTitle,
		item: {
			command: { id: 'opaque.terminal.splitDown', title: splitDownTitle, icon: Codicon.splitVertical },
			group: 'navigation',
			order: 3,
			when: TerminalContextKeys.shouldShowViewInlineActions
		}
	},
]);

/** Leaves the zoom when the active terminal is one that the zoom hides. */
class TerminalZoomExit extends Disposable implements IWorkbenchContribution {
	static readonly ID = 'workbench.contrib.opaqueTerminalZoomExit';

	constructor(
		@ITerminalGroupService groupService: ITerminalGroupService,
		@ITerminalTilesService tilesService: ITerminalTilesService,
	) {
		super();
		this._register(groupService.onDidChangeActiveInstance(instance => {
			const tiles = instance && tilesService.tilesOf(instance);
			if (instance && tiles?.isHiddenByZoom(instance)) {
				tiles.exitZoom();
			}
		}));
	}
}

registerWorkbenchContribution2(TerminalZoomExit.ID, TerminalZoomExit, WorkbenchPhase.AfterRestored);
