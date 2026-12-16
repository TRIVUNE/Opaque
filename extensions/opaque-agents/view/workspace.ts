/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The Agents window's workspace: the tabs (in a sidebar or in a strip on top, drawn by `navigation.ts`) and the active tab's panes. Each pane is a terminal pane
// (`terminalPane.ts`) attached to its own `hc` terminal. A pane of another tab stays attached and keeps writing, but
// does not draw; a closed pane waits 60 s for undo, with the label `opx.closed` on its terminal. The layout is the
// pure split tree of `splitTree.ts`.

import type { WebviewMessage } from '../src/bridge.ts';
import { element } from './dom.ts';
import { Dragger, type DragHost } from './drag.ts';
import type { FaceFindResult, FaceOpenResult } from './faceSwitch.ts';
import { defaultBindings, isModifierKey, PrefixKeys, type ActionName } from './keys.ts';
import { numberDuplicates } from './names.ts';
import { Navigation, type NavigationHost, type Place } from './navigation.ts';
import { showRenameBox } from './rename.ts';
import { equalize, focusDirection, focusPane, holds, insert, layoutDividers, layoutRects, neighbour, remove, toggleZoom, split, type Divider, type TerminalTab } from './splitTree.ts';
import { nameLabel, TerminalPane, type TerminalPaneEvents } from './terminalPane.ts';
import { ToolsBar } from './toolsBar.ts';
import { closedLabel, staleClosed, UndoStack, type ClosedItem } from './undo.ts';

/** The result of opening the tools view for a pane. */
export interface ToolsOpenResult {
	readonly url: string;
	readonly name: string;
	readonly folder: string;
}

/** What the workspace needs of the page around it. */
export interface WorkspaceHost {
	send(message: WebviewMessage): void;
	/** Runs a shell in a new `hc` terminal for the pane, and returns its address. The extension allows the pane to attach it. */
	newTerminal(paneId: string, cwd?: string): Promise<string>;
	call<T>(method: string, params: object): Promise<T>;
	/** Looks for the Claude session of a pane's terminal. */
	faceFind(paneId: string): Promise<FaceFindResult>;
	/** Opens the page's chat of a session found for a pane. */
	faceOpen(paneId: string, session: string, again: boolean): Promise<FaceOpenResult>;
	/** Opens the tools view for the folder of a pane's terminal. */
	toolsOpen(paneId: string): Promise<ToolsOpenResult>;
	/** Asks the extension to open the browser. */
	openBrowser(): void;
	/** The chat page's origin, which the webview allows as a frame. */
	readonly pageUrl: string;
	/** The place of the tabs the user chose last time. */
	loadPlace(): Place | undefined;
	savePlace(place: Place): void;
	/** The width of the tools bar the user chose last time. */
	loadToolsWidth(): number | undefined;
	saveToolsWidth(width: number): void;
}

/** Most terminals the start-up sweep reads. */
const maxSweep = 200;
/** How often the ages in the lists are redrawn. */
const ageRefreshMs = 30_000;

/** The workspace: the tabs and their panes in one element. */
export class Workspace {
	private readonly root: HTMLElement;
	private readonly nav: Navigation;
	private readonly stage: HTMLElement;
	private readonly tools: ToolsBar;
	private readonly dropIndicator: HTMLElement;
	private readonly dividerLayer: HTMLElement;
	private readonly emptyElement: HTMLElement;
	private readonly noticeElement: HTMLElement;
	private readonly host: WorkspaceHost;
	private readonly panes = new Map<string, TerminalPane>();
	/** The terminals this workspace has asked `hc` to end: each is ended once. */
	private readonly killed = new Set<string>();
	private tabs: TerminalTab[] = [];
	private activeTabId = '';
	private paneIdCounter = 1;
	private paneNumber = 1;
	/** The folder of the pane that was focused last: a new shell starts there when no pane is left. */
	private lastCwd: string | undefined;
	private tabCounter = 1;
	private dragging = false;
	private renaming = false;
	private startingTab = false;
	private lastFocusKey = '';
	private lastKeyEvent: KeyboardEvent | undefined;
	private lastKeyTook = false;
	private disposed = false;
	private noticeTimer: number | undefined;
	private settleTimer: number | undefined;
	private readonly keys = new PrefixKeys(defaultBindings);
	private readonly undo = new UndoStack(item => this.expire(item));
	private readonly dragger: Dragger;
	private readonly resizeObserver: ResizeObserver;
	private readonly expireTimer: number;
	private readonly ageTimer: number;
	private readonly onWindowKey = (event: KeyboardEvent) => { this.handleKey(event); };
	private readonly onWindowBlur = () => { this.keys.disarm(); };
	private readonly onWindowFocus = () => { this.updateNames(); };

