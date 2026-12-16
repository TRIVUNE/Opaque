/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *
 *  A TypeScript port of the logic of Ghostty's src/datastruct/split_tree.zig.
 *  Copyright (c) 2024 Mitchell Hashimoto, Ghostty contributors. MIT License.
 *--------------------------------------------------------------------------------------------*/

/** A pane, or a split of two subtrees. `ratio` is the first child's share of the split. */
export type PaneNode =
	| { kind: 'pane'; paneId: string }
	| { kind: 'split'; direction: 'right' | 'below'; ratio: number; first: PaneNode; second: PaneNode };

/** One tab: a free split tree of panes. Every operation returns a new tab. */
export interface TerminalTab {
	id: string;
	name?: string;
	root: PaneNode;
	focused: string;
	zoomed?: string;
}

/** A pixel rectangle. */
export interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

const minRatio = 0.1;
const maxRatio = 0.9;

/** Whether the tree holds the pane. */
function contains(node: PaneNode, paneId: string): boolean {
	return node.kind === 'pane' ? node.paneId === paneId : contains(node.first, paneId) || contains(node.second, paneId);
}

function firstLeaf(node: PaneNode): string {
	return node.kind === 'pane' ? node.paneId : firstLeaf(node.first);
}

/** Replaces the pane `paneId` with `replacement`. Ghostty `split` (lines 522-587). */
function replacePane(node: PaneNode, paneId: string, replacement: PaneNode): PaneNode {
	if (node.kind === 'pane') {
		return node.paneId === paneId ? replacement : node;
	}
	return { ...node, first: replacePane(node.first, paneId, replacement), second: replacePane(node.second, paneId, replacement) };
}

/**
 * Splits `paneId`: the new pane goes after it (right or below) at ratio 0.5 and gets focus.
 * Splitting clears zoom (Ghostty line 584).
 */
export function split(tab: TerminalTab, paneId: string, direction: 'right' | 'below', newPaneId: string): TerminalTab {
	if (!contains(tab.root, paneId)) {
		return tab;
	}
	const node: PaneNode = {
		kind: 'split', direction, ratio: 0.5,
		first: { kind: 'pane', paneId },
		second: { kind: 'pane', paneId: newPaneId },
	};
	return { id: tab.id, name: tab.name, root: replacePane(tab.root, paneId, node), focused: newPaneId };
}

/** Removes the pane and puts its sibling in the parent's place (Ghostty `remove`, lines 589-709). */
function removeNode(node: PaneNode, paneId: string): PaneNode | undefined {
	if (node.kind === 'pane') {
		return node.paneId === paneId ? undefined : node;
	}
	const first = removeNode(node.first, paneId);
	const second = removeNode(node.second, paneId);
	if (!first) {
		return second;
	}
	if (!second) {
		return first;
	}
	return { ...node, first, second };
}

/**
 * Removes a pane. Returns undefined when it was the last one.
 * If the focused or zoomed pane goes, focus moves to the first pane of the sibling and zoom clears.
 */
export function remove(tab: TerminalTab, paneId: string): TerminalTab | undefined {
	if (!contains(tab.root, paneId)) {
		return tab;
	}
	const root = removeNode(tab.root, paneId);
	if (!root) {
		return undefined;
	}
	const next: TerminalTab = { id: tab.id, name: tab.name, root, focused: tab.focused };
	if (tab.focused === paneId) {
		next.focused = siblingFocus(tab.root, paneId) ?? firstLeaf(root);
	}
	if (tab.zoomed !== undefined && tab.zoomed !== paneId) {
		next.zoomed = tab.zoomed;
	}
	return next;
}

/** The first pane of the sibling that takes over the place of `paneId`. */
function siblingFocus(node: PaneNode, paneId: string): string | undefined {
	if (node.kind === 'pane') {
		return undefined;
	}
	if (node.first.kind === 'pane' && node.first.paneId === paneId) {
		return firstLeaf(node.second);
	}
	if (node.second.kind === 'pane' && node.second.paneId === paneId) {
		return firstLeaf(node.first);
	}
	return siblingFocus(node.first, paneId) ?? siblingFocus(node.second, paneId);
}

/** Size of the first child: rounded, and at least 1 pixel for each child when there is room. */
function firstSize(size: number, ratio: number): number {
	const wanted = Math.round(size * ratio);
	return size >= 2 ? Math.min(Math.max(wanted, 1), size - 1) : size;
}

function layoutNode(node: PaneNode, rect: Rect, out: Map<string, Rect>): void {
	if (node.kind === 'pane') {
		out.set(node.paneId, rect);
		return;
	}
	if (node.direction === 'right') {
		const width = firstSize(rect.width, node.ratio);
		layoutNode(node.first, { ...rect, width }, out);
		layoutNode(node.second, { ...rect, x: rect.x + width, width: rect.width - width }, out);
	} else {
		const height = firstSize(rect.height, node.ratio);
		layoutNode(node.first, { ...rect, height }, out);
		layoutNode(node.second, { ...rect, y: rect.y + height, height: rect.height - height }, out);
	}
}

