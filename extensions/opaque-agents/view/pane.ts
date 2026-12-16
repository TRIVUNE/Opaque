/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type { Rect } from './splitTree.ts';

/**
 * What the workspace needs of a pane in a tab. A terminal is the only kind for now (`terminalPane.ts`); a file,
 * Changes or browser pane would implement the same interface.
 */
export interface Pane {
	readonly id: string;
	/** The pane's own element. The workspace puts it in the stage; the pane fills it. */
	readonly element: HTMLElement;
	/** The pane is in the active tab: visible and drawing. */
	show(): void;
	/** The pane is in another tab or zoomed away: not drawing, but alive. */
	hide(): void;
	/** The pane's rectangle in the stage. */
	resize(rect: Rect): void;
	/** Gives the pane the keyboard. */
	focus(): void;
	/** Ends the pane's views and streams and removes its element. */
	dispose(): void;
}