	/**
	 * @param parent The element to fill.
	 * @param host The page around it.
	 * @param first The first pane: its id (allowed by the extension) and its terminal's address.
	 */
	constructor(parent: HTMLElement, host: WorkspaceHost, first: { readonly paneId: string; readonly address: string }) {
		this.host = host;
		this.root = element('div', 'workspace');
		this.nav = new Navigation(this.navHost(), host.loadPlace() ?? 'sidebar');
		const main = element('div', 'main');
		const frame = element('div', 'frame');
		this.stage = element('div', 'stage');
		frame.append(this.stage);
		main.append(this.nav.strip, frame);
		this.tools = new ToolsBar({
			open: paneId => this.host.toolsOpen(paneId),
			openBrowser: () => this.host.openBrowser(),
			loadWidth: () => this.host.loadToolsWidth(),
			saveWidth: width => this.host.saveToolsWidth(width),
			notice: text => this.showNotice(text),
			pageUrl: this.host.pageUrl,
		});
		this.dropIndicator = element('div', 'drop');
		this.dropIndicator.hidden = true;
		this.dividerLayer = element('div', 'dividers');
		this.emptyElement = this.makeEmptyState();
		this.stage.append(this.dividerLayer, this.dropIndicator, this.emptyElement);
		this.noticeElement = element('div', 'notice');
		this.noticeElement.hidden = true;
		this.root.append(this.nav.sidebar, main, this.tools.element, this.noticeElement);
		parent.replaceChildren(this.root);
		this.dragger = new Dragger(this.dragHost());
		const pane = this.makePane(first.paneId, first.address);
		const tab = this.newTabData(pane.id);
		this.tabs = [tab];
		this.activeTabId = tab.id;
		this.resizeObserver = new ResizeObserver(() => this.render());
		this.resizeObserver.observe(this.stage);
		window.addEventListener('keydown', this.onWindowKey);
		window.addEventListener('blur', this.onWindowBlur);
		window.addEventListener('focus', this.onWindowFocus);
		this.ageTimer = window.setInterval(() => this.nav.render(), ageRefreshMs);
		this.expireTimer = window.setInterval(() => this.undo.expire(Date.now()), 5000);
		void this.refreshInfo(pane);
		void this.sweepClosed();
		this.render();
	}

	/** Ends every stream and removes the workspace. The terminals keep running in `hc`. */
	dispose(): void {
		this.disposed = true;
		this.dragger.cancel();
		this.tools.dispose();
		window.removeEventListener('keydown', this.onWindowKey);
		window.removeEventListener('blur', this.onWindowBlur);
		window.removeEventListener('focus', this.onWindowFocus);
		window.clearInterval(this.ageTimer);
		window.clearInterval(this.expireTimer);
		this.nav.dispose();
		window.clearTimeout(this.settleTimer);
		window.clearTimeout(this.noticeTimer);
		this.resizeObserver.disconnect();
		for (const pane of this.panes.values()) {
			pane.dispose();
		}
		this.root.remove();
	}

	/** Bytes of a pane's terminal. */
	output(paneId: string, bytes: ArrayBuffer): void {
		this.panes.get(paneId)?.output(bytes);
	}

	/** The stream of a pane ended, or could not start. */
	streamClosed(paneId: string): void {
		const pane = this.panes.get(paneId);
		if (pane !== undefined) {
			pane.streamClosed();
			this.updateNames();
		}
	}

	/** A notification of `hc`: title, labels, folder and end of a terminal. */
	event(params: unknown): void {
		const { terminal, type, data } = (params ?? {}) as { terminal?: string; type?: string; data?: Record<string, unknown> };
		const pane = [...this.panes.values()].find(candidate => candidate.address === terminal);
		if (pane !== undefined && pane.applyEvent(type, data ?? {})) {
			this.updateNames();
		}
	}

	// ----- state ---------------------------------------------------------------------------------------------

	private get activeTab(): TerminalTab | undefined {
		return this.tabs.find(tab => tab.id === this.activeTabId) ?? this.tabs[0];
	}