/** Pixel rectangles that tile `width` by `height` exactly. A zoomed tab shows only the zoomed pane. */
export function layoutRects(tab: TerminalTab, width: number, height: number): Map<string, Rect> {
	const out = new Map<string, Rect>();
	if (tab.zoomed !== undefined && contains(tab.root, tab.zoomed)) {
		out.set(tab.zoomed, { x: 0, y: 0, width, height });
		return out;
	}
	layoutNode(tab.root, { x: 0, y: 0, width, height }, out);
	return out;
}

/** Sets the focused pane and clears zoom (Ghostty `goto` clears zoom). */
export function focusPane(tab: TerminalTab, paneId: string): TerminalTab {
	if (!contains(tab.root, paneId)) {
		return tab;
	}
	return { id: tab.id, name: tab.name, root: tab.root, focused: paneId };
}

/**
 * The nearest pane whose rectangle lies in the direction, or `from` when none does.
 * Port of Ghostty `nearest` (lines 407-452): no wrap; distance is between top-left corners.
 */
export function focusDirection(tab: TerminalTab, from: string, direction: 'left' | 'right' | 'up' | 'down', bounds: { width: number; height: number }): string {
	const rects = new Map<string, Rect>();
	layoutNode(tab.root, { x: 0, y: 0, width: bounds.width, height: bounds.height }, rects);
	const target = rects.get(from);
	if (!target) {
		return from;
	}
	let best: string | undefined;
	let bestDistance = Infinity;
	for (const [paneId, rect] of rects) {
		if (paneId === from) {
			continue;
		}
		const inDirection = direction === 'left' ? rect.x + rect.width <= target.x
			: direction === 'right' ? rect.x >= target.x + target.width
				: direction === 'up' ? rect.y + rect.height <= target.y
					: rect.y >= target.y + target.height;
		if (!inDirection) {
			continue;
		}
		const distance = Math.hypot(rect.x - target.x, rect.y - target.y);
		if (distance < bestDistance) {
			best = paneId;
			bestDistance = distance;
		}
	}
	return best ?? from;
}

/** Moves the divider of the nearest ancestor split of the axis (Ghostty `resize`, lines 847-902). */
function resizeNode(node: PaneNode, paneId: string, direction: 'right' | 'below', delta: number, rect: Rect): PaneNode | undefined {
	if (node.kind === 'pane') {
		return undefined;
	}
	const horizontal = node.direction === 'right';
	const size = firstSize(horizontal ? rect.width : rect.height, node.ratio);
	const firstRect = horizontal ? { ...rect, width: size } : { ...rect, height: size };
	const secondRect = horizontal
		? { ...rect, x: rect.x + size, width: rect.width - size }
		: { ...rect, y: rect.y + size, height: rect.height - size };
	// The nearest split is the deepest one, so look in the children first.
	const inFirst = contains(node.first, paneId);
	const child = resizeNode(inFirst ? node.first : node.second, paneId, direction, delta, inFirst ? firstRect : secondRect);
	if (child) {
		return inFirst ? { ...node, first: child } : { ...node, second: child };
	}
	if (node.direction !== direction) {
		return undefined;
	}
	const total = horizontal ? rect.width : rect.height;
	if (total === 0) {
		return undefined;
	}
	const ratio = Math.min(Math.max(node.ratio + delta / total, minRatio), maxRatio);
	return { ...node, ratio };
}

/**
 * Moves the nearest ancestor split of the axis ('x' = a right split, 'y' = a below split) by `delta`
 * pixels of `bounds`. Positive is right or down. The ratio stays in [0.1, 0.9].
 * Changes nothing when no such split exists.
 */
export function resize(tab: TerminalTab, paneId: string, axis: 'x' | 'y', delta: number, bounds: { width: number; height: number }): TerminalTab {
	if (!contains(tab.root, paneId)) {
		return tab;
	}
	const root = resizeNode(tab.root, paneId, axis === 'x' ? 'right' : 'below', delta, { x: 0, y: 0, width: bounds.width, height: bounds.height });
	return root ? { ...tab, root } : tab;
}

/** Leaves along the split's own axis; a subtree of the other axis counts as one (Ghostty `weight`, lines 814-831). */
function weight(node: PaneNode, direction: 'right' | 'below'): number {
	if (node.kind === 'pane') {
		return 1;
	}
	return node.direction === direction ? weight(node.first, direction) + weight(node.second, direction) : 1;
}

function equalizeNode(node: PaneNode): PaneNode {
	if (node.kind === 'pane') {
		return node;
	}
	const left = weight(node.first, node.direction);
	const right = weight(node.second, node.direction);
	return { ...node, ratio: left / (left + right), first: equalizeNode(node.first), second: equalizeNode(node.second) };
}

/** Gives each split a ratio from the weights of its children (Ghostty `equalize`, lines 776-812). */
export function equalize(tab: TerminalTab): TerminalTab {
	return { ...tab, root: equalizeNode(tab.root) };
}

/** Zooms the pane, or unzooms when it already is zoomed (Ghostty `zoom`, lines 232-250). */
export function toggleZoom(tab: TerminalTab, paneId: string): TerminalTab {
	if (!contains(tab.root, paneId)) {
		return tab;
	}
	if (tab.zoomed === paneId) {
		return { id: tab.id, name: tab.name, root: tab.root, focused: tab.focused };
	}
	return { ...tab, focused: paneId, zoomed: paneId };
}
