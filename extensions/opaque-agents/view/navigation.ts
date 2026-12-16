/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The tabs and panes of the workspace, drawn in one of two places from the same model: a sidebar (tabs as headings,
// panes as rows) or a strip of tabs on top with an activity list that opens on demand. The workspace owns the model;
// this file only draws it and tells the workspace what the user chose.

import { element, icon, icons, paintProgramIcon } from './dom.ts';
import { programIcon } from './programIcons.ts';
import { layoutRects, type TerminalTab } from './splitTree.ts';
import { activityGroups, countsText, firstWaiting, groupOf, rowLine, rowState, rowTime, statusWords, type PaneSummary, type StatusGroup } from './status.ts';

/** Where the tabs are drawn. */
export type Place = 'sidebar' | 'top';

/** What the navigation needs of the workspace. */
export interface NavigationHost {
	tabs(): readonly TerminalTab[];
	activeTabId(): string;
	summary(paneId: string): PaneSummary | undefined;
	/** A rename box is open: nothing is redrawn until it ends. */
	isRenaming(): boolean;
	/** Goes to a pane of a tab. */
	goto(tabId: string, paneId: string): void;
	newTab(): void;
	closePane(paneId: string): void;
	renamePane(paneId: string, target: HTMLElement): void;
	renameTab(tabId: string, target: HTMLElement): void;
	placeChanged(place: Place): void;
	/** Gives the keyboard back to the focused terminal. */
	returnFocus(): void;
}

/** Most pane marks one tab shows in the strip. */
const maxMarks = 4;

interface TabEntry {
	readonly tab: TerminalTab;
	readonly label: string;
	readonly panes: PaneSummary[];
}

/** The icon of a pane's program, in a new element. */
function programMark(pane: PaneSummary): HTMLElement {
	const mark = element('span', 'pico');
	paintProgramIcon(mark, programIcon(pane.programKey, pane.status?.app));
	return mark;
}

/** The sidebar and the strip, and the activity list. */
export class Navigation {
	/** The sidebar, in the workspace left of the stage. */
	readonly sidebar: HTMLElement;
	/** The strip of tabs, in the workspace above the stage. */
	readonly strip: HTMLElement;
	private readonly list: HTMLElement;
	private readonly host: NavigationHost;
	private place: Place;
	private open = false;
	private lastDrawn = '';
	/** The pointer is down in the sidebar or the strip: a redraw now would swallow the click. */
	private pressed = false;
	private dirty = false;
	private readonly onOutside = (event: PointerEvent) => {
		if (this.open && (event.target as HTMLElement).closest('.act') === null) {
			this.closeActivity();
		}
	};
	private readonly onPress = (event: PointerEvent) => {
		const target = event.target as HTMLElement;
		this.pressed = this.sidebar.contains(target) || this.strip.contains(target);
	};
	/** After the click has been handled, one redraw of what was held back. */
	private readonly onRelease = () => {
		if (this.pressed) {
			window.setTimeout(() => {
				this.pressed = false;
				if (this.dirty) {
					this.render();
				}
			}, 0);
		}
	};
	private readonly onKey = (event: KeyboardEvent) => {
		if (this.open && event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			this.closeActivity();
			this.host.returnFocus();
		}
	};

	constructor(host: NavigationHost, place: Place) {
		this.host = host;
		this.place = place;
		this.sidebar = element('nav', 'sidebar');
		this.sidebar.setAttribute('aria-label', 'Terminals');
		this.list = element('div', 'list');
		const head = element('div', 'sidehead');
		head.append(this.placeButton());
		this.sidebar.append(head, this.list);
		this.strip = element('div', 'strip');
		for (const root of [this.sidebar, this.strip]) {
			// After any click here the keyboard goes back to the terminal (unless a rename box has it).
			root.addEventListener('click', event => {
				if ((event.target as HTMLElement).closest('.rename') === null) {
					this.host.returnFocus();
				}
			});
		}
		window.addEventListener('pointerdown', this.onPress, true);
		window.addEventListener('pointerup', this.onRelease, true);
		window.addEventListener('pointercancel', this.onRelease, true);
		window.addEventListener('blur', this.onRelease);
		window.addEventListener('pointerdown', this.onOutside, true);
		window.addEventListener('keydown', this.onKey, true);
	}

	dispose(): void {
		window.removeEventListener('pointerdown', this.onPress, true);
		window.removeEventListener('pointerup', this.onRelease, true);
		window.removeEventListener('pointercancel', this.onRelease, true);
		window.removeEventListener('blur', this.onRelease);
		window.removeEventListener('pointerdown', this.onOutside, true);
		window.removeEventListener('keydown', this.onKey, true);
	}

	/** Moves the tabs to the other place. */
	togglePlace(): void {
		this.place = this.place === 'sidebar' ? 'top' : 'sidebar';
		this.open = false;
		this.host.placeChanged(this.place);
		this.render(true);
	}

	/** Alt+W a: opens or closes the activity list on top; in the sidebar it goes to the first pane that waits. */
	activity(): void {
		if (this.place === 'top') {
			this.open = !this.open;
			this.render(true);
			return;
		}
		const entries = this.entries();
		const waiting = firstWaiting(entries.flatMap(entry => entry.panes));
		if (waiting !== undefined) {
			this.host.goto(this.tabOf(entries, waiting.id).id, waiting.id);
		}
	}

	/** Closes the activity list, if it is open. */
	closeActivity(): void {
		if (this.open) {
			this.open = false;
			this.render(true);
		}
	}

	private entries(): TabEntry[] {
		return this.host.tabs().map((tab, index) => ({
			tab,
			label: tab.name ?? `Tab ${index + 1}`,
			panes: [...layoutRects({ ...tab, zoomed: undefined }, 1, 1).keys()].flatMap(id => this.host.summary(id) ?? []),
		}));
	}

	/**
	 * Draws the place that is on. Nothing is replaced while a rename box is open, and nothing when the model drew the
	 * same as last time, so a double click lands on the element the first click did.
	 */
	render(force = false): void {
		if (this.host.isRenaming() || this.pressed) {
			this.dirty = this.pressed || this.dirty;
			return;
		}
		this.dirty = false;
		this.sidebar.hidden = this.place !== 'sidebar';
		this.strip.hidden = this.place !== 'top';
		const now = Date.now();
		const entries = this.entries();
		const drawn = JSON.stringify([this.place, this.open, this.host.activeTabId(), entries.map(entry => [entry.tab.id, entry.label, entry.tab.focused, entry.tab.zoomed, entry.panes.map(pane => [pane, rowTime(pane, now)])])]);
		if (!force && drawn === this.lastDrawn) {
			return;
		}
		this.lastDrawn = drawn;
		if (this.place === 'sidebar') {
			this.drawSidebar(entries, now);
		} else {
			this.drawStrip(entries, now);
		}
	}

	// ----- the sidebar ---------------------------------------------------------------------------------------

	private drawSidebar(entries: readonly TabEntry[], now: number): void {
		const scroll = this.list.scrollTop;
		const nodes: HTMLElement[] = [];
		const waiting = activityGroups(entries.flatMap(entry => entry.panes)).find(entry => entry.group === 'waiting');
		if (waiting !== undefined) {
			// The focused pane is highlighted under its tab only.
			nodes.push(element('div', 'grp', 'Waiting for you'), ...waiting.panes.map(pane => this.row(pane, this.tabOf(entries, pane.id), now, false)));
		}
		for (const entry of entries) {
			const active = entry.tab.id === this.host.activeTabId();
			const heading = element('div', active ? 'grp tabhead on' : 'grp tabhead');
			const label = element('span', 'nm', entry.label);
			heading.append(label);
			heading.addEventListener('click', () => this.host.goto(entry.tab.id, entry.tab.zoomed ?? entry.tab.focused));
			label.addEventListener('dblclick', () => this.host.renameTab(entry.tab.id, label));
			nodes.push(heading, ...entry.panes.map(pane => this.row(pane, entry.tab, now)));
		}
		const add = element('button', 'add', 'New Tab');
		add.addEventListener('click', () => this.host.newTab());
		nodes.push(add);
		this.list.replaceChildren(...nodes);
		this.list.scrollTop = scroll;
	}

	private tabOf(entries: readonly TabEntry[], paneId: string): TerminalTab {
		return (entries.find(entry => entry.panes.some(pane => pane.id === paneId)) ?? entries[0]).tab;
	}

	/**
	 * One pane as a row, laid out as T3's: the folder and the state word, the pane's name, and the program (or the agent's
	 * message) with the program's icon. The branch joins the third line later: it goes between `line3`'s children.
	 */
	private row(pane: PaneSummary, tab: TerminalTab, now: number, highlight = true): HTMLElement {
		const focused = highlight && tab.id === this.host.activeTabId() && tab.focused === pane.id;
		const waiting = groupOf(pane.state) === 'waiting';
		const row = element('div', `row${focused ? ' on' : ''}${waiting ? ' need' : ''}`);
		row.tabIndex = 0;
		row.setAttribute('role', 'button');
		if (focused) {
			row.setAttribute('aria-current', 'true');
		}
		const name = element('span', 'nm', pane.name);
		const close = element('button', 'b rx');
		close.title = 'Close';
		close.setAttribute('aria-label', 'Close');
		close.append(icon(icons.close));
		const state = rowState(pane, now);
		const line1 = element('div', 'l1');
		line1.append(element('span', 'fd', pane.folder ?? ''), element('span', `st ${state.tone}`, state.text));
		const line3 = element('div', 'l3');
		line3.append(element('span', 'say', rowLine(pane)), programMark(pane));
		row.append(line1, name, line3, close);
		const go = () => {
			this.closeActivity();
			this.host.goto(tab.id, pane.id);
		};
		row.addEventListener('click', go);
		row.addEventListener('keydown', event => {
			if (event.target === row && (event.key === 'Enter' || event.key === ' ')) {
				event.preventDefault();
				event.stopPropagation();
				go();
			}
		});
		name.addEventListener('dblclick', () => this.host.renamePane(pane.id, name));
		close.addEventListener('click', event => {
			event.stopPropagation();
			this.host.closePane(pane.id);
		});
		return row;
	}

	// ----- the strip -----------------------------------------------------------------------------------------

	private drawStrip(entries: readonly TabEntry[], now: number): void {
		const tabs = element('div', 'tabs');
		for (const entry of entries) {
			const tab = element('div', entry.tab.id === this.host.activeTabId() ? 'tab on' : 'tab');
			const marks = element('span', 'marks');
			marks.append(...entry.panes.slice(0, maxMarks).map(programMark));
			const label = element('span', 'nm', entry.label);
			tab.append(marks, label);
			const blocked = firstWaiting(entry.panes);
			if (blocked?.status !== undefined) {
				const text = statusWords(blocked.status);
				const message = element('span', 'msg', text);
				message.title = text;
				tab.append(message);
			}
			tab.addEventListener('click', () => this.host.goto(entry.tab.id, entry.tab.zoomed ?? entry.tab.focused));
			label.addEventListener('dblclick', () => this.host.renameTab(entry.tab.id, label));
			tabs.append(tab);
		}
		const add = element('button', 'add', '+');
		add.title = 'New Tab';
		add.setAttribute('aria-label', 'New Tab');
		add.addEventListener('click', () => this.host.newTab());
		const all = entries.flatMap(entry => entry.panes);
		const groups = activityGroups(all);
		const count = (group: StatusGroup) => groups.find(entry => entry.group === group)?.panes.length ?? 0;
		const popScroll = this.strip.querySelector('.pop')?.scrollTop ?? 0;
		const act = element('div', this.open ? 'act open' : 'act');
		const button = element('button', 'actbtn', countsText(count('waiting'), count('working')));
		button.setAttribute('aria-expanded', String(this.open));
		button.addEventListener('click', () => this.activity());
		act.append(button);
		if (this.open) {
			const pop = this.popover(groups, entries, now);
			act.append(pop);
			this.strip.replaceChildren(this.placeButton(), tabs, add, element('span', 'sp'), act);
			pop.scrollTop = popScroll;
			return;
		}
		this.strip.replaceChildren(this.placeButton(), tabs, add, element('span', 'sp'), act);
	}

	private popover(groups: ReturnType<typeof activityGroups>, entries: readonly TabEntry[], now: number): HTMLElement {
		const pop = element('div', 'pop');
		pop.setAttribute('role', 'dialog');
		pop.setAttribute('aria-label', 'Activity');
		for (const entry of groups) {
			pop.append(element('div', 'grp', entry.title), ...entry.panes.map(pane => this.row(pane, this.tabOf(entries, pane.id), now)));
		}
		return pop;
	}

	private placeButton(): HTMLElement {
		const button = element('button', 'b place');
		button.title = 'Switch Tabs Between Sidebar and Top';
		button.setAttribute('aria-label', 'Switch Tabs Between Sidebar and Top');
		button.append(icon(icons.sidebar));
		button.addEventListener('click', () => this.togglePlace());
		return button;
	}
}
