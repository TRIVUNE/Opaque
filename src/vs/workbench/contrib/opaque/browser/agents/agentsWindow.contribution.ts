/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import '../look/agentsWindow.css';
import { Codicon } from '../../../../../base/common/codicons.js';
import { Disposable } from '../../../../../base/common/lifecycle.js';
import { Schemas } from '../../../../../base/common/network.js';
import { isEqual, joinPath } from '../../../../../base/common/resources.js';
import { localize, localize2 } from '../../../../../nls.js';
import { IActionViewItemService } from '../../../../../platform/actions/browser/actionViewItemService.js';
import { MenuId, MenuRegistry } from '../../../../../platform/actions/common/actions.js';
import { ICommandService } from '../../../../../platform/commands/common/commands.js';
import { IContextKeyService, RawContextKey } from '../../../../../platform/contextkey/common/contextkey.js';
import { IStorageService, StorageScope, StorageTarget } from '../../../../../platform/storage/common/storage.js';
import { IUserDataProfilesService } from '../../../../../platform/userDataProfile/common/userDataProfile.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { IWorkspaceTrustManagementService } from '../../../../../platform/workspace/common/workspaceTrust.js';
import { PanelVisibleContext, SideBarVisibleContext } from '../../../../common/contextkeys.js';
import { registerWorkbenchContribution2, WorkbenchPhase, type IWorkbenchContribution } from '../../../../common/contributions.js';
import { IWorkbenchLayoutService, Parts } from '../../../../services/layout/browser/layoutService.js';
import { WindowSwitch } from './windowSwitch.js';

/** Whether this is the Agents window. The menus and keys of `opaque-agents` read it too. */
const IsAgentsWindowContext = new RawContextKey<boolean>('opaqueAgents.isAgentsWindow', false, localize('opaqueAgents.isAgentsWindow', "Whether this is the Agents window"));

/** Set once the Agents window got its first layout. From then on the user decides where everything is. */
const arrangedKey = 'opaque.agentsWindow.arranged';

const switchCommand = 'opaqueAgents.switchWindow';

/**
 * The window of the agents, whose workspace file `opaque-agents` writes in OPX's own data folder. It is a normal OPX
 * window: the chat in the middle, files at the left, terminals below, and all of them can be moved. Any other window
 * gets only the switch.
 */
class AgentsWindow extends Disposable implements IWorkbenchContribution {
	static readonly ID = 'workbench.contrib.opaqueAgentsWindow';

	constructor(
		@IWorkspaceContextService contextService: IWorkspaceContextService,
		@IWorkspaceTrustManagementService trustService: IWorkspaceTrustManagementService,
		@IUserDataProfilesService profilesService: IUserDataProfilesService,
		@IWorkbenchLayoutService private readonly layoutService: IWorkbenchLayoutService,
		@IContextKeyService contextKeyService: IContextKeyService,
		@IActionViewItemService actionViewItemService: IActionViewItemService,
		@IStorageService private readonly storageService: IStorageService,
		@ICommandService private readonly commandService: ICommandService,
	) {
		super();
		const { configuration } = contextService.getWorkspace();
		const isAgentsWindow = !!configuration && profilesService.profiles.some(profile => isEqual(
			configuration.with({ scheme: Schemas.file }),
			joinPath(profile.globalStorageHome, 'opaque.opaque-agents', 'Agents.code-workspace').with({ scheme: Schemas.file }),
			true
		));
		IsAgentsWindowContext.bindTo(contextKeyService).set(isAgentsWindow);
		this._register(actionViewItemService.register(MenuId.TitleBar, switchCommand, (action, options) => new WindowSwitch(action, options, isAgentsWindow)));
		if (!isAgentsWindow) {
			return;
		}
		// The file is our own. Its folders keep the trust the user gave them.
		void trustService.setUrisTrust([configuration], true);
		// Restoring the window opens the side bar again, so this waits for it.
		void layoutService.whenRestored.then(() => {
			layoutService.mainContainer.classList.add('opaque-agents-window');
			this.arrangeOnce();
			this.tellFilesShown();
			this._register(layoutService.onDidChangePartVisibility(() => this.tellFilesShown()));
		});
	}

	/** The first layout: the chat, and terminals below it. */
	private arrangeOnce(): void {
		if (this.storageService.getBoolean(arrangedKey, StorageScope.WORKSPACE, false)) {
			return;
		}
		this.storageService.store(arrangedKey, true, StorageScope.WORKSPACE, StorageTarget.MACHINE);
		this.layoutService.setPartHidden(true, Parts.SIDEBAR_PART);
		this.layoutService.setPartHidden(true, Parts.AUXILIARYBAR_PART);
		this.layoutService.setPartHidden(false, Parts.PANEL_PART);
	}

	/** The left column holds the chats or the files, so the page hides its chats while the files show. */
	private tellFilesShown(): void {
		void this.commandService.executeCommand('opaqueAgents.filesShown', this.layoutService.isVisible(Parts.SIDEBAR_PART));
	}
}

registerWorkbenchContribution2(AgentsWindow.ID, AgentsWindow, WorkbenchPhase.BlockRestore);

MenuRegistry.appendMenuItems([
	{
		id: MenuId.TitleBar,
		item: {
			command: { id: 'workbench.action.toggleSidebarVisibility', title: localize2('opaqueAgents.files', "Files"), icon: Codicon.files, toggled: SideBarVisibleContext },
			when: IsAgentsWindowContext,
			group: 'navigation',
			order: 2,
		}
	},
	{
		id: MenuId.TitleBar,
		item: {
			command: { id: 'workbench.action.togglePanel', title: localize2('opaqueAgents.terminal', "Terminal"), icon: Codicon.terminal, toggled: PanelVisibleContext },
			when: IsAgentsWindowContext,
			group: 'navigation',
			order: 3,
		}
	},
	{
		id: MenuId.TitleBar,
		item: {
			command: { id: switchCommand, title: localize2('opaqueAgents.switch', "Switch Between Agents and IDE") },
			group: 'navigation',
			order: -1000,
		}
	},
]);
