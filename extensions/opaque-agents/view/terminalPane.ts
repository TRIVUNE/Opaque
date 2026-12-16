/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// One terminal pane: a header and a Ghostty surface attached to its own `hc` terminal. A hidden pane (another tab, or
// zoomed away) stays attached and keeps writing the output, so the program is never resized or redrawn for it; its
// surface only stops drawing. A pane that is released (closed, waiting for undo) lets go of its surface and stream.

import type { WebviewMessage } from '../src/bridge.ts';
import type { GhosttyTheme } from './ghostty/core.ts';
import { GhosttyTerminalSurface } from './ghostty/surface.ts';
import { encodeWin32Input, Win32ModeTracker } from './ghostty/win32Input.ts';
import { folderName, paneName } from './names.ts';
import type { Pane } from './pane.ts';
import type { Rect } from './splitTree.ts';

/** The height of a pane's header. */
export const headerHeight = 24;
const minCols = 2;
const minRows = 1;
/** The label of a terminal that holds the name the user typed. */
export const nameLabel = 'opx.name';

const theme: GhosttyTheme = {
	foreground: { r: 204, g: 204, b: 204 },
	background: { r: 20, g: 20, b: 20 },
	cursor: { r: 204, g: 204, b: 204 },
};

const encoder = new TextEncoder();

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

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
	const created = document.createElement(tag);
	created.className = className;
	if (text !== undefined) {
		created.textContent = text;
	}
	return created;
}

/** What a terminal pane needs of the workspace around it. */
export interface TerminalPaneEvents {
	send(message: WebviewMessage): void;
	notice(text: string): void;
	/** A drag is on: a new size waits until it ends. */
	isDragging(): boolean;
	/** The surface's key hook: false keeps the key from the terminal. */
	beforeKey(event: KeyboardEvent): boolean;
	/** Whether this pane is the one that should have the keyboard. */
	wantsFocus(paneId: string): boolean;
	/** The pointer went down in the pane. */
	activate(paneId: string): void;
	close(paneId: string): void;
	rename(pane: TerminalPane): void;
	headerPointerDown(pane: TerminalPane, event: PointerEvent): void;
}

/** A terminal of `hc` in the workspace. */
export class TerminalPane implements Pane {
	readonly id: string;
	readonly address: string;
	readonly number: number;
	userName?: string;
	title?: string;
	cwd?: string;
	ended = false;
	readonly element: HTMLElement;
	/** The name in the header: the target of the rename box. */
	readonly nameElement: HTMLElement;
	private readonly folderElement: HTMLElement;
	private readonly body: HTMLElement;
	private readonly events: TerminalPaneEvents;
	private surface?: GhosttyTerminalSurface;
	/** A surface is being made. */
	private creating = false;
	/** The pane is shown, so a surface should exist and draw. */
	private visible = false;
	/** Attached: the extension has its stream, so messages for it are valid. */
	private live = false;
	private disposed = false;
	private decoder = new TextDecoder('utf-8');
	private win32 = new Win32ModeTracker();
	private lastSent?: { readonly cols: number; readonly rows: number };
	private pending?: { readonly cols: number; readonly rows: number };

	constructor(id: string, address: string, number: number, events: TerminalPaneEvents) {
		this.id = id;
		this.address = address;
		this.number = number;
		this.events = events;
		this.element = element('div', 'pane');
		const header = element('div', 'header');
		this.nameElement = element('span', 'name');
		this.folderElement = element('span', 'folder');
		const close = element('button', 'close', '×');
		close.title = 'Close';
		header.append(this.nameElement, this.folderElement, close);
		this.body = element('div', 'body');
		const edge = element('div', 'edge');
		this.element.append(header, this.body, edge);
		close.addEventListener('click', event => { event.stopPropagation(); events.close(id); });
		close.addEventListener('pointerdown', event => event.stopPropagation());
		header.addEventListener('dblclick', event => { if (event.target !== close) { events.rename(this); } });
		header.addEventListener('pointerdown', event => events.headerPointerDown(this, event));
		this.element.addEventListener('pointerdown', () => events.activate(id), true);
	}

	/** The pane shows in the active tab and its surface draws. */
	get isVisible(): boolean {
		return this.visible;
	}

	/** The name of the pane before duplicates are numbered. */
	displayName(): string {
		return paneName({ userName: this.userName, title: this.title, folder: folderName(this.cwd), number: this.number });
	}

	/** Writes the header: the name (numbered by the workspace when automatic names repeat) and the folder. */
	setNames(name: string): void {
		this.nameElement.textContent = this.ended ? `${name} (ended)` : name;
		const folder = folderName(this.cwd);
		this.folderElement.textContent = folder !== undefined && folder !== this.displayName() ? folder : '';
	}

	setFocused(focused: boolean, alone: boolean): void {
		this.element.classList.toggle('focused', focused);
		this.element.classList.toggle('alone', alone);
	}

	/** Takes what `terminal.get` knows. */
	applyInfo(info: { cwd?: string; title?: string; labels?: Record<string, string> }): void {
		this.cwd = info.cwd ?? this.cwd;
		this.title = info.title || this.title;
		const name = info.labels?.[nameLabel];
		this.userName = name !== undefined && name !== '' ? name : this.userName;
	}

