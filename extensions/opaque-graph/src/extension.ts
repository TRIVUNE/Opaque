/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import * as crypto from 'node:crypto';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { grammarFor, tableFor } from './languages.ts';
import { layoutGraph } from './layout.ts';
import { loadLanguage, readGraph } from './reader.ts';
import { renderGraph } from './render.ts';
import { buildHtml } from './webview.ts';

const viewType = 'opaqueGraph.graph';

export function activate(context: vscode.ExtensionContext): void {
	const offsetByUri = new Map<string, number>();
	// The extension may start only when a command runs, after the cursor moved: read it then.
	const rememberCursor = (): void => {
		const editor = vscode.window.activeTextEditor;
		if (editor) {
			offsetByUri.set(editor.document.uri.toString(), editor.document.offsetAt(editor.selection.active));
		}
	};

	context.subscriptions.push(
		vscode.window.onDidChangeTextEditorSelection(event => {
			const uri = event.textEditor.document.uri.toString();
			const offset = event.textEditor.document.offsetAt(event.selections[0]?.active ?? new vscode.Position(0, 0));
			offsetByUri.set(uri, offset);
		})
	);

	const provider: vscode.CustomTextEditorProvider = {
		resolveCustomTextEditor: (document, webviewPanel) => {
			webviewPanel.webview.options = { enableScripts: true };
			const nonce = crypto.randomBytes(16).toString('base64');
			webviewPanel.webview.html = buildHtml(nonce, { addFunction: vscode.l10n.t('Add Function') });

			let lastPosted: string | undefined;
			let timer: ReturnType<typeof setTimeout> | undefined;
			const disposables: vscode.Disposable[] = [];

			const post = (message: { type: 'graph'; title: string; svg: string } | { type: 'message'; text: string }): void => {
				const key = JSON.stringify(message);
				if (key === lastPosted) {
					return;
				}
				lastPosted = key;
				webviewPanel.webview.postMessage(message);
			};

			const update = async (): Promise<void> => {
				const folders = [
					path.join(vscode.env.appRoot, 'node_modules', '@vscode', 'tree-sitter-wasm', 'wasm'),
					vscode.Uri.joinPath(context.extensionUri, 'grammars').fsPath
				];
				const grammar = grammarFor(document.languageId, document.fileName);
				let lang;
				try {
					lang = await loadLanguage(folders, grammar);
				} catch {
					post({ type: 'message', text: vscode.l10n.t('No graph view for {0} yet.', document.languageId) });
					return;
				}
				const table = tableFor(document.languageId, lang, document.fileName);
				const offset = offsetByUri.get(document.uri.toString()) ?? 0;
				const graph = readGraph(document.getText(), lang, table, offset);
				if (!graph) {
					post({ type: 'message', text: vscode.l10n.t('No function at the cursor.') });
					return;
				}
				const svg = renderGraph(graph, layoutGraph(graph));
				post({ type: 'graph', title: graph.name, svg });
			};

			const scheduleUpdate = (): void => {
				if (timer) {
					clearTimeout(timer);
				}
				timer = setTimeout(() => {
					void update();
				}, 150);
			};

			disposables.push(
				vscode.workspace.onDidChangeTextDocument(event => {
					if (event.document.uri.toString() === document.uri.toString()) {
						scheduleUpdate();
					}
				})
			);

			disposables.push(
				vscode.window.onDidChangeTextEditorSelection(event => {
					if (event.textEditor.document.uri.toString() === document.uri.toString()) {
						scheduleUpdate();
					}
				}),
				// A hidden webview loses its page; draw again when it is shown.
				webviewPanel.onDidChangeViewState(() => {
					if (webviewPanel.visible) {
						lastPosted = undefined;
						void update();
					}
				})
			);

			webviewPanel.onDidDispose(() => {
				if (timer) {
					clearTimeout(timer);
					timer = undefined;
				}
				for (const d of disposables) {
					d.dispose();
				}
			});

			void update();
		}
	};

	context.subscriptions.push(
		vscode.window.registerCustomEditorProvider(viewType, provider),
		vscode.commands.registerCommand('opaqueGraph.toggle', async () => {
			rememberCursor();
			const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
			const input = tab?.input;
			if (input instanceof vscode.TabInputCustom && input.viewType === viewType) {
				await vscode.commands.executeCommand('vscode.openWith', input.uri, 'default');
			} else if (input instanceof vscode.TabInputText) {
				await vscode.commands.executeCommand('vscode.openWith', input.uri, viewType);
			} else {
				return;
			}
			// Swap in place: the other view of the same document replaces this tab.
			await vscode.window.tabGroups.close(tab!, true);
		}),
		vscode.commands.registerCommand('opaqueGraph.openToSide', async () => {
			rememberCursor();
			const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
			if (input instanceof vscode.TabInputText) {
				await vscode.commands.executeCommand('vscode.openWith', input.uri, viewType, vscode.ViewColumn.Beside);
			}
		})
	);
}

export function deactivate() { }
