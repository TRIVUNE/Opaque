/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// One terminal pane: a header and a Ghostty surface attached to its own `hc` terminal. A hidden pane (another tab, or
// zoomed away) stays attached and keeps writing the output, so the program is never resized or redrawn for it; its
// surface only stops drawing. A pane that is released (closed, waiting for undo) lets go of its surface and stream.

import type { WebviewMessage } from '../src/bridge.ts';
import { element, icon, icons, paintProgramIcon, type IconShape } from './dom.ts';
import { FaceSwitch, type FaceFindResult, type FaceOpenResult } from './faceSwitch.ts';
import { GhosttyTerminalSurface } from './ghostty/surface.ts';
import { encodeWin32Input, Win32ModeTracker } from './ghostty/win32Input.ts';
import { folderName, paneName, withoutNumber } from './names.ts';
import type { Pane } from './pane.ts';
import { programIcon } from './programIcons.ts';
import type { Rect } from './splitTree.ts';
import { effectiveState, parseStatus, programName, statusWords, type PaneStatus, type PaneSummary, type StatusState } from './status.ts';
import { buildTheme } from './theme.ts';

/** The height of a pane's header. */
export const headerHeight = 34;
/** The space between panes and around the stage: each pane gives up half of it on every side. */
export const paneGap = 0;
/** The font of the terminals. */
const terminalFont = { family: 'Cascadia Mono, Cascadia Code, Consolas, monospace', size: 13 };
const minCols = 2;
const minRows = 1;
/** The label of a terminal that holds the name the user typed. */
export const nameLabel = 'opx.name';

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

/** What a terminal pane needs of the workspace around it. */
export interface TerminalPaneEvents {
	send(message: WebviewMessage): void;
	notice(text: string): void;
	faceFind(paneId: string): Promise<FaceFindResult>;
	faceOpen(paneId: string, session: string, again: boolean): Promise<FaceOpenResult>;
	/** The chat page's origin: messages from any other frame are not its. */
	readonly pageUrl: string;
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
	/** A header button: split this pane, on its right or below it. */
	split(paneId: string, direction: 'right' | 'below'): void;
	/** A header button: show or hide the tools bar. It is about the focused pane, which a press on a header makes this one. */
	toggleTools(): void;
	zoom(paneId: string): void;
	headerPointerDown(pane: TerminalPane, event: PointerEvent): void;
	/** The pane switched face, so its name and program line changed. */
	faceChanged(): void;
}

