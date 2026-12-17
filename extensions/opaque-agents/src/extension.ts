/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The Agents window and the Agents pane. Both show the same page of the same engine, so every chat is in both.
// The Agents window is a window of its own: an OPX window whose workspace is a file of this extension. Closing the
// IDE window leaves it open, and OPX can run with the Agents window alone.

import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { access, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';
import * as vscode from 'vscode';
import { Bridge, ensureTerminal, type ExtensionMessage, type WebviewMessage } from './bridge.ts';
import { claudeFolder } from './claudeSessions.ts';
import { AgentsEngine, agentTerminalEnvironment, pageUrl } from './engine.ts';
import { Faces } from './faces.ts';
import { HcConnection } from './hc/connection.ts';
import { ensureHcRunning, findHc, stopHc } from './hc/server.ts';
import { findAgentPrograms, type AgentProgram } from './tiles.ts';

const run = promisify(execFile);

const windowViewType = 'opaqueAgents.window';
/** The engine OPX's page is signed in to. The page keeps the sign-in itself, in its own storage. */
const signedInKey = 'signedInEngine';
/** How often one webview may ask for a new sign-in, so a page that cannot keep one does not ask forever. */
const maxSignInsPerView = 3;
/** What the IDE window last showed, so the Agents window can go back to it. */
const lastIdeKey = 'lastIde';
/** The folders the engine knows as projects. */
const projectsKey = 'projects';
/** Whether the agents were used before. Then the engine starts with OPX, so the pane is ready when it is opened. */
const usedKey = 'used';

/** The `hc` terminal that the Agents window shows. */
const agentsTerminalName = 'opx-agents-1';

/** Reads one Claude session file as text, or nothing when it cannot be read. */
async function readSessionFile(file: string): Promise<string | undefined> {
	try {
		return await readFile(file, 'utf8');
	} catch {
		return undefined;
	}
}

/** Lists the children of a process; an unreadable process has none. The pid is checked before it enters a command. */
async function childProcesses(pid: number): Promise<readonly number[]> {
	if (!Number.isInteger(pid) || pid <= 0) {
		return [];
	}
	const windowsCommand = `Get-CimInstance Win32_Process -Filter "ParentProcessId=${pid}" | ForEach-Object { $_.ProcessId }`;
	try {
		const { stdout } = process.platform === 'win32'
			? await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', windowsCommand], { timeout: 5000, windowsHide: true })
			: await run('pgrep', ['-P', String(pid)], { timeout: 5000, windowsHide: true });
		return stdout.split(/\s+/u).filter(part => /^\d+$/u.test(part)).map(part => Number(part));
	} catch {
		return [];
	}
}

/** The only commands the page may ask for, by the names it uses. */
const ideCommands: Readonly<Record<string, string>> = {
	quickOpen: 'workbench.action.quickOpen',
	showCommands: 'workbench.action.showCommands',
	toggleSidebar: 'workbench.action.toggleSidebarVisibility',
	togglePanel: 'workbench.action.togglePanel',
	toggleTerminal: 'workbench.action.terminal.toggleTerminal',
	focusEditor: 'workbench.action.focusFirstEditorGroup',
	showExplorer: 'workbench.view.explorer',
	showSearch: 'workbench.view.search',
	showSourceControl: 'workbench.view.scm',
	openAgents: 'opaqueAgents.openWindow',
	terminalRight: 'opaqueAgents.terminalRight',
	terminalBelow: 'opaqueAgents.terminalBelow',
	newAgent: 'opaqueAgents.newAgentTerminal',
	focusLeft: 'workbench.action.focusLeftGroupWithoutWrap',
	focusRight: 'workbench.action.focusRightGroupWithoutWrap',
	focusUp: 'workbench.action.focusAboveGroupWithoutWrap',
	focusDown: 'workbench.action.focusBelowGroupWithoutWrap',
	zoom: 'workbench.action.toggleMaximizeEditorGroup',
};

/** What the page is told about the place it shows in. Its counterpart is `src/opx/host.ts` of the page. */
interface PageView {
	readonly opx: 'pane' | 'window';
	readonly folder?: string;
}

/** The workspace of the Agents window: no folders, and nothing around the page. */
const agentsWorkspace = {
	folders: [],
	settings: {
		'window.title': 'Multiplexer',
		'workbench.activityBar.location': 'hidden',
		'workbench.statusBar.visible': false,
		// Nothing of VS Code around the view but the title bar: no editor tabs or actions, no side bars.
		'workbench.editor.showTabs': 'none',
		'workbench.editor.editorActionsLocation': 'hidden',
		'terminal.integrated.defaultLocation': 'editor',
		// A program names its own tile: Claude Code writes its task and state there.
		'terminal.integrated.tabs.title': '${sequence}',
		'workbench.layoutControl.enabled': false,
		'workbench.startupEditor': 'none',
		// No keyboard hints in the empty window while the page is still on its way.
		'workbench.tips.enabled': false,
		'workbench.secondarySideBar.defaultVisibility': 'hidden',
		'breadcrumbs.enabled': false,
	},
};

/**
 * The HTML of a webview that shows the page, or one line of text. The only script passes messages on: the page's
 * wishes to the extension, and the buttons of the pane's title to the page.
 * @param content The page's address and the place it shows in, or the text.
 */
function webviewHtml(content: { readonly url: string; readonly view: PageView } | { readonly text: string }): string {
	const nonce = randomUUID();
	const attribute = (text: string) => text.replace(/&/gu, '&amp;').replace(/"/gu, '&quot;');
	const body = 'url' in content
		? `<iframe name="${attribute(JSON.stringify(content.view))}" src="${attribute(content.url)}" title="Agents" allow="clipboard-read; clipboard-write; microphone"></iframe>`
		: `<p>${content.text.replace(/&/gu, '&amp;').replace(/</gu, '&lt;')}</p>`;
	return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src ${pageUrl}; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<style nonce="${nonce}">
html, body { height: 100%; margin: 0; padding: 0; overflow: hidden; }
iframe { display: block; width: 100%; height: 100%; border: 0; }
p { height: 100%; margin: 0; display: grid; place-content: center; }
</style></head><body>${body}
<script nonce="${nonce}">
const vscode = acquireVsCodeApi();
window.addEventListener('message', event => {
	if (event.origin === '${pageUrl}') {
		vscode.postMessage(event.data);
	} else if (event.data?.type === 'opx:press') {
		document.querySelector('iframe')?.contentWindow.postMessage(event.data, '${pageUrl}');
	}
});
</script></body></html>`;
}

/**
 * The HTML of the webview that draws an `hc` terminal. It loads only the bundled files of `dist/view`.
 * @param webview The webview that shows it.
 * @param viewRoot The folder `dist/view` of this extension.
 */
function terminalHtml(webview: vscode.Webview, viewRoot: vscode.Uri): string {
	const asset = (name: string) => webview.asWebviewUri(vscode.Uri.joinPath(viewRoot, name)).toString();
	const source = webview.cspSource;
	return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${source} 'wasm-unsafe-eval'; style-src ${source}; font-src ${source}; connect-src ${source}; img-src ${source} data:; frame-src ${pageUrl};">
<link rel="stylesheet" href="${asset('main.css')}">
</head><body>
<div id="app"
	data-wasm="${asset('ghostty-vt.wasm')}" data-write-pty="${asset('ghostty-write-pty.wasm')}" data-font="${asset('SymbolsNerdFontMono-Regular.woff2')}" data-page="${pageUrl}"></div>
<script src="${asset('main.js')}"></script></body></html>`;
}

/**
 * Registers the window, the pane and the command.
 * @param context The extension context that owns them.
 */
export function activate(context: vscode.ExtensionContext): void {
	const file = (...parts: string[]) => vscode.Uri.joinPath(context.extensionUri, ...parts);
	const engine = new AgentsEngine(file('engine', 'dist', 'bin.mjs').fsPath, file('dist', 'keeper.js').fsPath);
	const workspaceFile = vscode.Uri.joinPath(context.globalStorageUri, 'Agents.code-workspace');
	const isAgentsWindow = vscode.workspace.workspaceFile !== undefined && path.relative(vscode.workspace.workspaceFile.fsPath, workspaceFile.fsPath) === '';
	let signingIn: Promise<string | undefined> | undefined;

	/**
	 * The address for one more webview: the page, or a one-time sign-in when OPX is not signed in yet.
	 * @param again Whether the page said that it has no sign-in, whatever OPX remembers.
	 */
	const nextUrl = async (again: boolean): Promise<string | undefined> => {
		const id = await engine.start();
		if (id === undefined || (!again && context.globalState.get(signedInKey) === id)) {
			return id === undefined ? undefined : pageUrl;
		}
		const url = await engine.createSignInUrl();
		if (url !== undefined) {
			await context.globalState.update(signedInKey, id);
		}
		return url;
	};

	const show = async (webview: vscode.Webview, view: PageView): Promise<void> => {
		void context.globalState.update(usedKey, true);
		webview.options = { enableScripts: true, localResourceRoots: [] };
		webview.html = webviewHtml({ text: vscode.l10n.t('Starting agents...') });
		const open = async (again: boolean): Promise<void> => {
			// One sign-in at a time: the second webview waits and finds the page signed in.
			signingIn = (signingIn ?? Promise.resolve(undefined)).then(() => nextUrl(again));
			const url = await signingIn;
			webview.html = webviewHtml(url === undefined ? { text: vscode.l10n.t('The agents did not start. Close this and try again.') } : { url, view });
		};
		let signInsLeft = maxSignInsPerView;
		webview.onDidReceiveMessage((message: { readonly type?: unknown; readonly command?: unknown } | undefined) => {
			if (message?.type === 'opx:sign-in' && signInsLeft-- > 0) {
				void open(true);
			} else if (message?.type === 'opx:command' && message.command === 'openIde') {
				void openIde();
			} else if (message?.type === 'opx:command' && typeof message.command === 'string' && Object.hasOwn(ideCommands, message.command)) {
				void vscode.commands.executeCommand(ideCommands[message.command]);
			}
		});
		await open(false);
	};

	let pane: vscode.Webview | undefined;

	/** Fills the pane beside the code. Its chats work in the folder that is open. */
	const fillPane = async (view: vscode.WebviewView): Promise<void> => {
		pane = view.webview;
		view.onDidDispose(() => pane = undefined);
		if (!vscode.workspace.isTrusted) {
			// Agents run commands in the folder, so it must be trusted first.
			pane.html = webviewHtml({ text: vscode.l10n.t('Trust this folder to use agents in it.') });
			context.subscriptions.push(vscode.workspace.onDidGrantWorkspaceTrust(() => void fillPane(view)));
			return;
		}
		const uri = vscode.workspace.workspaceFolders?.[0]?.uri;
		const folder = uri?.scheme === 'file' ? uri.fsPath : undefined;
		await show(view.webview, { opx: 'pane', folder });
		const known = context.globalState.get<readonly string[]>(projectsKey, []);
		if (folder !== undefined && !known.includes(folder)) {
			await engine.addProject(folder);
			await context.globalState.update(projectsKey, [...known, folder]);
		}
	};

	/** Presses one of the page's own shortcuts for a button in the pane's title. */
	const pressInPane = async (shortcut: 'new' | 'resume'): Promise<void> => {
		await vscode.commands.executeCommand('opaqueAgents.pane.focus');
		await pane?.postMessage({ type: 'opx:press', shortcut });
	};

	/** Brings the IDE window to the front, or opens one with what it last showed. */
	const openIde = async (): Promise<void> => {
		const last = context.globalState.get<string>(lastIdeKey);
		if (last === undefined) {
			await vscode.commands.executeCommand('workbench.action.newWindow');
		} else {
			await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.parse(last), { forceNewWindow: true });
		}
	};

	/** The folder a new tile starts in: the one the IDE last showed. */
	const tileFolder = (): vscode.Uri | undefined => {
		const last = context.globalState.get<string>(lastIdeKey);
		const uri = last === undefined ? undefined : vscode.Uri.parse(last);
		return uri?.path.endsWith('.code-workspace') ? vscode.Uri.joinPath(uri, '..') : uri;
	};

	/**
	 * Opens a terminal in a tile of its own.
	 * @param side Where it opens, seen from the active tile.
	 * @param program The agent to start in it. Leaving the agent leaves the terminal, at its prompt.
	 */
	const openTile = async (side: 'right' | 'below', program?: AgentProgram): Promise<void> => {
		if (side === 'below') {
			await vscode.commands.executeCommand('workbench.action.newGroupBelow');
		}
		const terminal = vscode.window.createTerminal({
			name: program?.name,
			cwd: isAgentsWindow ? tileFolder() : undefined,
			env: program === undefined ? undefined : agentTerminalEnvironment(process.env),
			location: { viewColumn: side === 'below' ? vscode.ViewColumn.Active : vscode.ViewColumn.Beside },
		});
		terminal.show();
		if (program !== undefined) {
			terminal.sendText(program.command);
		}
	};

	/** Asks which agent to start, and starts it in a tile. Only installed agents are offered. */
	const openAgentTile = async (): Promise<void> => {
		const programs = await findAgentPrograms(process.env, process.platform === 'win32');
		const items = programs.map(program => ({ label: program.name, description: program.command, program }));
		const picked = await vscode.window.showQuickPick(items, { placeHolder: programs.length === 0 ? vscode.l10n.t('No agent program is installed on this machine') : vscode.l10n.t('Agent to start in a new terminal') });
		if (picked !== undefined) {
			await openTile('right', picked.program);
		}
	};

	/** The `hc` program, or `undefined` with a message when it is not installed. */
	const locateHc = (): string | undefined => {
		const setting = vscode.workspace.getConfiguration('opaqueAgents').get<string>('hcPath');
		const found = findHc(process.env, existsSync, setting);
		if (found === undefined) {
			void vscode.window.showErrorMessage(vscode.l10n.t('The hc program was not found. Install herdr-core, or set "opaqueAgents.hcPath".'));
		}
		return found;
	};

	/** Starts the `hc` server. It keeps running after OPX quits, so a second start finds it running. */
	const startHc = async (): Promise<void> => {
		const hcPath = locateHc();
		if (hcPath !== undefined) {
			try {
				await ensureHcRunning(hcPath);
			} catch (error) {
				void vscode.window.showErrorMessage(error instanceof Error ? error.message : String(error));
			}
		}
	};

	/**
	 * Shows the terminal `opx-agents-1` of `hc` in a webview and relays between them. The terminal is started
	 * when it does not exist; it keeps running when the view closes.
	 * @returns A disposable that ends the relay.
	 */
	const showTerminal = (webview: vscode.Webview): vscode.Disposable => {
		const viewRoot = vscode.Uri.joinPath(context.extensionUri, 'dist', 'view');
		webview.options = { enableScripts: true, localResourceRoots: [viewRoot] };
		webview.html = terminalHtml(webview, viewRoot);
		const post = (message: ExtensionMessage) => { void webview.postMessage(message); };
		let connection: HcConnection | undefined;
		let bridge: Bridge | undefined;
		let generation = 0;
		const stopRelay = () => {
			bridge?.dispose();
			connection?.close();
			bridge = undefined;
			connection = undefined;
		};
		const start = async (): Promise<void> => {
			const mine = ++generation;
			stopRelay();
			try {
				const setting = vscode.workspace.getConfiguration('opaqueAgents').get<string>('hcPath');
				const hcPath = findHc(process.env, existsSync, setting);
				if (hcPath === undefined) {
					post({ type: 'failed', text: vscode.l10n.t('The hc program was not found. Install herdr-core, or set "opaqueAgents.hcPath".') });
					return;
				}
				await ensureHcRunning(hcPath);
				const opened = await HcConnection.open(hcPath);
				if (mine !== generation) {
					opened.close();
					return;
				}
				connection = opened;
				const folder = tileFolder();
				const address = await ensureTerminal(opened, agentsTerminalName, folder?.scheme === 'file' ? folder.fsPath : undefined);
				if (mine !== generation) {
					return;
				}
				const faces = new Faces({
					connection: opened,
					folder: claudeFolder(process.env, homedir()),
					readFile: readSessionFile,
					exists: file => access(file).then(() => true, () => false),
					children: childProcesses,
					addProject: async cwd => {
						await engine.start();
						await engine.addProject(cwd);
					},
					nextUrl,
				});
				bridge = new Bridge(opened, post, new Map([[agentsTerminalName, address]]), folder?.scheme === 'file' ? folder.fsPath : undefined, faces, () => { void vscode.commands.executeCommand('workbench.action.browser.open'); });
				opened.onClose(() => {
					if (mine === generation) {
						post({ type: 'failed', text: vscode.l10n.t('The connection to the Multiplexer server closed.') });
					}
				});
				post({ type: 'start', address, paneId: agentsTerminalName });
			} catch (error) {
				if (mine === generation) {
					post({ type: 'failed', text: error instanceof Error ? error.message : String(error) });
				}
			}
		};
		const messages = webview.onDidReceiveMessage((message: WebviewMessage) => {
			if (message?.type === 'retry') {
				void start();
			} else {
				bridge?.handle(message);
			}
		});
		return { dispose: () => { generation++; messages.dispose(); stopRelay(); } };
	};

	let hasPage = false;

	/** Fills the Multiplexer window with the `hc` terminal. The window stays while it has another tile. */
	const fillAgentsWindow = async (restored?: vscode.WebviewPanel): Promise<void> => {
		const panel = restored ?? vscode.window.createWebviewPanel(windowViewType, vscode.l10n.t('Multiplexer'), vscode.ViewColumn.One, { enableScripts: true, retainContextWhenHidden: true });
		hasPage = true;
		const terminal = showTerminal(panel.webview);
		panel.onDidDispose(() => {
			terminal.dispose();
			hasPage = false;
			if (vscode.window.tabGroups.all.every(group => group.tabs.length === 0)) {
				void vscode.commands.executeCommand('workbench.action.closeWindow');
			}
		});
		if (restored === undefined) {
			// Terminals and files open beside the page, never over it.
			await vscode.commands.executeCommand('workbench.action.lockEditorGroup');
		}
		// The page is all there is: close what a restored layout may have opened around it.
		for (const command of ['workbench.action.closeSidebar', 'workbench.action.closeAuxiliaryBar', 'workbench.action.closePanel']) {
			try {
				await vscode.commands.executeCommand(command);
			} catch {
				// A part that is already closed or missing is fine.
			}
		}
	};

	context.subscriptions.push(
		engine,
		vscode.commands.registerCommand('opaqueAgents.newChat', () => pressInPane('new')),
		vscode.commands.registerCommand('opaqueAgents.history', () => pressInPane('resume')),
		vscode.commands.registerCommand('opaqueAgents.terminalRight', () => openTile('right')),
		vscode.commands.registerCommand('opaqueAgents.terminalBelow', () => openTile('below')),
		vscode.commands.registerCommand('opaqueAgents.newAgentTerminal', openAgentTile),
		vscode.commands.registerCommand('opaqueAgents.stopServer', async () => {
			const hcPath = locateHc();
			if (hcPath !== undefined) {
				try {
					await stopHc(hcPath);
					void vscode.window.showInformationMessage(vscode.l10n.t('The Multiplexer server stopped.'));
				} catch (error) {
					void vscode.window.showErrorMessage(error instanceof Error ? error.message : String(error));
				}
			}
		}),
		// The Code side of the title bar's switch (windowSwitch.contribution.ts); the other side is openWindow.
		vscode.commands.registerCommand('opaqueAgents.openIde', openIde),
		vscode.commands.registerCommand('opaqueAgents.openWindow', async () => {
			if (isAgentsWindow) {
				if (!hasPage) {
					await fillAgentsWindow();
				}
				return;
			}
			await vscode.workspace.fs.createDirectory(context.globalStorageUri);
			await vscode.workspace.fs.writeFile(workspaceFile, new TextEncoder().encode(JSON.stringify(agentsWorkspace, undefined, '\t')));
			// VS Code brings the window to the front when this workspace is already open.
			await vscode.commands.executeCommand('vscode.openFolder', workspaceFile, { forceNewWindow: true });
		}),
		vscode.window.registerWebviewViewProvider('opaqueAgents.pane', { resolveWebviewView: view => void fillPane(view) }, { webviewOptions: { retainContextWhenHidden: true } }),
	);

	if (isAgentsWindow) {
		void vscode.commands.executeCommand('setContext', 'opaqueAgents.isAgentsWindow', true);
		void startHc();
		// The engine takes a few seconds to answer. Started now, it is ready when the first chat or tool is opened.
		void engine.start();
		const fill = (restored?: vscode.WebviewPanel) => {
			if (!hasPage) {
				void fillAgentsWindow(restored);
			} else {
				restored?.dispose();
			}
		};
		// After a restart VS Code gives the page back by itself.
		context.subscriptions.push(vscode.window.registerWebviewPanelSerializer(windowViewType, { deserializeWebviewPanel: async restored => fill(restored) }));
		const hasRestoredPage = vscode.window.tabGroups.all.some(group => group.tabs.some(tab => tab.input instanceof vscode.TabInputWebview));
		if (!hasRestoredPage) {
			fill();
		}
	} else {
		const ide = vscode.workspace.workspaceFile ?? vscode.workspace.workspaceFolders?.[0]?.uri;
		if (ide !== undefined) {
			void context.globalState.update(lastIdeKey, ide.toString());
		}
		if (context.globalState.get<boolean>(usedKey, false) && vscode.workspace.isTrusted) {
			void engine.start();
		}
	}
}
