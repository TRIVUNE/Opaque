/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The two drags of the workspace: a divider (moves the ratio of a split) and a pane's header (moves the pane beside
// another one). A drag holds the pointer, so it still gets its moves outside the page. It ends when the button is
// up, when a move says no button is down (the release happened outside the page), or when the user cancels it with
// Escape or by leaving the window: then the layout goes back to what it was.

import { layoutRects, setRatio, type Divider, type Rect, type TerminalTab } from './splitTree.ts';
import type { DropSide } from './undo.ts';

/** What the drags need of the workspace. */
export interface DragHost {
	/** The element that holds the panes: it holds the pointer and shows the drop mark. */
	readonly stage: HTMLElement;
	readonly dropIndicator: HTMLElement;
	activeTab(): TerminalTab | undefined;
	stageSize(): { readonly width: number; readonly height: number };
	/** Puts a tab's data back, by its id, and draws. */
	setTab(tab: TerminalTab): void;
	/** A drag starts (true) or ends (false); at the end the sizes that waited are sent. */
	dragging(on: boolean): void;
	/** The pane was dropped beside another one. The workspace checks that both are still in the tab. */
	drop(paneId: string, targetId: string, side: DropSide): void;
}

interface DropTarget {
	readonly targetId: string;
	readonly side: DropSide;
	readonly rect: Rect;
}

/** Which pane the pointer is over, and the half of it where the dragged pane would go. */
function dropTargetAt(tab: TerminalTab, paneId: string, width: number, height: number, x: number, y: number): DropTarget | undefined {
	for (const [id, rect] of layoutRects(tab, width, height)) {
		if (id === paneId || x < rect.x || y < rect.y || x >= rect.x + rect.width || y >= rect.y + rect.height) {
			continue;
		}
		const dx = (x - (rect.x + rect.width / 2)) / rect.width;
		const dy = (y - (rect.y + rect.height / 2)) / rect.height;
		const side: DropSide = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'top' : 'bottom');
		const half: Rect = side === 'left' ? { ...rect, width: rect.width / 2 }
			: side === 'right' ? { ...rect, x: rect.x + rect.width / 2, width: rect.width / 2 }
				: side === 'top' ? { ...rect, height: rect.height / 2 }
					: { ...rect, y: rect.y + rect.height / 2, height: rect.height / 2 };
		return { targetId: id, side, rect: half };
	}
	return undefined;
}

/** How one drag reacts. */
interface DragSteps {
	move(event: PointerEvent): void;
	/** The drag ended with the button up (or a move without a button). */
	commit(): void;
	/** The drag was cancelled: put everything back. */
	cancel(): void;
}

/** Runs the divider and header drags. One drag at a time. */
export class Dragger {
	private readonly host: DragHost;
	private stop: (() => void) | undefined;

	constructor(host: DragHost) {
		this.host = host;
	}

	/** Ends the drag that is on, as a cancel. */
	cancel(): void {
		this.stop?.();
	}

	startDivider(divider: Divider, event: PointerEvent): void {
		const base = this.host.activeTab();
		if (base === undefined) {
			return;
		}
		event.preventDefault();
		const origin = this.host.stage.getBoundingClientRect();
		this.begin(event, true, {
			move: moved => {
				const position = divider.axis === 'x' ? moved.clientX - origin.left : moved.clientY - origin.top;
				this.host.setTab(setRatio(base, divider.path, (position - divider.origin) / divider.total));
			},
			commit: () => { },
			cancel: () => this.host.setTab(base),
		});
	}

	startHeader(paneId: string, event: PointerEvent): void {
		const startX = event.clientX;
		const startY = event.clientY;
		const origin = this.host.stage.getBoundingClientRect();
		let started = false;
		let target: DropTarget | undefined;
		const indicator = this.host.dropIndicator;
		this.begin(event, false, {
			move: moved => {
				if (!started && Math.hypot(moved.clientX - startX, moved.clientY - startY) < 4) {
					return;
				}
				if (!started) {
					started = true;
					this.hold(moved.pointerId);
					this.host.dragging(true);
				}
				const tab = this.host.activeTab();
				const { width, height } = this.host.stageSize();
				target = tab === undefined ? undefined : dropTargetAt(tab, paneId, width, height, moved.clientX - origin.left, moved.clientY - origin.top);
				indicator.hidden = target === undefined;
				if (target !== undefined) {
					const style = indicator.style;
					style.left = `${target.rect.x}px`;
					style.top = `${target.rect.y}px`;
					style.width = `${target.rect.width}px`;
					style.height = `${target.rect.height}px`;
				}
			},
			commit: () => {
				if (started && target !== undefined) {
					this.host.drop(paneId, target.targetId, target.side);
				}
			},
			cancel: () => { },
		}, () => {
			indicator.hidden = true;
			return started;
		});
	}

	private hold(pointerId: number): void {
		try {
			this.host.stage.setPointerCapture(pointerId);
		} catch {
			// The pointer is gone already: the window listeners still end the drag.
		}
	}

	/**
	 * Listens until the drag ends.
	 * @param holdAtStart Capture the pointer now (a divider has no click to protect; a header waits for its threshold).
	 * @param afterEnd Runs at the end, and says whether the drag had started (so `dragging(false)` is owed).
	 */
	private begin(event: PointerEvent, holdAtStart: boolean, steps: DragSteps, afterEnd?: () => boolean): void {
		this.cancel();
		const pointerId = event.pointerId;
		if (holdAtStart) {
			this.hold(pointerId);
			this.host.dragging(true);
		}
		let cancelled = false;
		const onMove = (moved: PointerEvent) => {
			if (moved.buttons === 0) {
				// The button was released where this page could not see it.
				end();
				return;
			}
			steps.move(moved);
		};
		const onUp = (up: PointerEvent) => {
			cancelled = up.type === 'pointercancel';
			end();
		};
		const onKey = (key: KeyboardEvent) => {
			if (key.key === 'Escape') {
				key.preventDefault();
				key.stopPropagation();
				cancelled = true;
				end();
			}
		};
		const onBlur = () => {
			cancelled = true;
			end();
		};
		let ended = false;
		const end = () => {
			if (ended) {
				return;
			}
			ended = true;
			this.stop = undefined;
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerup', onUp);
			window.removeEventListener('pointercancel', onUp);
			window.removeEventListener('keydown', onKey, true);
			window.removeEventListener('blur', onBlur);
			try {
				this.host.stage.releasePointerCapture(pointerId);
			} catch {
				// It was not held.
			}
			const startedDrag = afterEnd === undefined ? true : afterEnd();
			if (cancelled) {
				steps.cancel();
			} else {
				steps.commit();
			}
			if (startedDrag) {
				this.host.dragging(false);
			}
		};
		this.stop = () => {
			cancelled = true;
			end();
		};
		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', onUp);
		window.addEventListener('pointercancel', onUp);
		window.addEventListener('keydown', onKey, true);
		window.addEventListener('blur', onBlur);
	}
}