	private newTabData(paneId: string): TerminalTab {
		return { id: `T${this.tabCounter++}`, root: { kind: 'pane', paneId }, focused: paneId };
	}

	private replaceTab(tab: TerminalTab): void {
		this.tabs = this.tabs.map(existing => existing.id === tab.id ? tab : existing);
		this.render();
	}

	private get stageSize(): { width: number; height: number } {
		return { width: this.stage.clientWidth, height: this.stage.clientHeight };
	}

	private inSomeTab(paneId: string): boolean {
		return this.tabs.some(tab => holds(tab, paneId));
	}

	private makePane(id: string, address: string): TerminalPane {
		const events: TerminalPaneEvents = {
			send: message => this.host.send(message),
			notice: text => this.showNotice(text),
			faceFind: paneId => this.host.faceFind(paneId),
			faceOpen: (paneId, session, again) => this.host.faceOpen(paneId, session, again),
			faceChanged: () => this.updateNames(),
			pageUrl: this.host.pageUrl,
			isDragging: () => this.dragging,
			beforeKey: event => !this.handleKey(event),
			wantsFocus: paneId => this.activeTab?.focused === paneId && !this.renaming,
			activate: paneId => this.focusById(paneId),
			close: paneId => this.closePane(paneId),
			rename: pane => this.startRename(pane),
			split: (paneId, direction) => { void this.splitFocused(direction, paneId); },
			toggleTools: () => this.toggleTools(),
			zoom: paneId => {
				const tab = this.tabs.find(candidate => holds(candidate, paneId));
				if (tab !== undefined) {
					this.replaceTab(toggleZoom(tab, paneId));
				}
			},
			headerPointerDown: (pane, event) => {
				if (event.button === 0 && !this.renaming && (event.target as HTMLElement).closest('button, .rename') === null) {
					this.dragger.startHeader(pane.id, event);
				}
			},
		};
		const pane = new TerminalPane(id, address, this.paneNumber++, events);
		this.panes.set(id, pane);
		this.updateNames();
		return pane;
	}

	/** The focused pane shows a done status and the user is looking at it: the status counts as seen. Returns whether that changed. */
	private markSeen(): boolean {
		const focused = this.activeTab === undefined ? undefined : this.panes.get(this.activeTab.focused);
		if (focused?.status?.state !== 'done' || !focused.isVisible || !document.hasFocus() || focused.seenMs === (focused.status.statusMs ?? 0)) {
			return false;
		}
		focused.seenMs = focused.status.statusMs ?? 0;
		return true;
	}

	/** Redraws the names and statuses of all panes and the lists: automatic names that repeat are numbered, in the order of the tabs and panes. */
	private updateNames(): void {
		this.markSeen();
		const focused = this.activeTab === undefined ? undefined : this.panes.get(this.activeTab.focused);
		this.lastCwd = focused?.cwd ?? this.lastCwd;
		const ordered: TerminalPane[] = [];
		for (const tab of this.tabs) {
			for (const id of layoutRects({ ...tab, zoomed: undefined }, 1, 1).keys()) {
				const pane = this.panes.get(id);
				if (pane !== undefined) {
					ordered.push(pane);
				}
			}
		}
		for (const pane of this.panes.values()) {
			if (!ordered.includes(pane)) {
				ordered.push(pane);
			}
		}
		const names = numberDuplicates(ordered.map(pane => ({ name: pane.displayName(), automatic: (pane.userName ?? '').trim() === '' })));
		ordered.forEach((pane, index) => pane.setNames(names[index]));
		for (const pane of this.panes.values()) {
			pane.setToolsShown(this.tools.isShown);
		}
		this.nav.render();
		this.tools.follow(focused?.id ?? '', focused?.cwd);
	}

	/** Reads the folder, title and user name of a terminal that already exists. */
	private async refreshInfo(pane: TerminalPane): Promise<void> {
		pane.beginInfo();
		try {
			pane.applyInfo(await this.host.call<Parameters<TerminalPane['applyInfo']>[0]>('terminal.get', { terminal: pane.address }));
			this.updateNames();
		} catch {
			// The terminal is gone or hc is unreachable: the header keeps what it has.
		}
	}

	// ----- drawing -------------------------------------------------------------------------------------------

