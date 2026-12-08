/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { addArgument, deleteBox, insertCall, removeArgument, renameInlet, type TextEdit } from './edit.ts';
import type { Box, Graph } from './graph.ts';
import { grammarFor, type LanguageTable, tableFor } from './languages.ts';
import { layoutGraph } from './layout.ts';
import { loadLanguage, readGraph, withTree } from './reader.ts';
import { renderGraph } from './render.ts';
import { buildHtml } from './webview.ts';

const viewType = 'opaqueGraph.graph';

/** A message the page posts. Only these shapes are acted on. */
type PageMessage =
	| { type: 'connect'; to: number; name: string; inlet: string | undefined }
	| { type: 'deleteCord'; to: number; name: string }
	| { type: 'deleteBox'; box: number }
	| { type: 'add'; after: number }
	| { type: 'open'; box: number; reveal: boolean }
	| { type: 'back'; depth: number };

/** The graph read from one document version, and the boxes the page has opened. */
interface GraphState {
	language: TreeSitter.Language;
	table: LanguageTable;
	top: Graph;
	version: number; // the document version the graph was read from
	path: number[];  // ids of the opened boxes, outermost first
}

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

			let state: GraphState | undefined;
			let lastPosted: string | undefined;
			let timer: ReturnType<typeof setTimeout> | undefined;
			const disposables: vscode.Disposable[] = [];

			const post = (message: { type: 'graph'; title: string; svg: string; path: string[] } | { type: 'message'; text: string }): void => {
				const key = JSON.stringify(message);
				if (key === lastPosted) {
					return;
				}
				lastPosted = key;
				webviewPanel.webview.postMessage(message);
			};

			// Draws the shown graph: the top graph, then the first branch of each opened box.
			const redraw = (): void => {
				if (!state) {
					return;
				}
				const opened = openedBoxes(state.top, state.path);
				state.path = opened.map(box => box.id);
				const graph = shownGraph(state.top, opened);
				const svg = renderGraph(graph, layoutGraph(graph));
				post({ type: 'graph', title: graph.name, svg, path: [state.top.name, ...opened.map(box => box.label)] });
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
					state = undefined;
					post({ type: 'message', text: vscode.l10n.t('No graph view for {0} yet.', document.languageId) });
					return;
				}
				const table = tableFor(document.languageId, lang, document.fileName);
				const offset = offsetByUri.get(document.uri.toString()) ?? 0;
				const graph = readGraph(document.getText(), lang, table, offset);
				if (!graph) {
					state = undefined;
					post({ type: 'message', text: vscode.l10n.t('No function at the cursor.') });
					return;
				}
				state = { language: lang, table, top: graph, version: document.version, path: state?.path ?? [] };
				redraw();
			};

			// Acts on one page message with one text edit. Ignored while the document has changed since the graph was read.
			const act = async (message: PageMessage): Promise<void> => {
				const current = state;
				if (!current || current.version !== document.version) {
					return;
				}
				const { language, table, top } = current;
				const opened = openedBoxes(top, current.path);
				const shown = shownGraph(top, opened);
				const boxById = (id: number): Box | undefined => shown.boxes.find(box => box.id === id);
				const source = document.getText();
				switch (message.type) {
					case 'connect': {
						const toBox = boxById(message.to);
						if (!toBox) {
							return;
						}
						const { name, inlet } = message;
						if (inlet !== undefined) {
							const edits = withTree(source, language, root => renameInlet(root, table, toBox, inlet, name));
							if (edits) {
								await applyEdits(document, edits);
							}
							return;
						}
						const result = withTree(source, language, root => ({ edits: addArgument(root, table, toBox, name) }));
						if (!result) {
							return;
						}
						if (!result.edits) {
							void vscode.window.showInformationMessage(vscode.l10n.t('{0} has no call to pass {1} to.', toBox.label, name));
							return;
						}
						await applyEdits(document, result.edits);
						return;
					}
					case 'deleteCord': {
						const toBox = boxById(message.to);
						if (!toBox) {
							return;
						}
						const { name } = message;
						const result = withTree(source, language, root => ({ edits: removeArgument(root, table, toBox, name) }));
						if (!result) {
							return;
						}
						if (!result.edits) {
							void vscode.window.showInformationMessage(vscode.l10n.t('{0} is used inside an expression in {1}; change it in the code.', name, toBox.label));
							return;
						}
						await applyEdits(document, result.edits);
						return;
					}
					case 'deleteBox': {
						const box = boxById(message.box);
						if (!box || box.id === 0) {
							return;
						}
						const result = withTree(source, language, root => ({ edits: deleteBox(source, root, table, box) }));
						if (result && !result.edits) {
							void vscode.window.showInformationMessage(vscode.l10n.t('{0} is inside another call; change it in the code.', box.label));
							return;
						}
						if (result?.edits) {
							await applyEdits(document, result.edits);
						}
						return;
					}
					case 'add': {
						const after = boxById(message.after);
						if (!after) {
							return;
						}
						const callee = (await pickCallee(document.uri))?.trim();
						if (!callee) {
							return;
						}
						const input = await vscode.window.showInputBox({ prompt: vscode.l10n.t('Name for its result (leave empty for none)') });
						if (input === undefined) {
							return;
						}
						// The text may have changed while the user picked: the boxes would be stale.
						if (document.version !== current.version) {
							return;
						}
						const result = input.trim() || undefined;
						const firstStatement = shown.boxes.find(box => box.id > 0);
						const edits = withTree(source, language, root => insertCall(source, root, table, after, firstStatement, callee, after.outlets, result));
						if (edits) {
							await applyEdits(document, edits);
						}
						return;
					}
					case 'open': {
						const box = boxById(message.box);
						if (!box) {
							return;
						}
						if (message.reveal) {
							await showCode(document, box);
							return;
						}
						if (box.branches?.length) {
							current.path = [...current.path, box.id];
							redraw();
							return;
						}
						if (await openCallee(document, box, offsetByUri)) {
							// A callee in this file reopens this same tab, which shows nothing new on its own: read again at its offset.
							current.path = [];
							void update();
						} else {
							await showCode(document, box);
						}
						return;
					}
					case 'back':
						current.path = current.path.slice(0, message.depth);
						redraw();
						return;
				}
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
				}),
				webviewPanel.webview.onDidReceiveMessage((value: unknown) => {
					const message = parsePageMessage(value);
					if (message) {
						void act(message);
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

/** Reads a page message; undefined when its shape is not one the extension acts on. */
function parsePageMessage(value: unknown): PageMessage | undefined {
	if (typeof value !== 'object' || value === null) {
		return undefined;
	}
	const { type, to, box, after, depth, name, inlet, reveal } = value as Record<string, unknown>;
	switch (type) {
		case 'connect':
			if (!isId(to) || typeof name !== 'string' || !isOptionalString(inlet)) {
				return undefined;
			}
			return { type: 'connect', to, name, inlet };
		case 'deleteCord':
			if (!isId(to) || typeof name !== 'string') {
				return undefined;
			}
			return { type: 'deleteCord', to, name };
		case 'deleteBox':
			return isId(box) ? { type: 'deleteBox', box } : undefined;
		case 'add':
			return isId(after) ? { type: 'add', after } : undefined;
		case 'open':
			return isId(box) && typeof reveal === 'boolean' ? { type: 'open', box, reveal } : undefined;
		case 'back':
			return isId(depth) ? { type: 'back', depth } : undefined;
		default:
			return undefined;
	}
}

function isId(value: unknown): value is number {
	return typeof value === 'number' && Number.isInteger(value);
}

function isOptionalString(value: unknown): value is string | undefined {
	return value === undefined || typeof value === 'string';
}

/** The boxes opened along `ids`, outermost first. Stops at the first id that is no box with branches. */
function openedBoxes(top: Graph, ids: readonly number[]): Box[] {
	const opened: Box[] = [];
	let graph = top;
	for (const id of ids) {
		const box = graph.boxes.find(entry => entry.id === id);
		const next = box?.branches?.[0]?.graph;
		if (!box || !next) {
			break;
		}
		opened.push(box);
		graph = next;
	}
	return opened;
}

/** The graph the page shows: the top graph, or the first branch of the last opened box. */
function shownGraph(top: Graph, opened: readonly Box[]): Graph {
	return opened.at(-1)?.branches?.[0]?.graph ?? top;
}

/** Replaces each range of the document with its text, as one edit so that one undo step reverts it. */
async function applyEdits(document: vscode.TextDocument, edits: readonly TextEdit[]): Promise<void> {
	if (edits.length === 0) {
		return;
	}
	const workspaceEdit = new vscode.WorkspaceEdit();
	for (const edit of edits) {
		workspaceEdit.replace(document.uri, new vscode.Range(document.positionAt(edit.start), document.positionAt(edit.end)), edit.text);
	}
	await vscode.workspace.applyEdit(workspaceEdit);
}

const functionKinds: readonly vscode.SymbolKind[] = [vscode.SymbolKind.Function, vscode.SymbolKind.Method];

/** The function to call: picked from the known functions, or typed when there are none. */
async function pickCallee(uri: vscode.Uri): Promise<string | undefined> {
	const names = await functionNames(uri);
	if (names.length === 0) {
		return vscode.window.showInputBox({ prompt: vscode.l10n.t('Function to add') });
	}
	return vscode.window.showQuickPick(names, { placeHolder: vscode.l10n.t('Function to add') });
}

/** Names of the document's functions first, then those of the workspace, without duplicates. */
async function functionNames(uri: vscode.Uri): Promise<string[]> {
	const documentSymbols = flattenSymbols(await vscode.commands.executeCommand<vscode.DocumentSymbol[]>('vscode.executeDocumentSymbolProvider', uri) ?? []);
	const workspaceSymbols = await vscode.commands.executeCommand<vscode.SymbolInformation[]>('vscode.executeWorkspaceSymbolProvider', '') ?? [];
	const names = [...documentSymbols, ...workspaceSymbols]
		.filter(symbol => functionKinds.includes(symbol.kind))
		.map(symbol => symbol.name);
	return [...new Set(names)];
}

function flattenSymbols(symbols: readonly vscode.DocumentSymbol[]): vscode.DocumentSymbol[] {
	// Some providers answer with SymbolInformation, which has no children.
	return symbols.flatMap(symbol => [symbol, ...flattenSymbols(symbol.children ?? [])]);
}

/** Shows the box's code in a text editor beside the graph. */
async function showCode(document: vscode.TextDocument, box: Box): Promise<void> {
	await vscode.window.showTextDocument(document, {
		viewColumn: vscode.ViewColumn.Beside,
		selection: new vscode.Range(document.positionAt(box.start), document.positionAt(box.end)),
	});
}

/** Opens the definition of the box's callee in the graph view; false when the callee has no definition. */
async function openCallee(document: vscode.TextDocument, box: Box, offsetByUri: Map<string, number>): Promise<boolean> {
	const index = document.getText().indexOf(box.label, box.start);
	if (index < 0 || index >= box.end) {
		return false;
	}
	const definitions = await vscode.commands.executeCommand<(vscode.Location | vscode.LocationLink)[]>('vscode.executeDefinitionProvider', document.uri, document.positionAt(index));
	const target = definitions?.[0];
	if (!target) {
		return false;
	}
	const targetUri = 'targetUri' in target ? target.targetUri : target.uri;
	const targetRange = 'targetRange' in target ? target.targetRange : target.range;
	const targetDocument = await vscode.workspace.openTextDocument(targetUri);
	// The graph view reads this offset when it opens the target.
	offsetByUri.set(targetUri.toString(), targetDocument.offsetAt(targetRange.start));
	await vscode.commands.executeCommand('vscode.openWith', targetUri, viewType);
	return true;
}
