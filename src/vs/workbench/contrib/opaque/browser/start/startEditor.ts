/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import './media/start.css';
import { $, addDisposableListener, append, clearNode, EventType } from '../../../../../base/browser/dom.js';
import { CancellationToken } from '../../../../../base/common/cancellation.js';
import { Codicon } from '../../../../../base/common/codicons.js';
import { toErrorMessage } from '../../../../../base/common/errorMessage.js';
import { splitRecentLabel } from '../../../../../base/common/labels.js';
import { DisposableStore } from '../../../../../base/common/lifecycle.js';
import { isMacintosh, isWeb } from '../../../../../base/common/platform.js';
import { ThemeIcon } from '../../../../../base/common/themables.js';
import { localize } from '../../../../../nls.js';
import { ICommandService } from '../../../../../platform/commands/common/commands.js';
import { IEditorOptions } from '../../../../../platform/editor/common/editor.js';
import { areSameExtensions } from '../../../../../platform/extensionManagement/common/extensionManagementUtil.js';
import { ILabelService, Verbosity } from '../../../../../platform/label/common/label.js';
import { INotificationService } from '../../../../../platform/notification/common/notification.js';
import { IProductService } from '../../../../../platform/product/common/productService.js';
import { IStorageService } from '../../../../../platform/storage/common/storage.js';
import { ITelemetryService } from '../../../../../platform/telemetry/common/telemetry.js';
import { IThemeService } from '../../../../../platform/theme/common/themeService.js';
import { IWindowOpenable } from '../../../../../platform/window/common/window.js';
import { isRecentFolder, IWorkspacesService } from '../../../../../platform/workspaces/common/workspaces.js';
import { EditorPane } from '../../../../browser/parts/editor/editorPane.js';
import { IEditorOpenContext } from '../../../../common/editor.js';
import { IEditorGroup } from '../../../../services/editor/common/editorGroupsService.js';
import { IWorkbenchExtensionManagementService } from '../../../../services/extensionManagement/common/extensionManagement.js';
import { IHostService } from '../../../../services/host/browser/host.js';
import { StartEditorInput } from './startEditorInput.js';

const MAX_RECENT_PROJECTS = 5;

interface IRecommendedExtension {
	readonly label: string;
	readonly detail: string;
	readonly ids: readonly string[];
}

const RECOMMENDED_EXTENSIONS: readonly IRecommendedExtension[] = [
	{ label: localize('opaqueStart.recExt.cpp', "C/C++"), detail: localize('opaqueStart.recExt.cppDetail', "clangd"), ids: ['llvm-vs-code-extensions.vscode-clangd'] },
	{ label: localize('opaqueStart.recExt.python', "Python"), detail: localize('opaqueStart.recExt.pythonDetail', "Python and basedpyright"), ids: ['ms-python.python', 'detachhead.basedpyright'] },
	{ label: localize('opaqueStart.recExt.csharp', "C#"), detail: localize('opaqueStart.recExt.csharpDetail', "Free OmniSharp"), ids: ['muhammad-sammy.csharp'] },
];

/**
 * Editor pane of the start page, shown in an empty window: the product name, three actions and the recent projects.
 */
export class StartEditor extends EditorPane {

	static readonly ID = 'workbench.editor.opaqueStart';

	private _firstAction: HTMLElement | undefined;

	private _recent: HTMLElement | undefined;

	private readonly _recentDisposables = this._register(new DisposableStore());

	private _recommended: HTMLElement | undefined;

	private readonly _recommendedDisposables = this._register(new DisposableStore());

	/** Rows whose install is running: a redraw in between (after each extension of a row) keeps them busy. */
	private readonly _installing = new Set<IRecommendedExtension>();

	constructor(
		group: IEditorGroup,
		@ITelemetryService telemetryService: ITelemetryService,
		@IThemeService themeService: IThemeService,
		@IStorageService storageService: IStorageService,
		@IProductService private readonly _productService: IProductService,
		@ICommandService private readonly _commandService: ICommandService,
		@IWorkspacesService private readonly _workspacesService: IWorkspacesService,
		@ILabelService private readonly _labelService: ILabelService,
		@IHostService private readonly _hostService: IHostService,
		@IWorkbenchExtensionManagementService private readonly _extensionManagementService: IWorkbenchExtensionManagementService,
		@INotificationService private readonly _notificationService: INotificationService,
	) {
		super(StartEditor.ID, group, telemetryService, themeService, storageService);
	}

	protected createEditor(parent: HTMLElement): void {
		const root = append(parent, $('.opaque-start'));
		const column = append(root, $('.opaque-start-column'));

		// The logo is drawn by CSS; the heading keeps the product name for screen readers.
		append(column, $('h1.opaque-start-title')).setAttribute('aria-label', this._productService.nameLong);
		append(column, $('p.opaque-start-tagline')).textContent = localize('opaqueStart.tagline', "See and edit any function as boxes joined by cords.");

		const actions = append(column, $('.opaque-start-actions'));
		this._firstAction = this._createAction(actions, Codicon.folderOpened, localize('opaqueStart.openFolder', "Open Folder"), isMacintosh && !isWeb ? 'workbench.action.files.openFileFolder' : 'workbench.action.files.openFolder');
		this._createAction(actions, Codicon.repoClone, localize('opaqueStart.cloneRepository', "Clone Repository"), 'git.clone');
		this._createAction(actions, Codicon.newFile, localize('opaqueStart.newFile', "New File"), 'welcome.showNewFileEntries');

		this._recommended = append(column, $('.opaque-start-recommended'));
		this._register(this._extensionManagementService.onDidInstallExtensions(() => this._renderRecommended()));
		this._register(this._extensionManagementService.onDidUninstallExtension(() => this._renderRecommended()));

		this._recent = append(column, $('.opaque-start-recent'));
		this._register(this._workspacesService.onDidChangeRecentlyOpened(() => this._renderRecent()));
	}

