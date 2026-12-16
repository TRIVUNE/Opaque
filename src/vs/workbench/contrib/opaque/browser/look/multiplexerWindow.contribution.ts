/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { IContextKeyService } from '../../../../../platform/contextkey/common/contextkey.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { IWorkbenchLayoutService } from '../../../../services/layout/browser/layoutService.js';

// The Multiplexer window has to look like itself from its first frame. The extension that owns it starts after the
// window is drawn, so it showed the folder view for a second and a half. This runs before the window is laid out.

/** The workspace file that extensions/opaque-agents writes for that window. */
const workspaceFile = '/opaque.opaque-agents/agents.code-workspace';

/**
 * Private parts of the layout, which has no public way to decide its first shape. If VS Code renames them, this does
 * nothing and the extension closes the side bar a moment later, as before.
 */
interface LayoutBeforeItIsDrawn {
	readonly stateModel?: { readonly stateCache?: Map<string, unknown> };
	readonly state?: { readonly initialization?: { readonly views?: { readonly containerToRestore?: { sideBar?: string } } } };
}

class MultiplexerWindowContribution implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.opaqueMultiplexerWindow';

	constructor(
		@IWorkspaceContextService contextService: IWorkspaceContextService,
		@IWorkbenchLayoutService layoutService: IWorkbenchLayoutService,
		@IContextKeyService contextKeyService: IContextKeyService,
	) {
		if (!contextService.getWorkspace().configuration?.path.toLowerCase().endsWith(workspaceFile)) {
			return;
		}
		// The title bar's switch shows this window's side at once.
		contextKeyService.createKey('opaqueAgents.isAgentsWindow', true);
		const layout = layoutService as unknown as LayoutBeforeItIsDrawn;
		const containerToRestore = layout.state?.initialization?.views?.containerToRestore;
		if (layout.stateModel?.stateCache && containerToRestore) {
			layout.stateModel.stateCache.set('sideBar.hidden', true);
			containerToRestore.sideBar = undefined;
		}
	}
}

registerWorkbenchContribution2(MultiplexerWindowContribution.ID, MultiplexerWindowContribution, WorkbenchPhase.BlockStartup);
