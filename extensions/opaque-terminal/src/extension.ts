/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import * as vscode from 'vscode';
import { parts, toggleFullWindow, type FullWindow, type Part } from './fullWindow.ts';
import { parseLayouts, planTab, type Layout, type Pane, type SplitDirection } from './layout.ts';

/** The VS Code commands that hide and show each part. */
const partCommands: Record<Part, { readonly hide: string; readonly show: string }> = {
	sideBar: { hide: 'workbench.action.closeSidebar', show: 'workbench.action.focusSideBar' },
	panel: { hide: 'workbench.action.closePanel', show: 'workbench.action.focusPanel' },
	secondarySideBar: { hide: 'workbench.action.closeAuxiliaryBar', show: 'workbench.action.focusAuxiliaryBar' },
};

const newGroupCommands: Record<SplitDirection, string> = {
	right: 'workbench.action.newGroupRight',
	down: 'workbench.action.newGroupBelow',
};

const layoutFile = '.opaque/terminals.json';
const longRunningMs = 10_000;

/**
 * Opens a terminal as an editor tab in the active editor group.
 * @param options Name and working folder of the terminal.
 */
function openTerminalHere(options: { name?: string; cwd?: string | vscode.Uri }): vscode.Terminal {
	return vscode.window.createTerminal({ ...options, location: { viewColumn: vscode.ViewColumn.Active } });
}

/**
 * Builds one layout tab in the active editor group, which must be empty.
 * @param tab The tab's split tree.
 * @param folder The workspace folder that `cwd` is relative to.
 * @param runCommands Whether to send each terminal's startup commands.
 */
async function buildTab(tab: Pane, folder: vscode.Uri, runCommands: boolean): Promise<void> {
	for (const step of planTab(tab)) {
		if (step.kind === 'newGroup') {
			await vscode.commands.executeCommand(newGroupCommands[step.direction]);
		} else if (step.kind === 'focus') {
			for (let i = 0; i < Math.abs(step.delta); i++) {
				await vscode.commands.executeCommand(step.delta > 0 ? 'workbench.action.focusNextGroup' : 'workbench.action.focusPreviousGroup');
			}
		} else {
			const { name, cwd, commands } = step.pane;
			const terminal = openTerminalHere({ name, cwd: cwd === undefined ? folder : vscode.Uri.joinPath(folder, cwd) });
			// The process starts after the editor tab opens, so this keeps the next focus move from racing the tab.
			await terminal.processId;
			if (runCommands) {
				commands.forEach(command => terminal.sendText(command));
			}
		}
	}
}

/**
 * Reads and parses the layout file of the first workspace folder; shows an error and returns undefined when it fails.
 * @param folder The workspace folder.
 */
async function readLayouts(folder: vscode.Uri): Promise<readonly Layout[] | undefined> {
	const uri = vscode.Uri.joinPath(folder, layoutFile);
	let text: string;
	try {
		text = new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
	} catch {
		vscode.window.showErrorMessage(vscode.l10n.t('No terminal layouts: {0} was not found.', layoutFile));
		return undefined;
	}
	const result = parseLayouts(text);
	if (!result.ok) {
		vscode.window.showErrorMessage(vscode.l10n.t('{0} has an error at {1}', layoutFile, result.error));
		return undefined;
	}
	return result.layouts;
}

/**
 * Lets the user pick a layout from the workspace's layout file and builds it: the first tab in this window if it
 * has no editors, every other tab in a new editor window.
 */
async function openLayout(): Promise<void> {
	// shortcut: reads only the first workspace folder; ask which one if multi-root workspaces need layouts.
	const folder = vscode.workspace.workspaceFolders?.[0]?.uri;
	if (!folder) {
		vscode.window.showErrorMessage(vscode.l10n.t('Open a folder to use terminal layouts.'));
		return;
	}
	const layouts = await readLayouts(folder);
	if (!layouts) {
		return;
	}
	const picked = await vscode.window.showQuickPick(layouts.map(layout => ({ label: layout.name, layout })), { placeHolder: vscode.l10n.t('Pick a terminal layout') });
	if (!picked) {
		return;
	}
	const runCommands = vscode.workspace.isTrusted;
	const hasCommands = (pane: Pane): boolean => pane.kind === 'split' ? pane.panes.some(hasCommands) : pane.commands.length > 0;
	if (!runCommands && picked.layout.tabs.some(hasCommands)) {
		vscode.window.showWarningMessage(vscode.l10n.t('This workspace is not trusted, so the layout\'s startup commands were not run.'));
	}
	// A tab gets the whole grid of a window: this one only if it has no editors, so open editors are never squeezed.
	const windowIsEmpty = vscode.window.tabGroups.all.every(group => group.tabs.length === 0);
	for (const [i, tab] of picked.layout.tabs.entries()) {
		if (i > 0 || !windowIsEmpty) {
			await vscode.commands.executeCommand('workbench.action.newEmptyEditorWindow');
		}
		await buildTab(tab, folder, runCommands);
	}
}

