/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { Codicon } from '../../../../../base/common/codicons.js';
import { Disposable } from '../../../../../base/common/lifecycle.js';
import { mainWindow } from '../../../../../base/browser/window.js';
import { ThemeIcon } from '../../../../../base/common/themables.js';
import { localize2 } from '../../../../../nls.js';
import { IActionViewItemService } from '../../../../../platform/actions/browser/actionViewItemService.js';
import { MenuEntryActionViewItem } from '../../../../../platform/actions/browser/menuEntryActionViewItem.js';
import { Action2, MenuId, MenuItemAction, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { IContextKeyService } from '../../../../../platform/contextkey/common/contextkey.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { PanelPositionContext } from '../../../../common/contextkeys.js';
import { IWorkbenchLayoutService, Parts, Position, positionToString } from '../../../../services/layout/browser/layoutService.js';
import { IViewsService } from '../../../../services/views/common/viewsService.js';
import { TERMINAL_VIEW_ID } from '../../../terminal/common/terminal.js';

// The switch "Code | Multiplexer" at the right of the title bar. It swaps the middle of the window and the bottom: in Code
// the editor is in the middle and the panel with the terminals below it; in the Multiplexer the panel is on top, the
// terminals in the middle and the editor below. The mode is where the panel is, which VS Code already saves for each
// project. It is two commands drawn as one control of two icons, with the names as tooltips. Pressing the side that is
// on does nothing. The bottom button follows the mode (`TogglePanelAction`, listed in OPAQUE_CHANGES.md).

const codeId = 'opaque.mode.code';
const multiplexerId = 'opaque.mode.multiplexer';
const panelOnTop = PanelPositionContext.isEqualTo(positionToString(Position.TOP));

/**
 * Swaps the editor and the panel. The middle keeps its height and the bottom stays shown or hidden. VS Code lays out
 * a hidden part with no size, so both are shown while they move.
 */
function switchMode(layoutService: IWorkbenchLayoutService, viewsService: IViewsService, toMultiplexer: boolean): void {
	const bottom = toMultiplexer ? Parts.PANEL_PART : Parts.EDITOR_PART;
	const bottomVisible = layoutService.isVisible(bottom, mainWindow);

	if (layoutService.isPanelMaximized()) {
		layoutService.toggleMaximizedPanel();
	}
	// The panel will be hidden in Code, and a terminal that keeps the focus shows its panel again a moment later
	if (!toMultiplexer && !bottomVisible) {
		layoutService.focusPart(Parts.EDITOR_PART, mainWindow);
	}
	layoutService.setPartHidden(false, Parts.PANEL_PART);

	// Only a panel at the bottom swaps heights with the editor, so a panel on the left or right goes there first
	if (toMultiplexer && layoutService.getPanelPosition() !== Position.BOTTOM) {
		layoutService.setPanelPosition(Position.BOTTOM);
	}

	// The panel and the editor swap places and heights
	layoutService.setPanelPosition(toMultiplexer ? Position.TOP : Position.BOTTOM);

	if (!bottomVisible) {
		if (toMultiplexer) {
			layoutService.toggleMaximizedPanel();
		} else {
			layoutService.setPartHidden(true, Parts.PANEL_PART);
		}
	}
	if (toMultiplexer) {
		void viewsService.openView(TERMINAL_VIEW_ID, false);
	}
}

/** A side of the switch: switches the mode unless its side is already on. */
function registerSide(id: string, title: ReturnType<typeof localize2>, toMultiplexer: boolean, icon: ThemeIcon, order: number): void {
	const on = toMultiplexer ? panelOnTop : panelOnTop.negate();
	registerAction2(class extends Action2 {
		constructor() {
			super({
				id,
				title,
				icon,
				f1: false,
				toggled: on,
				menu: { id: MenuId.TitleBar, group: 'navigation', order }
			});
		}

		run(accessor: ServicesAccessor): void {
			if (accessor.get(IContextKeyService).contextMatchesRules(on)) {
				return;
			}
			switchMode(accessor.get(IWorkbenchLayoutService), accessor.get(IViewsService), toMultiplexer);
		}
	});
}

registerSide(codeId, localize2('opaque.mode.code', "Code"), false, Codicon.code, 1000);
registerSide(multiplexerId, localize2('opaque.mode.multiplexer', "Multiplexer"), true, Codicon.terminal, 1001);

// The classes that draw the two buttons as one control (titleBar.css).
const sides: ReadonlyArray<readonly [id: string, className: string]> = [
	[codeId, 'first'],
	[multiplexerId, 'last'],
];

class WindowSwitchContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.opaqueWindowSwitch';

	constructor(@IActionViewItemService actionViewItemService: IActionViewItemService) {
		super();
		for (const [id, className] of sides) {
			this._register(actionViewItemService.register(MenuId.TitleBar, id, (action, _options, instantiationService) => {
				if (!(action instanceof MenuItemAction)) {
					return undefined;
				}
				return instantiationService.createInstance(class extends MenuEntryActionViewItem {
					override render(container: HTMLElement): void {
						super.render(container);
						container.classList.add('opaque-window-switch', className);
					}
				}, action, undefined);
			}));
		}
	}
}

registerWorkbenchContribution2(WindowSwitchContribution.ID, WindowSwitchContribution, WorkbenchPhase.BlockRestore);
