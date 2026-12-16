/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { Codicon } from '../../../../../base/common/codicons.js';
import { Disposable } from '../../../../../base/common/lifecycle.js';
import { ThemeIcon } from '../../../../../base/common/themables.js';
import { localize2 } from '../../../../../nls.js';
import { IActionViewItemService } from '../../../../../platform/actions/browser/actionViewItemService.js';
import { MenuEntryActionViewItem } from '../../../../../platform/actions/browser/menuEntryActionViewItem.js';
import { Action2, MenuId, MenuItemAction, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { ICommandService } from '../../../../../platform/commands/common/commands.js';
import { ContextKeyExpr, ContextKeyExpression, IContextKeyService } from '../../../../../platform/contextkey/common/contextkey.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';

// The switch "Code | Multiplexer" at the right of the title bar, the same in both windows. It is two commands drawn as
// one control: the side that is on is the window you are in (the context key is set by extensions/opaque-agents in the
// Multiplexer window). Pressing the side that is on does nothing.

const isMultiplexerWindow = 'opaqueAgents.isAgentsWindow';
const openCodeId = 'opaque.window.openCode';
const openMultiplexerId = 'opaque.window.openMultiplexer';

/** An action of the switch: runs `command` unless its side is already on. */
function registerSide(id: string, title: ReturnType<typeof localize2>, command: string, on: ContextKeyExpression, order: number): void {
	registerAction2(class extends Action2 {
		constructor() {
			super({
				id,
				title,
				f1: false,
				toggled: on,
				menu: { id: MenuId.TitleBar, group: 'navigation', order }
			});
		}

		run(accessor: ServicesAccessor): Promise<unknown> | void {
			if (accessor.get(IContextKeyService).contextMatchesRules(on)) {
				return;
			}
			return accessor.get(ICommandService).executeCommand(command);
		}
	});
}

registerSide(openCodeId, localize2('opaque.window.code', "Code"), 'opaqueAgents.openIde', ContextKeyExpr.not(isMultiplexerWindow), 1000);
registerSide(openMultiplexerId, localize2('opaque.window.multiplexer', "Multiplexer"), 'opaqueAgents.openWindow', ContextKeyExpr.has(isMultiplexerWindow), 1001);

// A menu item that has an icon is drawn as the icon alone, and one without an icon as the text alone. The switch shows
// both, so it keeps the text-only item and adds the icon element before the label.
const sides: ReadonlyArray<readonly [id: string, icon: ThemeIcon, className: string]> = [
	[openCodeId, Codicon.code, 'first'],
	[openMultiplexerId, Codicon.terminal, 'last'],
];

class WindowSwitchContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.opaqueWindowSwitch';

	constructor(@IActionViewItemService actionViewItemService: IActionViewItemService) {
		super();
		for (const [id, icon, className] of sides) {
			this._register(actionViewItemService.register(MenuId.TitleBar, id, (action, _options, instantiationService) => {
				if (!(action instanceof MenuItemAction)) {
					return undefined;
				}
				return instantiationService.createInstance(class extends MenuEntryActionViewItem {
					override render(container: HTMLElement): void {
						super.render(container);
						container.classList.add('opaque-window-switch', className);
						const mark = document.createElement('span');
						mark.className = ThemeIcon.asClassName(icon);
						this.label?.before(mark);
					}
				}, action, undefined);
			}));
		}
	}
}

registerWorkbenchContribution2(WindowSwitchContribution.ID, WindowSwitchContribution, WorkbenchPhase.BlockRestore);