	/** Takes a notification of `hc`. Returns whether the header may have changed. */
	applyEvent(type: string | undefined, data: Record<string, unknown>): boolean {
		if (type === 'title' && typeof data.title === 'string') {
			this.title = data.title;
		} else if (type === 'labels' && typeof data.labels === 'object' && data.labels !== null) {
			const name = (data.labels as Record<string, unknown>)[nameLabel];
			this.userName = typeof name === 'string' && name !== '' ? name : undefined;
		} else if (type === 'foreground' && typeof data.cwd === 'string') {
			this.cwd = data.cwd;
		} else if (type === 'finished') {
			this.ended = true;
		} else {
			return false;
		}
		return true;
	}

	// ----- the Pane interface --------------------------------------------------------------------------------

	show(): void {
		if (this.disposed) {
			return;
		}
		this.visible = true;
		this.element.hidden = false;
		if (this.surface !== undefined) {
			// Back from hidden: it draws again and fits its rectangle; a size change reaches the program once.
			this.surface.setVisible(true);
		} else {
			void this.ensureSurface();
		}
	}

	hide(): void {
		this.visible = false;
		this.surface?.setVisible(false);
		this.element.hidden = true;
	}

	resize(rect: Rect): void {
		const style = this.element.style;
		style.left = `${rect.x}px`;
		style.top = `${rect.y}px`;
		style.width = `${rect.width}px`;
		style.height = `${rect.height}px`;
		this.body.style.height = `${Math.max(rect.height - headerHeight, 0)}px`;
	}

	focus(): void {
		this.surface?.focus();
	}

	dispose(): void {
		this.release();
		this.disposed = true;
	}

	/** Stops drawing and detaches the stream, and takes the element out of the stage. The program keeps running. */
	release(): void {
		this.visible = false;
		this.element.remove();
		const surface = this.surface;
		if (surface === undefined) {
			return;
		}
		this.surface = undefined;
		if (this.live) {
			this.live = false;
			this.events.send({ type: 'detach', paneId: this.id });
		}
		surface.dispose();
	}

	// ----- the stream ----------------------------------------------------------------------------------------

	/** Bytes of the terminal. Credit goes back only after the surface wrote them, hidden or not. */
	output(bytes: ArrayBuffer): void {
		if (this.surface === undefined || !this.live) {
			return;
		}
		const text = this.decoder.decode(new Uint8Array(bytes), { stream: true });
		this.win32.feed(text);
		this.surface.write(text);
		this.events.send({ type: 'consumed', paneId: this.id, count: bytes.byteLength });
	}

	/** The stream ended, or could not start. */
	streamClosed(): void {
		this.live = false;
		this.ended = true;
	}

	private async ensureSurface(): Promise<void> {
		if (this.surface !== undefined || this.creating || this.disposed) {
			return;
		}
		this.creating = true;
		this.decoder = new TextDecoder('utf-8');
		this.win32 = new Win32ModeTracker();
		try {
			const surface = await GhosttyTerminalSurface.create(this.body, {
				theme,
				onData: data => this.sendInput(textBytes(data)),
				onBinary: data => this.sendInput(binaryBytes(data)),
				onReply: data => { if (this.live) { this.events.send({ type: 'reply', paneId: this.id, bytes: textBytes(data) }); } },
				onResize: (cols, rows) => this.settleSize(cols, rows),
				onSelectionChange: () => { },
				beforeKey: event => this.events.beforeKey(event),
				onLinkActivate: () => { },
				encodeKey: (event, down) => this.win32.isOn ? encodeWin32Input({ code: event.code, key: event.key, shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, altKey: event.altKey, down }) : undefined,
			});
			this.creating = false;
			if (!this.visible || this.disposed) {
				surface.dispose();
				return;
			}
			this.surface = surface;
			const cols = Math.max(surface.cols, minCols);
			const rows = Math.max(surface.rows, minRows);
			this.lastSent = { cols, rows };
			this.pending = undefined;
			this.live = true;
			this.events.send({ type: 'attach', paneId: this.id, address: this.address, cols, rows });
			if (this.events.wantsFocus(this.id)) {
				surface.focus();
			}
		} catch (error) {
			this.creating = false;
			this.events.notice(`The terminal could not start: ${error instanceof Error ? error.message : String(error)}`);
		}
	}

	private sendInput(bytes: ArrayBuffer): void {
		if (this.live) {
			this.events.send({ type: 'input', paneId: this.id, bytes });
		}
	}

	/** The program hears the new size once it settles: never in the middle of a drag, never while hidden, never below 2 by 1. */
	private settleSize(cols: number, rows: number): void {
		if (!this.live || !this.visible) {
			return;
		}
		if (this.events.isDragging()) {
			this.pending = { cols, rows };
			return;
		}
		this.sendSize(cols, rows);
	}

	private sendSize(cols: number, rows: number): void {
		this.pending = undefined;
		if (cols < minCols || rows < minRows || (this.lastSent?.cols === cols && this.lastSent.rows === rows)) {
			return;
		}
		this.lastSent = { cols, rows };
		this.events.send({ type: 'resize', paneId: this.id, cols, rows });
	}

	/** Sends the grid the surface has now, if the program has not heard it. Hidden panes send nothing. */
	settle(): void {
		if (this.live && this.visible && this.surface !== undefined) {
			this.sendSize(this.surface.cols, this.surface.rows);
		}
	}

	/** After a drag: sends the size that waited. */
	flushPending(): void {
		if (this.pending !== undefined && this.live && this.visible) {
			this.sendSize(this.pending.cols, this.pending.rows);
		}
	}
}