/** A terminal of `hc` in the workspace. */
export class TerminalPane implements Pane {
	readonly id: string;
	readonly address: string;
	readonly number: number;
	userName?: string;
	title?: string;
	cwd?: string;
	/** The foreground program's name, as `hc` reports it. */
	program?: string;
	/** What the program reports about itself. */
	status?: PaneStatus;
	/** The `status_ms` of the done status the user has seen. */
	seenMs?: number;
	ended = false;
	readonly element: HTMLElement;
	/** The name in the header: the target of the rename box. */
	readonly nameElement: HTMLElement;
	private shownName = '';
	/** The fields an event set since the last `beginInfo`. */
	private readonly touched = new Set<'status' | 'foreground' | 'title' | 'labels'>();
	private readonly subElement: HTMLElement;
	private readonly iconElement: HTMLElement;
	private readonly capsule: HTMLElement;
	private readonly body: HTMLElement;
	/** The surface's mount: the body, less the space between the text and the pane's edge. */
	private readonly mount: HTMLElement;
	private readonly events: TerminalPaneEvents;
	private readonly terminalButton: HTMLButtonElement;
	private readonly chatButton: HTMLButtonElement;
	private readonly toolsButton: HTMLButtonElement;
	private switchFace: FaceSwitch;
	/** The title when the pane left its terminal: the chat keeps it while the shell sets its own. */
	private faceTitle?: string;
	private chatFrame?: HTMLIFrameElement;
	private chatListener?: (event: MessageEvent) => void;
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
		this.iconElement = element('span', 'pico');
		this.nameElement = element('span', 'name');
		this.subElement = element('span', 'sub');
		const actions = element('span', 'acts');
		const addButton = (label: string, shapes: readonly IconShape[], run: () => void): HTMLButtonElement => {
			const button = element('button', 'b');
			button.title = label;
			button.setAttribute('aria-label', label);
			button.append(icon(shapes));
			button.addEventListener('click', event => { event.stopPropagation(); run(); this.paintFaces(); });
			button.addEventListener('pointerdown', event => event.stopPropagation());
			actions.append(button);
			return button;
		};
		this.terminalButton = addButton('Show Terminal', icons.terminal, () => void this.switchFace.toTerminal());
		this.chatButton = addButton('Show Chat', icons.chat, () => void this.switchFace.toChat());
		this.toolsButton = addButton('Show Tools', icons.tools, () => events.toggleTools());
		addButton('Split Right', icons.splitRight, () => events.split(id, 'right'));
		addButton('Split Below', icons.splitBelow, () => events.split(id, 'below'));
		addButton('Zoom', icons.zoom, () => events.zoom(id));
		addButton('Close', icons.close, () => events.close(id));
		header.append(this.iconElement, this.nameElement, this.subElement, actions);
		this.body = element('div', 'body');
		this.mount = element('div', 'term');
		this.body.append(this.mount);
		this.capsule = element('div', 'cap');
		this.capsule.hidden = true;
		this.element.append(header, this.body, this.capsule);
		this.switchFace = this.makeFaceSwitch();
		this.paintFaces();
		header.addEventListener('dblclick', event => { if ((event.target as HTMLElement).closest('button') === null) { events.rename(this); } });
		header.addEventListener('pointerdown', event => events.headerPointerDown(this, event));
		this.element.addEventListener('pointerdown', () => events.activate(id), true);
	}

	private makeFaceSwitch(): FaceSwitch {
		return new FaceSwitch(this.id, {
			find: paneId => this.events.faceFind(paneId),
			open: (paneId, session, again) => this.events.faceOpen(paneId, session, again),
			typeText: text => this.sendInput(textBytes(text)),
			showChat: (url, name) => this.showChat(url, name),
			removeChat: () => this.removeChat(),
			notice: text => this.events.notice(text),
			wait: ms => new Promise<void>(resolve => { window.setTimeout(resolve, ms); }),
			changed: face => {
				if (face.kind === 'ending') {
					this.faceTitle = this.title;
				}
				this.paintFaces();
				this.events.faceChanged();
			},
		});
	}

	/** Marks the button of the face the pane shows now. */
	private paintFaces(): void {
		const kind = this.switchFace.face.kind;
		this.terminalButton.classList.toggle('on', kind === 'terminal');
		this.chatButton.classList.toggle('on', kind === 'chat');
	}

	/** Marks the tools button while the tools bar is shown. */
	setToolsShown(shown: boolean): void {
		this.toolsButton.classList.toggle('on', shown);
	}

	/** The program the pane is about: in its chat face it is Claude's, although the terminal holds only the shell. */
	private get shownProgram(): string | undefined {
		return this.switchFace.face.kind === 'terminal' ? this.program : 'claude';
	}

	/** Shows the chat in a frame over the terminal, with the name the page needs before it loads the url. */
	private showChat(url: string, name: string): void {
		this.removeChat();
		const frame = document.createElement('iframe');
		frame.className = 'chat';
		frame.setAttribute('name', name);
		const listener = (event: MessageEvent): void => {
			if (event.source === frame.contentWindow && event.origin === this.events.pageUrl) {
				void this.switchFace.frameMessage(event.data);
			}
		};
		window.addEventListener('message', listener);
		this.chatFrame = frame;
		this.chatListener = listener;
		this.mount.style.visibility = 'hidden';
		frame.src = url;
		this.body.append(frame);
	}

	/** Takes the chat frame away and lets the terminal draw again. */
	private removeChat(): void {
		if (this.chatFrame === undefined) {
			return;
		}
		if (this.chatListener !== undefined) {
			window.removeEventListener('message', this.chatListener);
		}
		this.chatFrame.remove();
		this.chatFrame = undefined;
		this.chatListener = undefined;
		this.mount.style.visibility = '';
	}

	/** The pane shows in the active tab and its surface draws. */
	get isVisible(): boolean {
		return this.visible;
	}

	/** The name of the pane before duplicates are numbered. */
	displayName(): string {
		return paneName({ userName: this.userName, title: this.switchFace.face.kind === 'terminal' ? this.title : this.faceTitle, folder: folderName(this.cwd), number: this.number });
	}

	/** Writes the header: the name (numbered by the workspace when automatic names repeat), the program and folder, and the status. */
	setNames(name: string): void {
		this.shownName = name;
		this.nameElement.textContent = this.ended ? `${name} (ended)` : name;
		this.subElement.textContent = this.subtitle(name);
		this.paintStatus();
	}

	/** The program and the folder, as "program  folder"; each is left out when it is the name. */
	subtitle(name: string): string {
		const folder = folderName(this.cwd);
		const program = programName(this.shownProgram);
		return [program !== name ? program : '', folder !== undefined && folder !== name && folder !== withoutNumber(name) ? folder : ''].filter(part => part !== '').join('  ');
	}

	/** The state to show: a done status the user has seen counts as idle. */
	get state(): StatusState {
		return effectiveState(this.status, this.seenMs);
	}

	/** What the lists show of this pane. */
	summary(): PaneSummary {
		return { id: this.id, name: this.shownName, subtitle: this.subtitle(this.shownName), state: this.state, status: this.status, program: programName(this.shownProgram), programKey: this.shownProgram, folder: folderName(this.cwd) };
	}

	/** The program's icon and the capsule: the capsule only for a program that needs the user, and for a done status not seen yet. */
	private paintStatus(): void {
		const state = this.state;
		paintProgramIcon(this.iconElement, programIcon(this.shownProgram, this.status?.app));
		const loud = state === 'blocked' || state === 'error' || state === 'done';
		this.capsule.hidden = !loud || this.status === undefined;
		this.capsule.classList.toggle('need', state === 'blocked' || state === 'error');
		this.capsule.textContent = this.status === undefined ? '' : statusWords(this.status);
	}

	setFocused(focused: boolean): void {
		this.element.classList.toggle('focused', focused);
	}

	/**
	 * Starts a `terminal.get` request. A field that an event sets after this call keeps the event's value: the reply was
	 * asked for before the event and would bring back the older one.
	 */
	beginInfo(): void {
		this.touched.clear();
	}

	/** Takes what `terminal.get` knows, except the fields an event set since `beginInfo`. */
	applyInfo(info: { cwd?: string; title?: string; labels?: Record<string, string>; status?: unknown; status_ms?: unknown; foreground?: { name?: unknown; cwd?: unknown } | null }): void {
		if (!this.touched.has('foreground')) {
			// The terminal's `cwd` is where it started; the foreground program's is where it is now.
			this.cwd = (typeof info.foreground?.cwd === 'string' ? info.foreground.cwd : info.cwd) ?? this.cwd;
			this.program = typeof info.foreground?.name === 'string' ? info.foreground.name : this.program;
		}
		if (!this.touched.has('status')) {
			this.setStatus(parseStatus(info.status, info.status_ms));
		}
		if (!this.touched.has('title')) {
			this.title = info.title || this.title;
		}
		if (!this.touched.has('labels')) {
			const name = info.labels?.[nameLabel];
			this.userName = name !== undefined && name !== '' ? name : this.userName;
		}
	}

	/** Sets the status; a status that is not done forgets that the user saw a done one. */
	private setStatus(status: PaneStatus | undefined): void {
		this.status = status;
		if (status?.state !== 'done') {
			this.seenMs = undefined;
		}
	}

	/** Takes a notification of `hc`. Returns whether the header may have changed. */
	applyEvent(type: string | undefined, data: Record<string, unknown>): boolean {
		if (type === 'title' && typeof data.title === 'string') {
			this.title = data.title;
			this.touched.add('title');
		} else if (type === 'labels' && typeof data.labels === 'object' && data.labels !== null) {
			const name = (data.labels as Record<string, unknown>)[nameLabel];
			this.userName = typeof name === 'string' && name !== '' ? name : undefined;
			this.touched.add('labels');
		} else if (type === 'status') {
			this.setStatus(parseStatus(data.status, data.status_ms));
			this.touched.add('status');
		} else if (type === 'foreground') {
			this.cwd = typeof data.cwd === 'string' ? data.cwd : this.cwd;
			this.program = typeof data.name === 'string' ? data.name : undefined;
			this.touched.add('foreground');
		} else if (type === 'finished') {
			// An ended program is neither working nor waiting.
			this.ended = true;
			this.setStatus(undefined);
			this.touched.add('status');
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
		// The split tree tiles the stage exactly: the gap between panes comes from giving up half of it on every side.
		const inset = paneGap / 2;
		const width = Math.max(rect.width - paneGap, 0);
		const height = Math.max(rect.height - paneGap, 0);
		const style = this.element.style;
		style.left = `${rect.x + inset}px`;
		style.top = `${rect.y + inset}px`;
		style.width = `${width}px`;
		style.height = `${height}px`;
		this.body.style.height = `${Math.max(height - headerHeight, 0)}px`;
	}

	focus(): void {
		if (this.chatFrame !== undefined) {
			this.chatFrame.focus();
		} else {
			this.surface?.focus();
		}
	}

	dispose(): void {
		this.release();
		this.disposed = true;
	}

	/** Stops drawing and detaches the stream, and takes the element out of the stage. The program keeps running. */
	release(): void {
		this.visible = false;
		// A closed pane can come back with undo: it gets a fresh switch, on its terminal face.
		this.switchFace.dispose();
		this.switchFace = this.makeFaceSwitch();
		this.removeChat();
		this.paintFaces();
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
			const surface = await GhosttyTerminalSurface.create(this.mount, {
				theme: buildTheme(variable => getComputedStyle(document.documentElement).getPropertyValue(variable)),
				font: terminalFont,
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
