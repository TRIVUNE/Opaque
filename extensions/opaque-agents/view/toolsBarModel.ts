/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The rules of the tools bar that need no DOM, so they are tested without one.

/** The smallest width of the bar. */
export const minToolsWidth = 320;
/** The largest share of the window the bar may take. */
const maxToolsShare = 0.7;
/** How many folders keep their page, so going back to a pane is instant. */
export const maxToolsPages = 4;

/** Clamps a bar width to the allowed range for a window width. */
export function clampToolsWidth(width: number, windowWidth: number): number {
	const max = Math.max(minToolsWidth, Math.floor(windowWidth * maxToolsShare));
	return Math.min(Math.max(width, minToolsWidth), max);
}

/** Marks an entry as the last one used, and drops the ones used longest ago beyond `limit`. Returns what was dropped. */
export function keepRecent<T>(entries: Map<string, T>, key: string, value: T, limit: number): T[] {
	entries.delete(key);
	entries.set(key, value);
	const dropped: T[] = [];
	for (const [oldest, entry] of entries) {
		if (entries.size <= limit) {
			break;
		}
		entries.delete(oldest);
		dropped.push(entry);
	}
	return dropped;
}
