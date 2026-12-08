/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import * as vscode from 'vscode';

const viewType = 'opaqueGraph.graph';

const html = `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
	<style>
		body {
			display: flex;
			align-items: center;
			justify-content: center;
			height: 100vh;
			margin: 0;
			color: var(--vscode-foreground);
			background-color: var(--vscode-editor-background);
		}
	</style>
</head>
<body>
	<p>Graph view (empty for now)</p>
</body>
</html>`;

export function activate(context: vscode.ExtensionContext): void {
	const provider: vscode.CustomTextEditorProvider = {
		resolveCustomTextEditor: (_document, webviewPanel) => {
			webviewPanel.webview.options = { enableScripts: false };
			webviewPanel.webview.html = html;
		}
	};

	context.subscriptions.push(
		vscode.window.registerCustomEditorProvider(viewType, provider),
		vscode.commands.registerCommand('opaqueGraph.toggle', async () => {
			const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
			if (input instanceof vscode.TabInputCustom && input.viewType === viewType) {
				await vscode.commands.executeCommand('vscode.openWith', input.uri, 'default');
			} else if (input instanceof vscode.TabInputText) {
				await vscode.commands.executeCommand('vscode.openWith', input.uri, viewType);
			}
		}),
		vscode.commands.registerCommand('opaqueGraph.openToSide', async () => {
			const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
			if (input instanceof vscode.TabInputText) {
				await vscode.commands.executeCommand('vscode.openWith', input.uri, viewType, vscode.ViewColumn.Beside);
			}
		})
	);
}

export function deactivate() { }
