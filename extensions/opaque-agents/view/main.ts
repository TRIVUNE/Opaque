/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The Agents webview: tabs of panes, each pane an `hc` terminal drawn by Ghostty's engine. The extension holds the
// `hc` connection and relays: output comes in as bytes, typed input goes out as bytes, and the extension returns
// flow-control credit only after this page confirms that it wrote the bytes.

import type { ExtensionMessage, WebviewMessage } from '../src/bridge.ts';
import type { FaceFindResult, FaceOpenResult } from './faceSwitch.ts';
import { assetUrls } from './ghostty/compat.ts';
import { Workspace, type ToolsOpenResult, type WorkspaceHost } from './workspace.ts';

declare function acquireVsCodeApi(): { postMessage(message: WebviewMessage): void; getState(): unknown; setState(state: unknown): void };

interface ViewState {
	readonly place?: unknown;
	readonly toolsWidth?: unknown;
}

const vscode = acquireVsCodeApi();
const app = document.getElementById('app') as HTMLElement;
assetUrls.ghosttyWasm = app.dataset.wasm ?? '';
assetUrls.ghosttyWritePtyWasm = app.dataset.writePty ?? '';
assetUrls.symbolsFont = app.dataset.font ?? '';
const pageUrl = app.dataset.page ?? '';

let workspace: Workspace | undefined;
let nextCall = 1;
const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();

/** Reads the persisted webview state. */
function readState(): ViewState {
	return (vscode.getState() as ViewState | undefined) ?? {};
}

/** Answers of the extension to the calls this page made. */
function settle(id: number, value: unknown, error: string | undefined): void {
	const waiting = pending.get(id);
	pending.delete(id);
	if (error !== undefined) {
		waiting?.reject(new Error(error));
	} else {
		waiting?.resolve(value);
	}
}

/** Sends one numbered request to the extension and waits for its result. */
function ask<T>(create: (id: number) => WebviewMessage): Promise<T> {
	const id = nextCall++;
	return new Promise<T>((resolve, reject) => {
		pending.set(id, { resolve: value => resolve(value as T), reject });
		vscode.postMessage(create(id));
	});
}

const host: WorkspaceHost = {
	send: message => vscode.postMessage(message),
	newTerminal: (paneId, cwd) => ask<{ address: string }>(id => ({ type: 'newTerminal', id, paneId, cwd })).then(value => value.address),
	loadPlace: () => {
		const place = readState().place;
		return place === 'sidebar' || place === 'top' ? place : undefined;
	},
	savePlace: place => vscode.setState({ ...readState(), place }),
	call: <T>(method: string, params: object) => ask<T>(id => ({ type: 'call', id, method, params })),
	faceFind: paneId => ask<FaceFindResult>(id => ({ type: 'faceFind', id, paneId })),
	faceOpen: (paneId, session, again) => ask<FaceOpenResult>(id => ({ type: 'faceOpen', id, paneId, session, again })),
	toolsOpen: paneId => ask<ToolsOpenResult>(id => ({ type: 'toolsOpen', id, paneId })),
	openBrowser: () => vscode.postMessage({ type: 'openBrowser' }),
	loadToolsWidth: () => {
		const width = readState().toolsWidth;
		return typeof width === 'number' && Number.isFinite(width) ? width : undefined;
	},
	saveToolsWidth: width => vscode.setState({ ...readState(), toolsWidth: width }),
	pageUrl,
};

/** Shows one line of text and a Retry button. */
function showProblem(text: string): void {
	workspace?.dispose();
	workspace = undefined;
	for (const waiting of pending.values()) {
		waiting.reject(new Error(text));
	}
	pending.clear();
	const line = document.createElement('p');
	line.textContent = text;
	const retry = document.createElement('button');
	retry.textContent = 'Retry';
	retry.addEventListener('click', () => {
		app.replaceChildren();
		// Ask the extension to start: it answers with the terminal to show, or with what is wrong.
		vscode.postMessage({ type: 'retry' });
	});
	app.replaceChildren(line, retry);
}

window.addEventListener('message', (event: MessageEvent<ExtensionMessage>) => {
	// The chat iframe shares the page's origin: a message from it must never answer an extension call.
	if (pageUrl !== '' && event.origin === pageUrl) {
		return;
	}
	const message = event.data;
	switch (message.type) {
		case 'start':
			workspace?.dispose();
			workspace = new Workspace(app, host, { paneId: message.paneId, address: message.address });
			break;
		case 'output':
			workspace?.output(message.paneId, message.bytes);
			break;
		case 'closed':
			workspace?.streamClosed(message.paneId);
			break;
		case 'event':
			if (message.method === 'event') {
				workspace?.event(message.params);
			}
			break;
		case 'result':
			settle(message.id, message.value, message.error);
			break;
		case 'failed':
			showProblem(message.text);
			break;
	}
});

vscode.postMessage({ type: 'retry' });