	private _createAction(parent: HTMLElement, icon: ThemeIcon, label: string, commandId: string): HTMLElement {
		const button = append(parent, $('button.opaque-start-action'));
		append(button, $('span' + ThemeIcon.asCSSSelector(icon)));
		append(button, $('span')).textContent = label;
		this._register(addDisposableListener(button, EventType.CLICK, () => this._commandService.executeCommand(commandId)));
		return button;
	}

	override async setInput(input: StartEditorInput, options: IEditorOptions | undefined, context: IEditorOpenContext, token: CancellationToken): Promise<void> {
		await super.setInput(input, options, context, token);
		await Promise.all([this._renderRecommended(), this._renderRecent()]);
	}

	override focus(): void {
		super.focus();
		this._firstAction?.focus();
	}

	private async _renderRecent(): Promise<void> {
		const { workspaces } = await this._workspacesService.getRecentlyOpened();
		if (!this._recent || this._recentDisposables.isDisposed) {
			return;
		}

		this._recentDisposables.clear();
		clearNode(this._recent);
		if (!workspaces.length) {
			return;
		}

		const header = append(this._recent, $('.opaque-start-recent-header'));
		append(header, $('h2.opaque-start-recent-title')).textContent = localize('opaqueStart.recentProjects', "Recent projects");
		if (workspaces.length > MAX_RECENT_PROJECTS) {
			const viewAll = append(header, $('button.opaque-start-view-all'));
			viewAll.textContent = localize('opaqueStart.viewAll', "View all ({0})", workspaces.length);
			this._recentDisposables.add(addDisposableListener(viewAll, EventType.CLICK, () => this._commandService.executeCommand('workbench.action.openRecent')));
		}

		for (const recent of workspaces.slice(0, MAX_RECENT_PROJECTS)) {
			let openable: IWindowOpenable;
			let fullLabel: string;
			if (isRecentFolder(recent)) {
				openable = { folderUri: recent.folderUri };
				fullLabel = recent.label || this._labelService.getWorkspaceLabel(recent.folderUri, { verbose: Verbosity.LONG });
			} else {
				openable = { workspaceUri: recent.workspace.configPath };
				fullLabel = recent.label || this._labelService.getWorkspaceLabel(recent.workspace, { verbose: Verbosity.LONG });
			}

			const { name, parentPath } = splitRecentLabel(fullLabel);
			const item = append(this._recent, $('button.opaque-start-recent-item'));
			append(item, $('span.opaque-start-recent-name')).textContent = name;
			append(item, $('span.opaque-start-recent-path')).textContent = parentPath;
			this._recentDisposables.add(addDisposableListener(item, EventType.CLICK, () => this._hostService.openWindow([openable], { forceReuseWindow: true })));
		}
	}

	private async _renderRecommended(): Promise<void> {
		const installed = await this._extensionManagementService.getInstalled();
		if (!this._recommended || this._recommendedDisposables.isDisposed) {
			return;
		}

		this._recommendedDisposables.clear();
		clearNode(this._recommended);

		append(this._recommended, $('h2.opaque-start-recommended-title')).textContent = localize('opaqueStart.recommendedExtensions', "Recommended Extensions");

		for (const recommendation of RECOMMENDED_EXTENSIONS) {
			const isInstalled = recommendation.ids.every(id => installed.some(local => areSameExtensions(local.identifier, { id })));
			const isInstalling = this._installing.has(recommendation);
			const item = append(this._recommended, $('button.opaque-start-recommended-item')) as HTMLButtonElement;
			item.disabled = isInstalled || isInstalling;
			if (item.disabled) {
				item.setAttribute('aria-disabled', 'true');
			}

			const text = append(item, $('.opaque-start-recommended-text'));
			append(text, $('span.opaque-start-recommended-name')).textContent = recommendation.label;
			append(text, $('span.opaque-start-recommended-detail')).textContent = recommendation.detail;

			const status = append(item, $('span.opaque-start-recommended-status'));
			status.textContent = isInstalled ? localize('opaqueStart.recExt.installed', "Installed")
				: isInstalling ? localize('opaqueStart.recExt.installing', "Installing...")
					: localize('opaqueStart.recExt.install', "Install");

			if (!item.disabled) {
				this._recommendedDisposables.add(addDisposableListener(item, EventType.CLICK, async () => {
					this._installing.add(recommendation);
					await this._renderRecommended();
					for (const id of recommendation.ids) {
						const alreadyInstalled = (await this._extensionManagementService.getInstalled()).some(local => areSameExtensions(local.identifier, { id }));
						if (alreadyInstalled) {
							continue;
						}
						try {
							await this._commandService.executeCommand('workbench.extensions.installExtension', id);
						} catch (error) {
							if (this._store.isDisposed) {
								return;
							}
							this._notificationService.error(localize('opaqueStart.recExt.installError', "Failed to install {0}: {1}", recommendation.label, toErrorMessage(error)));
							break;
						}
					}
					this._installing.delete(recommendation);
					if (!this._store.isDisposed) {
						await this._renderRecommended();
					}
				}));
			}
		}
	}

	override clearInput(): void {
		this._recommendedDisposables.clear();
		if (this._recommended) {
			clearNode(this._recommended);
		}
		this._recentDisposables.clear();
		if (this._recent) {
			clearNode(this._recent);
		}
		super.clearInput();
	}

	layout(): void {
		// Nothing to lay out: the stylesheet centers the column.
	}
}
