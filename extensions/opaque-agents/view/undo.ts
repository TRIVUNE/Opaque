/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type { TerminalTab } from './splitTree.ts';

/** Where a pane goes when it comes back: beside `nextTo`, on `side`. */
export type DropSide = 'left' | 'right' | 'top' | 'bottom';

/** Something the user closed. Its terminals keep running in `hc` until it expires. */
export type ClosedItem =
	| { readonly kind: 'pane'; readonly tabId: string; readonly paneId: string; readonly nextTo: string; readonly side: DropSide; readonly paneIds: readonly string[] }
	| { readonly kind: 'tab'; readonly tab: TerminalTab; readonly index: number; readonly paneIds: readonly string[] };

/** How long a closed pane or tab can be brought back. */
export const undoWindowMs = 60_000;

/** The label of a terminal whose pane was closed: the epoch milliseconds of the close. Undo removes it. */
export const closedLabel = 'opx.closed';

/**
 * The terminals whose pane was closed more than 60 s ago, from their labels. This is for the next start of the view,
 * which finds what a view that went away could not end. A missing or unreadable label never counts.
 */
export function staleClosed(terminals: ReadonlyArray<{ readonly address: string; readonly labels?: Readonly<Record<string, string>> }>, now: number): string[] {
	const stale: string[] = [];
	for (const terminal of terminals) {
		const text = terminal.labels?.[closedLabel];
		const closedAt = text !== undefined && /^[0-9]+$/u.test(text) ? Number(text) : Number.NaN;
		if (now - closedAt > undoWindowMs) {
			stale.push(terminal.address);
		}
	}
	return stale;
}

/** The closed panes and tabs of the last minute, newest last. */
export class UndoStack {
	private items: Array<{ readonly item: ClosedItem; readonly at: number }> = [];
	private readonly onExpire: (item: ClosedItem) => void;

	/** @param onExpire Called once for each item that ran out of time: the caller ends its terminals. */
	constructor(onExpire: (item: ClosedItem) => void) {
		this.onExpire = onExpire;
	}

	push(item: ClosedItem, now: number): void {
		this.expire(now);
		this.items.push({ item, at: now });
	}

	/** The newest item that is not too old, or undefined. */
	pop(now: number): ClosedItem | undefined {
		this.expire(now);
		return this.items.pop()?.item;
	}

	/** Drops the items older than 60 s and reports each. */
	expire(now: number): void {
		const old = this.items.filter(entry => now - entry.at > undoWindowMs);
		if (old.length === 0) {
			return;
		}
		this.items = this.items.filter(entry => now - entry.at <= undoWindowMs);
		for (const entry of old) {
			this.onExpire(entry.item);
		}
	}
}