	private render(): void {
		if (this.disposed) {
			return;
		}
		this.updateNames();
		const tab = this.activeTab;
		if (tab === undefined) {
			// No tab is left: say so, with a way to start one. Every pane lets go of its stream.
			for (const pane of this.panes.values()) {
				pane.release();
			}
			this.dividerLayer.replaceChildren();
			this.emptyElement.hidden = false;
			this.lastFocusKey = '';
			return;
		}
		this.emptyElement.hidden = true;
		const { width, height } = this.stageSize;
		const rects = layoutRects(tab, width, height);
		const dividers = layoutDividers(tab, width, height);
		for (const pane of this.panes.values()) {
			const rect = rects.get(pane.id);
			if (rect !== undefined && width > 0 && height > 0) {
				pane.resize(rect);
				pane.setFocused(pane.id === tab.focused);
				if (pane.element.parentElement !== this.stage) {
					this.stage.insertBefore(pane.element, this.dividerLayer);
				}
				pane.show();
			} else if (this.inSomeTab(pane.id)) {
				pane.hide();
			} else {
				// Closed: it waits for undo without a stream.
				if (pane.element.isConnected) {
					this.lastFocusKey = '';
				}
				pane.release();
			}
		}
		this.dividerLayer.replaceChildren(...dividers.map(divider => this.dividerElement(divider)));
		if (this.markSeen()) {
			this.updateNames();
		}
		this.focusSurface(tab);
		this.scheduleSettle();
	}

	/**
	 * After every layout change, once the surfaces had time to refit (their own settle is 150 ms), each shown pane whose
	 * grid differs from the size its program last heard gets one RESIZE. This makes a changed rectangle (a closed
	 * neighbour, an undo, a drop, equalize, zoom, a window resize) reach the program whatever the surface reported.
	 * Hidden panes send nothing.
	 */
	private scheduleSettle(): void {
		window.clearTimeout(this.settleTimer);
		this.settleTimer = window.setTimeout(() => {
			if (this.dragging || this.disposed) {
				return;
			}
			for (const pane of this.panes.values()) {
				pane.settle();
			}
		}, 250);
	}

	private makeEmptyState(): HTMLElement {
		const empty = element('div', 'empty');
		empty.hidden = true;
		const line = element('p', 'empty-line', 'No terminal is open.');
		const button = element('button', 'empty-button', 'New Terminal');
		button.addEventListener('click', () => void this.startFirstTab());
		empty.append(line, button);
		return empty;
	}

	private dividerElement(divider: Divider): HTMLElement {
		const line = element('div', `divider ${divider.axis}`);
		const grab = 6;
		if (divider.axis === 'x') {
			line.style.left = `${divider.position - grab / 2}px`;
			line.style.top = `${divider.start}px`;
			line.style.height = `${divider.length}px`;
			line.style.width = `${grab}px`;
		} else {
			line.style.top = `${divider.position - grab / 2}px`;
			line.style.left = `${divider.start}px`;
			line.style.width = `${divider.length}px`;
			line.style.height = `${grab}px`;
		}
		line.addEventListener('pointerdown', event => this.dragger.startDivider(divider, event));
		return line;
	}

	/** Gives the focused pane the keyboard when focus moved to it. */
	private focusSurface(tab: TerminalTab): void {
		const key = `${tab.id}/${tab.focused}`;
		if (key === this.lastFocusKey || this.renaming) {
			return;
		}
		this.lastFocusKey = key;
		this.panes.get(tab.focused)?.focus();
	}

	private showNotice(text: string): void {
		this.noticeElement.textContent = text;
		this.noticeElement.hidden = false;
		window.clearTimeout(this.noticeTimer);
		this.noticeTimer = window.setTimeout(() => { this.noticeElement.hidden = true; }, 4000);
	}

	// ----- keys ----------------------------------------------------------------------------------------------

	/** Runs the prefix keys. Returns whether the workspace took the key. */
	private handleKey(event: KeyboardEvent): boolean {
		if (this.renaming) {
			return false;
		}
		// The surface's hook and the window's listener both see a key: the second look gets the first one's answer.
		if (event === this.lastKeyEvent) {
			return this.lastKeyTook;
		}
		const result = this.keys.handle(event, Date.now());
		const took = result !== 'pass';
		if (!took && !isModifierKey(event.key)) {
			// A key for a program: the activity list gets out of the way, and the key still goes on.
			this.nav.closeActivity();
		}
		this.lastKeyEvent = event;
		this.lastKeyTook = took;
		if (took) {
			event.preventDefault();
			event.stopPropagation();
			if (result !== 'swallow') {
				this.run(result);
			}
		}
		return took;
	}

