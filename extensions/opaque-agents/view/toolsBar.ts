/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The tools side bar: the agents page's tools view (files, diff, pull request, terminal) for the folder of the pane
// that has the keyboard. Each folder has its own frame, hidden while another folder shows.

import type { ToolsPage } from '../src/tools.ts';
import { element } from './dom.ts';
import { clampToolsWidth, keepRecent, maxToolsPages } from './toolsBarModel.ts';

/** What the tools bar needs of the page around it. */
export interface ToolsBarEffects {
	/** The address and frame name of the tools view for the folder of a pane's terminal; `again` asks for a new sign-in. */
	open(paneId: string, again: boolean): Promise<ToolsPage>;
	openBrowser(): void;
	/** The multiplexer's prefix was pressed while a frame had the keyboard. */
	takePrefix(): void;
	loadWidth(): number | undefined;
	saveWidth(width: number): void;
	notice(text: string): void;
	/** The page's origin: only messages from its frames are trusted. */
	readonly pageUrl: string;
}

/** How many times one frame may ask for a new sign-in, so a page that cannot keep one does not ask forever. */
const maxSignIns = 3;

/** One folder's page. */
interface ToolsFrame {
	readonly element: HTMLIFrameElement;
	/** The pane it was opened for. */
	readonly paneId: string;
	signIns: number;
}

/** A side bar that shows the tools page for the focused pane's folder. */
export class ToolsBar {
	readonly element: HTMLElement;
	private readonly effects: ToolsBarEffects;
	private readonly frameHost: HTMLElement;
	/** One frame per folder, the one used longest ago first. */
	private readonly frames = new Map<string, ToolsFrame>();
	/** The folders whose address is on its way. */
	private readonly loading = new Set<string>();
	/** The folder the bar is about, while it is shown. */
	private folder: string | undefined;
	private shown = false;
	/** The first folder's page was loaded ahead of time, or tried. */
	private prepared = false;
	private width: number;

	/**
	 * @param effects The injected effects.
	 */
	constructor(effects: ToolsBarEffects) {
		this.effects = effects;
		this.width = effects.loadWidth() ?? 420;
		this.element = element('div', 'tools');
		this.element.hidden = true;
		const handle = element('div', 'tools-handle');
		this.frameHost = element('div', 'tools-frames');
		this.element.append(handle, this.frameHost);
		handle.addEventListener('pointerdown', event => this.drag(handle, event));
		window.addEventListener('message', this.onMessage);
	}

	/** Whether the bar is shown. */
	get isShown(): boolean {
		return this.shown;
	}

	/** Shows or hides the bar. `follow` then says which folder it is about. */
	toggle(): void {
		this.shown = !this.shown;
		this.element.hidden = !this.shown;
		this.folder = undefined;
		this.resize(this.width);
	}

	/**
	 * Shows the tools of the focused pane's folder. It is called often, and does nothing until the folder changes.
	 * While the bar is hidden it loads one page ahead, so the first opening does not wait for it.
	 * @param paneId The focused pane.
	 * @param cwd The pane's folder.
	 */
	follow(paneId: string, cwd: string | undefined): void {
		if (!cwd || cwd === this.folder) {
			return;
		}
		if (!this.shown) {
			if (!this.prepared) {
				this.prepared = true;
				void this.load(paneId, cwd);
			}
			return;
		}
		this.prepared = true;
		this.folder = cwd;
		const frame = this.frames.get(cwd);
		if (frame !== undefined) {
			this.show(cwd, frame);
		} else {
			this.hideFrames();
			void this.load(paneId, cwd);
		}
	}

	/** Stops listening. The element goes with the workspace. */
	dispose(): void {
		window.removeEventListener('message', this.onMessage);
	}

	private async load(paneId: string, folder: string): Promise<void> {
		if (this.loading.has(folder)) {
			return;
		}
		this.loading.add(folder);
		try {
			const { url, name } = await this.effects.open(paneId, false);
			const iframe = document.createElement('iframe');
			iframe.className = 'tools-frame';
			iframe.title = 'Tools';
			iframe.setAttribute('allow', 'clipboard-read; clipboard-write');
			// The page reads its name as it starts, so the name comes before the address.
			iframe.setAttribute('name', name);
			iframe.src = url;
			iframe.hidden = true;
			this.frameHost.append(iframe);
			const frame: ToolsFrame = { element: iframe, paneId, signIns: 0 };
			keepRecent(this.frames, folder, frame, maxToolsPages).forEach(dropped => dropped.element.remove());
			// Another pane may have the keyboard by now.
			if (this.folder === folder) {
				this.show(folder, frame);
			}
		} catch (error) {
			// A page loaded ahead fails in silence: opening the bar tries again.
			if (this.folder === folder) {
				this.effects.notice(error instanceof Error ? error.message : String(error));
			}
		} finally {
			this.loading.delete(folder);
		}
	}

	/** Loads a frame again, signed in. Its name, and so its folder, stays. */
	private async signIn(frame: ToolsFrame): Promise<void> {
		if (frame.signIns >= maxSignIns) {
			return;
		}
		frame.signIns++;
		try {
			frame.element.src = (await this.effects.open(frame.paneId, true)).url;
		} catch (error) {
			this.effects.notice(error instanceof Error ? error.message : String(error));
		}
	}

	private show(folder: string, frame: ToolsFrame): void {
		this.hideFrames();
		frame.element.hidden = false;
		keepRecent(this.frames, folder, frame, maxToolsPages);
	}

	private hideFrames(): void {
		for (const frame of this.frames.values()) {
			frame.element.hidden = true;
		}
	}

	private readonly onMessage = (event: MessageEvent): void => {
		const frame = event.origin === this.effects.pageUrl ? [...this.frames.values()].find(candidate => event.source === candidate.element.contentWindow) : undefined;
		const data = event.data as { readonly type?: unknown; readonly command?: unknown } | null;
		if (frame === undefined) {
			return;
		}
		if (data?.type === 'opx:command' && data.command === 'openBrowser') {
			this.effects.openBrowser();
		} else if (data?.type === 'opx:sign-in') {
			void this.signIn(frame);
		} else if (data?.type === 'opx:prefix') {
			this.effects.takePrefix();
		}
	};

	private resize(width: number): void {
		this.width = clampToolsWidth(width, window.innerWidth);
		this.element.style.width = `${this.width}px`;
	}

	/** Follows the handle until it is let go, then remembers the width. */
	private drag(handle: HTMLElement, start: PointerEvent): void {
		if (start.button !== 0) {
			return;
		}
		start.preventDefault();
		handle.setPointerCapture(start.pointerId);
		// The frames would take the pointer as soon as it is over them.
		this.frameHost.classList.add('dragging');
		const startWidth = this.width;
		const move = (event: PointerEvent): void => this.resize(startWidth + start.clientX - event.clientX);
		const end = (): void => {
			handle.removeEventListener('pointermove', move);
			handle.removeEventListener('lostpointercapture', end);
			this.frameHost.classList.remove('dragging');
			this.effects.saveWidth(this.width);
		};
		handle.addEventListener('pointermove', move);
		handle.addEventListener('lostpointercapture', end);
	}
}
