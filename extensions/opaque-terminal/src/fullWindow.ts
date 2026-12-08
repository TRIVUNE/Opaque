/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/** A workbench part that full-window mode hides. */
export type Part = 'sideBar' | 'panel' | 'secondarySideBar';

export const parts: readonly Part[] = ['sideBar', 'panel', 'secondarySideBar'];

/** Full-window mode: off, or on with the parts it hid (and so must bring back). */
export type FullWindow = { readonly kind: 'off' } | { readonly kind: 'on'; readonly hidden: readonly Part[] };

export interface Toggle {
	readonly next: FullWindow;
	readonly hide: readonly Part[];
	readonly show: readonly Part[];
}

/**
 * Toggles full-window mode. Turning it on hides every visible part; turning it off shows only those again.
 * @param state The current mode.
 * @param visible The parts visible now (only read when turning on).
 */
export function toggleFullWindow(state: FullWindow, visible: readonly Part[]): Toggle {
	if (state.kind === 'on') {
		return { next: { kind: 'off' }, hide: [], show: state.hidden };
	}
	return { next: { kind: 'on', hidden: visible }, hide: visible, show: [] };
}
