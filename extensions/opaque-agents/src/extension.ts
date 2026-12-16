/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The Agents window and the Agents pane. Both show the same page of the same engine, so every chat is in both.

import { randomUUID } from 'node:crypto';
import * as vscode from 'vscode';
import { AgentsEngine, pageUrl } from './engine.ts';

const windowViewType = 'opaqueAgents.window';
/** The engine OPX's page is signed in to. The page keeps the sign-in itself, in its own storage. */
const signedInKey = 'signedInEngine';

/**
 * The HTML of a webview that shows the page, or one line of text. The only script passes the page's IDE button on.
 * @param content The page's address, or the text.
 */
function webviewHtml(content: { readonly url: string } | { readonly text: string }): string {
	const nonce = randomUUID();
	const body = 'url' in content
		? `<iframe src="${content.url.replace(/&/gu, '&amp;').replace(/"/gu, '&quot;')}" title="Agents" allow="clipboard-read; clipboard-write; microphone"></iframe>`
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
	if (event.origin === '${pageUrl}' && event.data?.type === 'opx:open-ide') {
		vscode.postMessage('openIde');
	}
});
</script></body></html>`;
}

/**
 * Registers the window, the pane and the command.
 * @param context The extension context that owns them.
 */
export function activate(context: vscode.ExtensionContext): void {
	const engine = new AgentsEngine(vscode.Uri.joinPath(context.extensionUri, 'engine', 'dist', 'bin.mjs').fsPath);
	let panel: vscode.WebviewPanel | undefined;
	let signingIn: Promise<string | undefined> | undefined;

	/** The address for one more webview: the page, or a one-time sign-in when OPX is not signed in yet. */
	const nextUrl = async (): Promise<string | undefined> => {
		const id = await engine.start();
		if (id === undefined || context.globalState.get(signedInKey) === id) {
			return id === undefined ? undefined : pageUrl;
		}
		const url = await engine.createSignInUrl();
		if (url !== undefined) {
			await context.globalState.update(signedInKey, id);
		}
		return url;
	};

	const show = async (webview: vscode.Webview): Promise<void> => {
		webview.options = { enableScripts: true, localResourceRoots: [] };
		webview.html = webviewHtml({ text: vscode.l10n.t('Starting agents...') });
		webview.onDidReceiveMessage(message => {
			if (message === 'openIde') {
				void vscode.commands.executeCommand('workbench.action.focusFirstEditorGroup');
			}
		});
		// One sign-in at a time: the second webview waits and finds the page signed in.
		signingIn = (signingIn ?? Promise.resolve(undefined)).then(nextUrl);
		const url = await signingIn;
		webview.html = webviewHtml(url === undefined ? { text: vscode.l10n.t('The agents did not start. Close this and try again.') } : { url });
	};

	const adopt = (adopted: vscode.WebviewPanel): void => {
		panel = adopted;
		adopted.iconPath = vscode.Uri.joinPath(context.extensionUri, 'media', 'tab.svg');
		adopted.onDidDispose(() => panel = undefined);
		void show(adopted.webview);
	};

	context.subscriptions.push(
		engine,
		vscode.commands.registerCommand('opaqueAgents.openWindow', async () => {
			if (panel !== undefined) {
				panel.reveal();
				return;
			}
			const opened = vscode.window.createWebviewPanel(windowViewType, vscode.l10n.t('Agents'), vscode.ViewColumn.Active, { enableScripts: true, retainContextWhenHidden: true });
			await vscode.commands.executeCommand('workbench.action.moveEditorToNewWindow');
			await vscode.commands.executeCommand('workbench.action.enableCompactAuxiliaryWindow');
			adopt(opened);
		}),
		vscode.window.registerWebviewPanelSerializer(windowViewType, { deserializeWebviewPanel: async restored => adopt(restored) }),
		vscode.window.registerWebviewViewProvider('opaqueAgents.pane', { resolveWebviewView: view => void show(view.webview) }, { webviewOptions: { retainContextWhenHidden: true } }),
	);
}