/**
 * Opens a new terminal in a new editor group beside the active one, in the active terminal's folder.
 * @param direction Where the new group goes.
 */
async function split(direction: SplitDirection): Promise<void> {
	const cwd = vscode.window.activeTerminal?.shellIntegration?.cwd;
	await vscode.commands.executeCommand(newGroupCommands[direction]);
	openTerminalHere({ cwd }).show();
}

/** Sends a line of text to every terminal in the window, like typing in all of them at once. */
async function sendToAll(): Promise<void> {
	const terminals = vscode.window.terminals;
	if (terminals.length === 0) {
		vscode.window.showInformationMessage(vscode.l10n.t('There are no terminals in this window.'));
		return;
	}
	const text = await vscode.window.showInputBox({ prompt: vscode.l10n.t('Text to send to the {0} terminals in this window', terminals.length) });
	if (text === undefined) {
		return;
	}
	terminals.forEach(terminal => terminal.sendText(text));
}

/**
 * Shows a notification when a command that ran for 10 s or more ends out of sight.
 * @param context The extension context that owns the listeners.
 */
function watchLongCommands(context: vscode.ExtensionContext): void {
	const started = new WeakMap<vscode.TerminalShellExecution, number>();
	context.subscriptions.push(
		vscode.window.onDidStartTerminalShellExecution(e => started.set(e.execution, Date.now())),
		vscode.window.onDidEndTerminalShellExecution(async e => {
			const start = started.get(e.execution);
			if (start === undefined || Date.now() - start < longRunningMs) {
				return;
			}
			if (vscode.window.activeTerminal === e.terminal && vscode.window.state.focused) {
				return;
			}
			const seconds = Math.round((Date.now() - start) / 1000);
			const exitCode = e.exitCode === undefined ? vscode.l10n.t('unknown') : String(e.exitCode);
			const show = vscode.l10n.t('Show Terminal');
			const choice = await vscode.window.showInformationMessage(vscode.l10n.t('"{0}" ended with exit code {1} after {2} s.', e.execution.commandLine.value, exitCode, seconds), show);
			if (choice === show) {
				e.terminal.show();
			}
		}),
	);
}

/**
 * Activates the extension.
 * @param context The extension context.
 */
export function activate(context: vscode.ExtensionContext): void {
	let fullWindow: FullWindow = { kind: 'off' };

	context.subscriptions.push(
		// The keybindings pass the visible parts, which extensions cannot read; see package.json.
		vscode.commands.registerCommand('opaqueTerminal.toggleFullWindow', async (args?: { visible?: Part[] }) => {
			// shortcut: from the Command Palette there are no args, so it assumes the default layout (only the side bar shown).
			const visible = (args?.visible ?? ['sideBar']).filter(part => parts.includes(part));
			const { next, hide, show } = toggleFullWindow(fullWindow, visible);
			fullWindow = next;
			await vscode.commands.executeCommand('setContext', 'opaqueTerminal.fullWindow', next.kind === 'on');
			for (const part of hide) {
				await vscode.commands.executeCommand(partCommands[part].hide);
			}
			for (const part of show) {
				await vscode.commands.executeCommand(partCommands[part].show);
			}
			const active = vscode.window.tabGroups.activeTabGroup.activeTab;
			if (next.kind === 'on' && !(active?.input instanceof vscode.TabInputTerminal)) {
				openTerminalHere({}).show();
			} else {
				await vscode.commands.executeCommand('workbench.action.focusActiveEditorGroup');
			}
		}),
		vscode.commands.registerCommand('opaqueTerminal.splitRight', () => split('right')),
		vscode.commands.registerCommand('opaqueTerminal.splitDown', () => split('down')),
		vscode.commands.registerCommand('opaqueTerminal.openLayout', openLayout),
		vscode.commands.registerCommand('opaqueTerminal.sendToAll', sendToAll),
	);
	watchLongCommands(context);
}