	private run(action: ActionName): void {
		const tab = this.activeTab;
		if (tab === undefined) {
			// With no tab, only these two can do something.
			if (action === 'newTab') {
				void this.startFirstTab();
			} else if (action === 'undo') {
				this.undoClose();
			}
			return;
		}
		switch (action) {
			case 'splitRight': void this.splitFocused('right'); break;
			case 'splitBelow': void this.splitFocused('below'); break;
			case 'splitBest': void this.splitFocused('best'); break;
			case 'toggleSidebar': this.nav.togglePlace(); break;
			case 'activity': this.nav.activity(); break;
			case 'focusLeft': this.moveFocus('left'); break;
			case 'focusRight': this.moveFocus('right'); break;
			case 'focusUp': this.moveFocus('up'); break;
			case 'focusDown': this.moveFocus('down'); break;
			case 'zoom': this.replaceTab(toggleZoom(tab, tab.focused)); break;
			case 'close': this.closePane(tab.focused); break;
			case 'undo': this.undoClose(); break;
			case 'rename': { const pane = this.panes.get(tab.focused); if (pane !== undefined) { this.startRename(pane); } break; }
			case 'newTab': void this.newTab(); break;
			case 'equalize': this.replaceTab(equalize(tab)); break;
			case 'toggleTools': this.toggleTools(); break;
			default: {
				const index = Number(action.slice('gotoTab'.length)) - 1;
				if (this.tabs[index] !== undefined) {
					this.activateTab(this.tabs[index].id);
				}
			}
		}
	}

	private moveFocus(direction: 'left' | 'right' | 'up' | 'down'): void {
		const tab = this.activeTab;
		if (tab === undefined) {
			return;
		}
		const next = focusDirection(tab, tab.focused, direction, this.stageSize);
		if (next !== tab.focused) {
			this.replaceTab(focusPane(tab, next));
		}
	}

	/** Goes to a pane of a tab, from the lists: another pane's zoom ends. */
	private gotoPane(tabId: string, paneId: string): void {
		const tab = this.tabs.find(candidate => candidate.id === tabId);
		if (tab !== undefined && holds(tab, paneId)) {
			this.activeTabId = tabId;
			this.replaceTab(tab.zoomed === paneId ? tab : focusPane(tab, paneId));
		}
	}

	private navHost(): NavigationHost {
		return {
			tabs: () => this.tabs,
			activeTabId: () => this.activeTabId,
			summary: paneId => this.panes.get(paneId)?.summary(),
			isRenaming: () => this.renaming,
			goto: (tabId, paneId) => this.gotoPane(tabId, paneId),
			newTab: () => { void this.newTab(); },
			closePane: paneId => this.closePane(paneId),
			renamePane: (paneId, target) => {
				const pane = this.panes.get(paneId);
				if (pane !== undefined) {
					this.startRename(pane, target);
				}
			},
			renameTab: (tabId, target) => {
				const tab = this.tabs.find(candidate => candidate.id === tabId);
				if (tab !== undefined) {
					this.startTabRename(tab, target);
				}
			},
			placeChanged: place => this.host.savePlace(place),
			returnFocus: () => {
				this.lastFocusKey = '';
				const tab = this.activeTab;
				if (tab !== undefined) {
					this.focusSurface(tab);
				}
			},
		};
	}

	private focusById(paneId: string): void {
		const tab = this.activeTab;
		if (tab !== undefined && tab.focused !== paneId && tab.zoomed === undefined && holds(tab, paneId)) {
			this.replaceTab(focusPane(tab, paneId));
		}
	}

	// ----- panes and tabs ------------------------------------------------------------------------------------

	/** Starts a shell in the folder of the focused pane and makes its pane. */
	private async createPane(): Promise<TerminalPane | undefined> {
		const focused = this.activeTab?.focused;
		const cwd = (focused === undefined ? undefined : this.panes.get(focused)?.cwd) ?? this.lastCwd;
		const id = `p${++this.paneIdCounter}`;
		try {
			const address = await this.host.newTerminal(id, cwd);
			if (this.disposed) {
				// The view went away while the shell started: nobody will use this terminal.
				this.killTerminal(address);
				return undefined;
			}
			const pane = this.makePane(id, address);
			void this.refreshInfo(pane);
			return pane;
		} catch (error) {
			this.showNotice(`A new terminal could not start: ${error instanceof Error ? error.message : String(error)}`);
			return undefined;
		}
	}

