/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { $, append } from '../../../../../base/browser/dom.js';
import { BaseActionViewItem, type IBaseActionViewItemOptions } from '../../../../../base/browser/ui/actionbar/actionViewItems.js';
import type { IAction } from '../../../../../base/common/actions.js';
import { localize } from '../../../../../nls.js';

/** The switch in the title bar of both windows: "Agents | IDE", with the window you are in marked. */
export class WindowSwitch extends BaseActionViewItem {
	constructor(
		action: IAction,
		options: IBaseActionViewItemOptions,
		private readonly isAgentsWindow: boolean,
	) {
		super(undefined, action, options);
	}

	override render(container: HTMLElement): void {
		super.render(container);
		container.classList.add('opaque-window-switch');
		container.setAttribute('role', 'button');
		const segments: readonly (readonly [string, boolean])[] = [
			[localize('opaqueAgents.agents', "Agents"), this.isAgentsWindow],
			[localize('opaqueAgents.ide', "IDE"), !this.isAgentsWindow],
		];
		for (const [label, isHere] of segments) {
			append(container, $('span.segment', undefined, label)).classList.toggle('here', isHere);
		}
	}

	protected override getTooltip(): string {
		return this.isAgentsWindow
			? localize('opaqueAgents.toIde', "Switch to the IDE (Ctrl+Alt+A)")
			: localize('opaqueAgents.toAgents', "Switch to Agents (Ctrl+Alt+A)");
	}
}
