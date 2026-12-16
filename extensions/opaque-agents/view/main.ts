/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The Agents webview: one terminal drawn by Ghostty's engine. The extension holds the `hc` connection and
// relays: output comes in as bytes, typed input goes out as bytes, and the extension returns flow-control credit
// only after this page confirms that it wrote the bytes.

import type { ExtensionMessage, WebviewMessage } from '../src/bridge.ts';
import { assetUrls } from './ghostty/compat.ts';
import type { GhosttyTheme } from './ghostty/core.ts';
import { GhosttyTerminalSurface } from './ghostty/surface.ts';
import { encodeWin32Input, Win32ModeTracker } from './ghostty/win32Input.ts';

declare function acquireVsCodeApi(): { postMessage(message: WebviewMessage): void };

const vscode = acquireVsCodeApi();
const app = document.getElementById('app') as HTMLElement;
const encoder = new TextEncoder();
assetUrls.ghosttyWasm = app.dataset.wasm ?? '';
assetUrls.ghosttyWritePtyWasm = app.dataset.writePty ?? '';
assetUrls.symbolsFont = app.dataset.font ?? '';

const theme: GhosttyTheme = {
	foreground: { r: 204, g: 204, b: 204 },
	background: { r: 24, g: 24, b: 24 },
	cursor: { r: 204, g: 204, b: 204 },
};

/** Text that the terminal's keys and answers send: UTF-16 text, or bytes with one unit per byte. */
function textBytes(text: string): ArrayBuffer {
	return encoder.encode(text).buffer as ArrayBuffer;
}

function binaryBytes(data: string): ArrayBuffer {
	const bytes = new Uint8Array(data.length);
	for (let index = 0; index < data.length; index++) {
		bytes[index] = data.charCodeAt(index) & 0xff;
	}
	return bytes.buffer;
}

/** Shows one line of text and a Retry button. */
function showProblem(text: string): void {
	surface?.dispose();
	surface = undefined;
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

let surface: GhosttyTerminalSurface | undefined;
let paneId = '';
let decoder = new TextDecoder('utf-8');
let win32 = new Win32ModeTracker();

async function start(address: string, id: string): Promise<void> {
	paneId = id;
	decoder = new TextDecoder('utf-8');
	win32 = new Win32ModeTracker();
	app.replaceChildren();
	const created = await GhosttyTerminalSurface.create(app, {
		theme,
		onData: data => vscode.postMessage({ type: 'input', paneId: id, bytes: textBytes(data) }),
		onBinary: data => vscode.postMessage({ type: 'input', paneId: id, bytes: binaryBytes(data) }),
		onReply: data => vscode.postMessage({ type: 'reply', paneId: id, bytes: textBytes(data) }),
		onResize: (cols, rows) => vscode.postMessage({ type: 'resize', paneId: id, cols, rows }),
		onSelectionChange: () => { },
		beforeKey: () => true,
		onLinkActivate: () => { },
		encodeKey: (event, down) => win32.isOn ? encodeWin32Input({ code: event.code, key: event.key, shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, altKey: event.altKey, down }) : undefined,
	});
	surface = created;
	// The surface measured itself in create(): ask for exactly that size.
	vscode.postMessage({ type: 'attach', paneId: id, address, cols: created.cols, rows: created.rows });
	created.focus();
}

window.addEventListener('message', (event: MessageEvent<ExtensionMessage>) => {
	const message = event.data;
	switch (message.type) {
		case 'start':
			start(message.address, message.paneId).catch(error => showProblem(`The terminal could not start: ${error instanceof Error ? error.message : String(error)}`));
			break;
		case 'output': {
			if (message.paneId !== paneId || surface === undefined) {
				break;
			}
			const text = decoder.decode(new Uint8Array(message.bytes), { stream: true });
			win32.feed(text);
			surface.write(text);
			// The bytes are written: only now the extension may give the program more credit.
			vscode.postMessage({ type: 'consumed', paneId: message.paneId, count: message.bytes.byteLength });
			break;
		}
		case 'closed':
			if (message.paneId === paneId) {
				showProblem(`The terminal ended: ${message.reason}`);
			}
			break;
		case 'failed':
			showProblem(message.text);
			break;
	}
});

vscode.postMessage({ type: 'retry' });