	/** Splits a pane (the focused one by default); 'best' splits along its longer side. */
	private async splitFocused(wanted: 'right' | 'below' | 'best', targetId?: string): Promise<void> {
		const target = targetId ?? this.activeTab?.focused;
		const tabId = this.activeTabId;
		if (target === undefined) {
			return;
		}
		const rect = wanted === 'best' && this.activeTab !== undefined ? layoutRects(this.activeTab, this.stageSize.width, this.stageSize.height).get(target) : undefined;
		const direction = wanted !== 'best' ? wanted : rect !== undefined && rect.height > rect.width ? 'below' : 'right';
		const pane = await this.createPane();
		if (pane === undefined) {
			return;
		}
		const tab = this.tabs.find(candidate => candidate.id === tabId);
		const next = tab !== undefined && holds(tab, target) ? split(tab, target, direction, pane.id) : undefined;
		if (next === undefined || next === tab) {
			this.discard(pane);
			return;
		}
		this.replaceTab(next);
	}

	private async newTab(): Promise<void> {
		const pane = await this.createPane();
		if (pane === undefined) {
			return;
		}
		const tab = this.newTabData(pane.id);
		this.tabs = [...this.tabs, tab];
		this.activeTabId = tab.id;
		this.render();
	}

	/** Shows or hides the tools bar, marks the headers, and points the bar at the focused pane. */
	private toggleTools(): void {
		this.tools.toggle();
		this.updateNames();
	}

	/** A new tab for the empty state: one at a time, however often it is asked for. */
	private async startFirstTab(): Promise<void> {
		if (this.startingTab) {
			return;
		}
		this.startingTab = true;
		try {
			await this.newTab();
		} finally {
			this.startingTab = false;
		}
	}

	/** Ends a pane that never got into a tab. */
	private discard(pane: TerminalPane): void {
		this.panes.delete(pane.id);
		pane.dispose();
		this.killTerminal(pane.address);
	}

	/** Ends a terminal, once. */
	private killTerminal(address: string): void {
		if (this.killed.has(address)) {
			return;
		}
		this.killed.add(address);
		this.host.call('terminal.kill', { terminal: address }).catch(() => { });
	}

	/** Sets or clears the label that tells a later start that this terminal was closed. */
	private labelClosed(paneIds: readonly string[], closedAt: string): void {
		for (const paneId of paneIds) {
			const pane = this.panes.get(paneId);
			if (pane !== undefined) {
				this.host.call('terminal.label', { terminal: pane.address, labels: { [closedLabel]: closedAt } }).catch(() => { });
			}
		}
	}

	private activateTab(tabId: string): void {
		if (tabId !== this.activeTabId && this.tabs.some(tab => tab.id === tabId)) {
			this.activeTabId = tabId;
			this.render();
		}
	}

	/** Closes a pane. Its terminal keeps running for 60 s, so Alt+W u can bring it back. */
	private closePane(paneId: string): void {
		const tab = this.tabs.find(candidate => holds(candidate, paneId));
		if (tab === undefined) {
			return;
		}
		const where = neighbour(tab, paneId);
		const next = remove(tab, paneId);
		if (next === undefined) {
			const index = this.tabs.indexOf(tab);
			this.undo.push({ kind: 'tab', tab, index, paneIds: [paneId] }, Date.now());
			this.labelClosed([paneId], String(Date.now()));
			this.tabs = this.tabs.filter(candidate => candidate !== tab);
			if (this.tabs.length === 0) {
				void this.startFirstTab();
			} else if (tab.id === this.activeTabId) {
				this.activeTabId = this.tabs[Math.min(index, this.tabs.length - 1)].id;
			}
		} else {
			if (where !== undefined) {
				this.undo.push({ kind: 'pane', tabId: tab.id, paneId, nextTo: where.nextTo, side: where.side, paneIds: [paneId] }, Date.now());
				this.labelClosed([paneId], String(Date.now()));
			}
			this.tabs = this.tabs.map(candidate => candidate === tab ? next : candidate);
		}
		this.render();
	}

