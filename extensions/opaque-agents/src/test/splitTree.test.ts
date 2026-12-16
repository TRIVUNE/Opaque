/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { equalize, focusDirection, focusPane, insert, layoutDividers, layoutRects, neighbour, setRatio, remove, resize, split, toggleZoom, type PaneNode, type Rect, type TerminalTab } from '../../view/splitTree.ts';

const bounds = { width: 1000, height: 600 };

function single(): TerminalTab {
	return { id: 't', root: { kind: 'pane', paneId: 'a' }, focused: 'a' };
}

function leaves(node: PaneNode): string[] {
	return node.kind === 'pane' ? [node.paneId] : [...leaves(node.first), ...leaves(node.second)];
}

function area(rects: Map<string, Rect>): number {
	let total = 0;
	for (const r of rects.values()) {
		total += r.width * r.height;
	}
	return total;
}

function overlaps(a: Rect, b: Rect): boolean {
	return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

test('split right then below gives three rects that tile the tab', () => {
	let tab = split(single(), 'a', 'right', 'b');
	tab = split(tab, 'b', 'below', 'c');
	const rects = layoutRects(tab, 1001, 601);
	assert.deepStrictEqual([...rects.keys()].sort(), ['a', 'b', 'c']);
	assert.equal(area(rects), 1001 * 601);
	const list = [...rects.values()];
	for (let i = 0; i < list.length; i++) {
		assert.ok(Number.isInteger(list[i].x) && Number.isInteger(list[i].width) && Number.isInteger(list[i].height));
		for (let j = i + 1; j < list.length; j++) {
			assert.equal(overlaps(list[i], list[j]), false);
		}
	}
	assert.deepStrictEqual(rects.get('a'), { x: 0, y: 0, width: 501, height: 601 });
});

test('split puts the new pane after the old one, at ratio 0.5, and does not change its input', () => {
	const before = single();
	const copy = JSON.parse(JSON.stringify(before));
	const tab = split(before, 'a', 'below', 'b');
	assert.deepStrictEqual(before, copy);
	assert.deepStrictEqual(tab.root, {
		kind: 'split', direction: 'below', ratio: 0.5,
		first: { kind: 'pane', paneId: 'a' }, second: { kind: 'pane', paneId: 'b' },
	});
	assert.equal(tab.focused, 'b');
});

test('remove collapses the parent split', () => {
	let tab = split(single(), 'a', 'right', 'b');
	tab = split(tab, 'b', 'below', 'c');
	const next = remove(tab, 'b');
	assert.ok(next);
	assert.deepStrictEqual(leaves(next.root), ['a', 'c']);
	assert.equal(next.root.kind === 'split' && next.root.direction, 'right');
	assert.ok(leaves(next.root).includes(next.focused));
});

test('removing the last pane returns undefined', () => {
	assert.equal(remove(single(), 'a'), undefined);
});

test('removing a pane that is not there returns the same layout', () => {
	const tab = split(single(), 'a', 'right', 'b');
	assert.deepStrictEqual(remove(tab, 'zz'), tab);
});

test('focus left from the right pane', () => {
	let tab = split(single(), 'a', 'right', 'b');
	tab = split(tab, 'b', 'below', 'c');
	assert.equal(focusDirection(tab, 'c', 'left', bounds), 'a');
	assert.equal(focusDirection(tab, 'b', 'down', bounds), 'c');
	assert.equal(focusDirection(tab, 'c', 'up', bounds), 'b');
	assert.equal(focusDirection(tab, 'a', 'right', bounds), 'b');
});

test('focus stays on the same pane when nothing lies that way', () => {
	const tab = split(single(), 'a', 'right', 'b');
	assert.equal(focusDirection(tab, 'a', 'left', bounds), 'a');
	assert.equal(focusDirection(tab, 'b', 'right', bounds), 'b');
	assert.equal(focusDirection(tab, 'a', 'up', bounds), 'a');
});

test('resize clamps', () => {
	const tab = split(single(), 'a', 'right', 'b');
	const wide = resize(tab, 'a', 'x', 100000, bounds);
	assert.equal(wide.root.kind === 'split' && wide.root.ratio, 0.9);
	const narrow = resize(tab, 'a', 'x', -100000, bounds);
	assert.equal(narrow.root.kind === 'split' && narrow.root.ratio, 0.1);
});

test('resizing a pane that is not in the tab changes nothing', () => {
	const tab = split(single(), 'a', 'right', 'b');
	assert.deepEqual(resize(tab, 'gone', 'x', 50, bounds), tab);
});

test('resize moves the divider by pixels of the bounds', () => {
	const tab = split(single(), 'a', 'right', 'b');
	const moved = resize(tab, 'b', 'x', 100, bounds);
	assert.equal(moved.root.kind === 'split' && moved.root.ratio, 0.6);
	assert.equal(layoutRects(moved, 1000, 600).get('a')?.width, 600);
});

test('resize uses the nearest split of the right axis, or changes nothing', () => {
	let tab = split(single(), 'a', 'right', 'b');
	tab = split(tab, 'b', 'below', 'c');
	const moved = resize(tab, 'c', 'y', 60, bounds);
	assert.ok(moved.root.kind === 'split' && moved.root.second.kind === 'split');
	assert.equal(moved.root.ratio, 0.5);
	assert.equal(moved.root.second.ratio, 0.6);
	assert.deepStrictEqual(resize(single(), 'a', 'x', 50, bounds), single());
});

test('equalize three in a row gives thirds', () => {
	let tab = split(single(), 'a', 'right', 'b');
	tab = split(tab, 'b', 'right', 'c');
	const even = equalize(tab);
	const rects = layoutRects(even, 900, 600);
	assert.deepStrictEqual([rects.get('a')?.width, rects.get('b')?.width, rects.get('c')?.width], [300, 300, 300]);
});

test('equalize counts a perpendicular subtree as one', () => {
	let tab = split(single(), 'a', 'right', 'b');
	tab = split(tab, 'b', 'below', 'c');
	tab = split(tab, 'c', 'below', 'd');
	const even = equalize(tab);
	assert.equal(even.root.kind === 'split' && even.root.ratio, 0.5);
});

test('zoom shows only that pane at full size, and toggles off', () => {
	const tab = split(single(), 'a', 'right', 'b');
	const zoomed = toggleZoom(tab, 'a');
	assert.equal(zoomed.zoomed, 'a');
	assert.deepStrictEqual([...layoutRects(zoomed, 800, 500)], [['a', { x: 0, y: 0, width: 800, height: 500 }]]);
	assert.equal(toggleZoom(zoomed, 'a').zoomed, undefined);
});

test('zoom is cleared by split', () => {
	const tab = toggleZoom(split(single(), 'a', 'right', 'b'), 'a');
	assert.equal(split(tab, 'a', 'below', 'c').zoomed, undefined);
});

test('zoom is cleared by moving focus', () => {
	const tab = toggleZoom(split(single(), 'a', 'right', 'b'), 'a');
	const moved = focusPane(tab, 'b');
	assert.equal(moved.zoomed, undefined);
	assert.equal(moved.focused, 'b');
});

test('removing the zoomed pane clears zoom', () => {
	const tab = toggleZoom(split(single(), 'a', 'right', 'b'), 'b');
	assert.equal(remove(tab, 'b')?.zoomed, undefined);
});

test('insert puts a new pane on the chosen side of the target', () => {
	const base = split(single(), 'a', 'right', 'b');
	const left = layoutRects(insert(base, 'b', 'left', 'c'), 900, 600);
	const bottom = layoutRects(insert(base, 'b', 'bottom', 'd'), 900, 600);
	assert.ok(left.get('c')!.x < left.get('b')!.x && left.get('c')!.x > left.get('a')!.x);
	assert.equal(bottom.get('d')!.y > bottom.get('b')!.y, true);
	assert.equal(bottom.get('d')!.x, bottom.get('b')!.x);
	const top = layoutRects(insert(base, 'a', 'top', 'e'), 900, 600);
	assert.ok(top.get('e')!.y < top.get('a')!.y);
	const right = insert(base, 'a', 'right', 'f');
	assert.equal(right.focused, 'f');
});

test('insert of a pane that is in the tab moves it, and zoom clears', () => {
	let tab = split(single(), 'a', 'right', 'b');
	tab = split(tab, 'b', 'below', 'c');
	const moved = insert({ ...tab, zoomed: 'c' }, 'a', 'top', 'c');
	assert.deepStrictEqual(leaves(moved.root).sort(), ['a', 'b', 'c']);
	assert.equal(moved.zoomed, undefined);
	const rects = layoutRects(moved, 1000, 600);
	assert.ok(rects.get('c')!.y < rects.get('a')!.y);
	assert.equal(rects.get('c')!.x, rects.get('a')!.x);
	assert.equal(area(rects), 1000 * 600);
});

test('insert onto itself or a missing target changes nothing', () => {
	const tab = split(single(), 'a', 'right', 'b');
	assert.equal(insert(tab, 'a', 'left', 'a'), tab);
	assert.equal(insert(tab, 'zz', 'left', 'b'), tab);
});

test('dividers sit on the boundaries, and setRatio moves one within limits', () => {
	let tab = split(single(), 'a', 'right', 'b');
	tab = split(tab, 'b', 'below', 'c');
	const dividers = layoutDividers(tab, 1000, 600);
	assert.deepStrictEqual(dividers.map(d => [d.axis, d.position, d.path.join('/')]), [['x', 500, ''], ['y', 300, 'second']]);
	assert.equal(layoutRects(setRatio(tab, [], 0.3), 1000, 600).get('b')!.x, 300);
	assert.equal(layoutRects(setRatio(tab, [], 0.99), 1000, 600).get('b')!.x, 900);
	assert.equal(layoutRects(setRatio(tab, ['second'], 0.25), 1000, 600).get('c')!.y, 150);
	assert.deepStrictEqual(layoutDividers({ ...tab, zoomed: 'a' }, 1000, 600), []);
});

test('neighbour tells where a pane was, so undo can put it back', () => {
	let tab = split(single(), 'a', 'right', 'b');
	tab = split(tab, 'b', 'below', 'c');
	assert.deepStrictEqual(neighbour(tab, 'a'), { nextTo: 'b', side: 'left' });
	assert.deepStrictEqual(neighbour(tab, 'c'), { nextTo: 'b', side: 'bottom' });
	assert.equal(neighbour(single(), 'a'), undefined);
	const back = insert(remove(tab, 'a')!, 'b', 'left', 'a');
	assert.deepStrictEqual(layoutRects(back, 1000, 600).get('a')!.x, 0);
});
