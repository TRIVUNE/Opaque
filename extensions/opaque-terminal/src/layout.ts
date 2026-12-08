/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import * as path from 'node:path';

/** Where a split puts its later panes: to the right of the first one, or below it. */
export type SplitDirection = 'right' | 'down';

/** One terminal in a layout. `cwd` is relative to the workspace folder. */
export interface TerminalPane {
	readonly kind: 'terminal';
	readonly name?: string;
	readonly cwd?: string;
	readonly commands: readonly string[];
}

/** Two or more panes side by side (`right`) or stacked (`down`). */
export interface SplitPane {
	readonly kind: 'split';
	readonly direction: SplitDirection;
	readonly panes: readonly Pane[];
}

export type Pane = TerminalPane | SplitPane;

/** A named set of tabs; each tab is a tree of splits whose leaves are terminals. */
export interface Layout {
	readonly name: string;
	readonly tabs: readonly Pane[];
}

export type ParseResult = { readonly ok: true; readonly layouts: readonly Layout[] } | { readonly ok: false; readonly error: string };

/** Thrown inside the parser only; `parseLayouts` turns it into a `ParseResult`. */
class LayoutError extends Error { }

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

/**
 * Parses the text of `.opaque/terminals.json`. Never throws: a bad file gives an error naming the bad field.
 * @param text The file contents.
 */
export function parseLayouts(text: string): ParseResult {
	let json: Json;
	try {
		json = JSON.parse(text);
	} catch (e) {
		return { ok: false, error: `not valid JSON: ${(e as Error).message}` };
	}
	try {
		const root = object(json, '', ['layouts']);
		const layouts = array(root.layouts, 'layouts').map((item, i) => {
			const at = `layouts[${i}]`;
			const layout = object(item, at, ['name', 'tabs']);
			const tabs = array(layout.tabs, `${at}.tabs`).map((tab, j) => pane(tab, `${at}.tabs[${j}]`));
			if (tabs.length === 0) {
				throw new LayoutError(`${at}.tabs: needs at least one tab`);
			}
			return { name: string(layout.name, `${at}.name`), tabs };
		});
		return { ok: true, layouts };
	} catch (e) {
		if (e instanceof LayoutError) {
			return { ok: false, error: e.message };
		}
		throw e;
	}
}

/**
 * Reads one pane: an object with `split` and `panes` is a split, any other object is a terminal.
 * @param value The JSON value.
 * @param at Where the value sits in the file, for errors.
 */
function pane(value: Json | undefined, at: string): Pane {
	if (object(value, at).split !== undefined) {
		const split = object(value, at, ['split', 'panes']);
		const direction = split.split;
		if (direction !== 'right' && direction !== 'down') {
			throw new LayoutError(`${at}.split: expected "right" or "down"`);
		}
		const panes = array(split.panes, `${at}.panes`).map((child, i) => pane(child, `${at}.panes[${i}]`));
		if (panes.length < 2) {
			throw new LayoutError(`${at}.panes: a split needs at least two panes`);
		}
		return { kind: 'split', direction, panes };
	}
	const terminal = object(value, at, ['name', 'cwd', 'commands']);
	const name = terminal.name === undefined ? undefined : string(terminal.name, `${at}.name`);
	const cwd = terminal.cwd === undefined ? undefined : string(terminal.cwd, `${at}.cwd`);
	if (cwd !== undefined && (path.posix.isAbsolute(cwd) || path.win32.isAbsolute(cwd))) {
		throw new LayoutError(`${at}.cwd: must be relative to the workspace folder`);
	}
	const commands = terminal.commands === undefined ? [] : array(terminal.commands, `${at}.commands`).map((c, i) => string(c, `${at}.commands[${i}]`));
	return { kind: 'terminal', name, cwd, commands };
}

/**
 * Narrows to an object whose keys are all in `allowed`, so a typo such as `command` is reported.
 * @param value The JSON value.
 * @param at Where the value sits in the file, for errors.
 * @param allowed The keys the object may have; any key when left out.
 */
function object(value: Json | undefined, at: string, allowed?: readonly string[]): JsonObject {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) {
		throw new LayoutError(`${at || 'file'}: expected an object`);
	}
	const unknown = allowed && Object.keys(value).find(key => !allowed.includes(key));
	if (allowed && unknown !== undefined) {
		throw new LayoutError(`${at ? `${at}.` : ''}${unknown}: unknown field (allowed: ${allowed.join(', ')})`);
	}
	return value;
}

/**
 * Narrows to an array.
 * @param value The JSON value.
 * @param at Where the value sits in the file, for errors.
 */
function array(value: Json | undefined, at: string): Json[] {
	if (!Array.isArray(value)) {
		throw new LayoutError(`${at}: expected a list`);
	}
	return value;
}

/**
 * Narrows to a non-empty string.
 * @param value The JSON value.
 * @param at Where the value sits in the file, for errors.
 */
function string(value: Json | undefined, at: string): string {
	if (typeof value !== 'string' || value.length === 0) {
		throw new LayoutError(`${at}: expected a non-empty string`);
	}
	return value;
}

/**
 * One editor action that builds a tab. `newGroup` adds a group next to the active one and activates it;
 * `focus` moves the active group by `delta` places in the editor's grid order; `terminal` opens one in the active group.
 */
export type Step =
	| { readonly kind: 'newGroup'; readonly direction: SplitDirection }
	| { readonly kind: 'focus'; readonly delta: number }
	| { readonly kind: 'terminal'; readonly pane: TerminalPane };

/**
 * Plans how to build a tab's split tree with editor-group commands, starting from one empty active group.
 * A new group lands right after the active one in grid order, so the leaves end up in tree order. Children
 * are filled last to first, so filling one never shifts the place of a sibling still to fill.
 * Ends with the first terminal active.
 * @param tab The tab's split tree.
 */
export function planTab(tab: Pane): Step[] {
	const steps: Step[] = [];
	let active = 0;
	const moveTo = (place: number) => {
		if (place !== active) {
			steps.push({ kind: 'focus', delta: place - active });
			active = place;
		}
	};
	const build = (node: Pane, start: number) => {
		if (node.kind === 'terminal') {
			steps.push({ kind: 'terminal', pane: node });
			return;
		}
		for (let i = 1; i < node.panes.length; i++) {
			steps.push({ kind: 'newGroup', direction: node.direction });
			active++;
		}
		for (let i = node.panes.length - 1; i >= 0; i--) {
			moveTo(start + i);
			build(node.panes[i], start + i);
		}
	};
	build(tab, 0);
	moveTo(0);
	return steps;
}