	private undoClose(): void {
		const item = this.undo.pop(Date.now());
		if (item === undefined) {
			return;
		}
		if (item.kind === 'tab') {
			this.tabs = [...this.tabs];
			this.tabs.splice(Math.min(item.index, this.tabs.length), 0, item.tab);
			this.activeTabId = item.tab.id;
		} else {
			const tab = this.tabs.find(candidate => candidate.id === item.tabId);
			if (tab === undefined) {
				this.expire(item);
				return;
			}
			const target = holds(tab, item.nextTo) ? item.nextTo : tab.focused;
			this.tabs = this.tabs.map(candidate => candidate === tab ? insert(tab, target, item.side, item.paneId) : candidate);
			this.activeTabId = tab.id;
		}
		this.labelClosed(item.paneIds, '');
		this.render();
	}

	/** A closed pane ran out of time: end its terminal. */
	private expire(item: ClosedItem): void {
		for (const paneId of item.paneIds) {
			const pane = this.panes.get(paneId);
			if (pane !== undefined) {
				this.panes.delete(paneId);
				pane.dispose();
				this.killTerminal(pane.address);
			}
		}
	}

	/**
	 * At start: ends the terminals of panes that an earlier view closed more than 60 s ago and could not end (it went
	 * away first). Younger ones are left; the next start finds them.
	 */
	private async sweepClosed(): Promise<void> {
		try {
			const listed = await this.host.call<{ terminals?: ReadonlyArray<{ address: string }> }>('terminal.list', {});
			const own = new Set([...this.panes.values()].map(pane => pane.address));
			const candidates = (listed.terminals ?? []).filter(terminal => !own.has(terminal.address)).slice(0, maxSweep);
			// `terminal.list` has no labels: each terminal is read.
			const infos = await Promise.all(candidates.map(async terminal => {
				try {
					const info = await this.host.call<{ labels?: Record<string, string> }>('terminal.get', { terminal: terminal.address });
					return { address: terminal.address, labels: info.labels };
				} catch {
					return { address: terminal.address };
				}
			}));
			if (this.disposed) {
				return;
			}
			for (const address of staleClosed(infos, Date.now())) {
				this.killTerminal(address);
			}
		} catch {
			// hc is unreachable: the next start tries again.
		}
	}

	// ----- names ---------------------------------------------------------------------------------------------

	private startRename(pane: TerminalPane, target: HTMLElement = pane.nameElement): void {
		if (this.renaming || (target === pane.nameElement && !pane.element.isConnected)) {
			return;
		}
		this.renaming = true;
		showRenameBox(target, pane.userName ?? pane.displayName(), name => {
			this.renaming = false;
			if (name !== undefined) {
				pane.userName = name === '' ? undefined : name;
				this.host.call('terminal.label', { terminal: pane.address, labels: { [nameLabel]: name } }).catch(() => this.showNotice('The name could not be saved.'));
			}
			this.updateNames();
			this.lastFocusKey = '';
			const tab = this.activeTab;
			if (tab !== undefined) {
				this.focusSurface(tab);
			}
		});
	}

	private startTabRename(tab: TerminalTab, label: HTMLElement): void {
		if (this.renaming) {
			return;
		}
		this.renaming = true;
		showRenameBox(label, tab.name ?? '', name => {
			this.renaming = false;
			if (name !== undefined) {
				this.tabs = this.tabs.map(candidate => candidate.id === tab.id ? { ...candidate, name: name === '' ? undefined : name } : candidate);
			}
			this.lastFocusKey = '';
			this.render();
		});
	}

	// ----- the mouse -----------------------------------------------------------------------------------------

	private dragHost(): DragHost {
		return {
			stage: this.stage,
			dropIndicator: this.dropIndicator,
			activeTab: () => this.activeTab,
			stageSize: () => this.stageSize,
			setTab: tab => this.replaceTab(tab),
			dragging: on => {
				this.dragging = on;
				this.stage.classList.toggle('dragging', on);
				if (!on) {
					// The drag ended or was cancelled: each program hears its size once.
					this.scheduleSettle();
					for (const pane of this.panes.values()) {
						pane.flushPending();
					}
				}
			},
			drop: (paneId, targetId, side) => {
				const tab = this.activeTab;
				// The pane or its target may have been closed during the drag.
				if (tab !== undefined && holds(tab, paneId) && holds(tab, targetId)) {
					this.replaceTab(insert(tab, targetId, side, paneId));
				}
			},
		};
	}
}
