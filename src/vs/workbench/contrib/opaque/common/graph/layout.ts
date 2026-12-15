/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type { Box, Cord, Graph } from './graph.js';

/** Smallest box width in pixels, so short labels still get a box that is easy to hit. */
const MIN_WIDTH = 40;
/** Width of one label character in pixels. */
export const CHAR_WIDTH = 7;
/** Padding inside a box on each side of the label. */
const PADDING = 12;
/** Height of a box's line of text, and of every plain box, in pixels: ports are named on hover, so they need no band. */
const BOX_HEIGHT = 22;
/** How many ports one side of a box draws full size; a side with more draws small tabs. */
export const MAX_LABELLED_PORTS = 8;
/** Room one port takes along the box's edge, in pixels. */
const PORT_WIDTH = 16;
/** Room one small tab takes along the box's edge, in pixels. */
const TAB_WIDTH = 10;
/** Space between the drawing edge and the boxes. */
const MARGIN = 20;
/** Space between two layers in pixels. */
const LAYER_GAP = 60;
/** Space between two boxes side by side in the same layer. */
const BOX_GAP = 20;
/** Width of the free slot a long cord gets in each row it passes, in pixels. */
export const LANE_WIDTH = 44;
/** The widest a row of boxes may be, in pixels; a wider row continues in a new row below it. */
export const MAX_ROW_WIDTH = 1400;
/** A cord whose sender and receiver are more than this many rows apart is drawn as stubs. */
const STUB_ROW_GAP = 3;
/** A cord whose two rows are more than this many pixels apart is drawn as stubs, even when few rows lie between them. */
const STUB_DISTANCE = 450;
/** An outlet that feeds this many boxes or more draws its cords as stubs. */
const STUB_FAN_OUT = 5;

/** Height of the band that holds a branch's name inside a group box. */
const BRANCH_CAPTION = 14;
/** How many levels of control boxes are drawn inside their parents; deeper ones are plain boxes. */
const MAX_NESTING = 2;
/** The most boxes a picture shows before control boxes are drawn closed: a rule of thumb for what a person can still read. */
const MAX_SHOWN_BOXES = 50;

/** Where a branch of a group box sits: dx, dy is where its drawing starts, relative to the box's top-left corner. */
export interface BranchPlace {
	name: string;
	dx: number;
	dy: number;
	width: number;
	height: number;
	layout: Layout;
}

/** Where a box sits, in pixels; x, y is the top-left corner. A group box also holds the places of its branches. */
export interface Place {
	x: number;
	y: number;
	width: number;
	height: number;
	branches?: BranchPlace[];
}

/** One place per box id, plus the size of the whole drawing and the lanes of cords that skip rows. */
export interface Layout {
	places: Map<number, Place>;
	/** Waypoints of a cord that passes other rows, in travel order, keyed `${from}>${to}`; cords without lanes have no entry. */
	routes: Map<string, { x: number; y: number }[]>;
	/** The cords of the graph drawn as a short named stub at each end; they have no lanes and are not routed. */
	stubs: Set<Cord>;
	width: number;
	height: number;
}

/** The width a box needs for its label and for its ports to stay apart. */
function boxWidth(box: Box, markerCharacters = 0): number {
	const side = (names: string[]) => names.length * (names.length > MAX_LABELLED_PORTS ? TAB_WIDTH : PORT_WIDTH);
	// The exit words end the label's line, so the box makes room for both.
	const shown = box.text ?? box.label;
	const exits = (box.exits ?? (box.exit ? [box.exit] : [])).join(', ');
	const line = (exits ? shown.length + 1 + exits.length : shown.length) + markerCharacters;
	return Math.max(MIN_WIDTH, line * CHAR_WIDTH + 2 * PADDING, side(box.inlets), side(box.outlets));
}

/** Position of the inlet with the given index, on the top edge of the box. */
export function inletPoint(place: Place, index: number, count: number): { x: number; y: number } {
	return { x: place.x + place.width * (index + 0.5) / Math.max(1, count), y: place.y };
}

/** Position of the outlet with the given index, on the bottom edge of the box. */
export function outletPoint(place: Place, index: number, count: number): { x: number; y: number } {
	return { x: place.x + place.width * (index + 0.5) / Math.max(1, count), y: place.y + place.height };
}

/** Number of crossing-reduction sweeps: down, up, down, up. */
const SWEEPS = 4;

/** The index of every box inside its row, by box id. */
function rowIndexes(rows: Box[][]): Map<number, number> {
	const indexes = new Map<number, number>();
	for (const row of rows) {
		row.forEach((box, index) => indexes.set(box.id, index));
	}
	return indexes;
}

/**
 * The barycenter of a box: the average index of the boxes it has cords with in the sweep direction,
 * or its own index when it has none there.
 */
function barycenter(box: Box, cords: Graph['cords'], indexes: ReadonlyMap<number, number>, down: boolean): number {
	const neighbours = cords
		.filter(cord => down ? cord.to === box.id : cord.from === box.id)
		.map(cord => indexes.get(down ? cord.from : cord.to) ?? 0);
	if (neighbours.length === 0) {
		return indexes.get(box.id) ?? 0;
	}
	return neighbours.reduce((sum, index) => sum + index, 0) / neighbours.length;
}

/** Sorts one row by the barycenter of its boxes, ties by id. */
function sortRow(rows: Box[][], layer: number, cords: Graph['cords'], down: boolean): void {
	const indexes = rowIndexes(rows);
	const weighted = rows[layer].map(box => ({ box, weight: barycenter(box, cords, indexes, down) }));
	weighted.sort((a, b) => a.weight - b.weight || a.box.id - b.box.id);
	rows[layer] = weighted.map(entry => entry.box);
}

/** Orders the boxes of every row to reduce crossing cords, starting from id order. */
function untangleRows(rows: Box[][], cords: Graph['cords']): void {
	for (let sweep = 0; sweep < SWEEPS; sweep++) {
		const down = sweep % 2 === 0;
		for (let step = 0; step < rows.length; step++) {
			sortRow(rows, down ? step : rows.length - 1 - step, cords, down);
		}
	}
}

/** The size of a box and, for a group box, where its branches sit inside it (relative to its top-left corner). */
interface BoxSize {
	width: number;
	height: number;
	branches?: BranchPlace[];
}

/** The graph of a branch without its parameters box (id 0) and the cords from it: the group box shows those values as its own inlets. */
function withoutParameters(graph: Graph): Graph {
	return { ...graph, boxes: graph.boxes.filter(box => box.id !== 0), cords: graph.cords.filter(cord => cord.from !== 0 && cord.to !== 0) };
}

/** Whether the box is drawn with its branches inside it, unless it is closed. */
function opensAt(box: Box, level: number): boolean {
	return box.kind === 'control' && !!box.branches?.length && level <= MAX_NESTING;
}

/** The boxes drawn inside an open control box, in code order. */
function branchBoxes(box: Box): Box[] {
	return (box.branches ?? []).flatMap(branch => withoutParameters(branch.graph).boxes.sort((a, b) => a.id - b.id));
}

/**
 * The control boxes to draw closed, so that the picture shows `MAX_SHOWN_BOXES` boxes or fewer.
 * Inner ones close first: often one loop holds nearly the whole function, and closing it would leave nothing to read.
 */
function closeControlBoxes(graph: Graph): Set<Box> {
	const counts = new Map<Box, number>();
	const shownBy = (box: Box, level: number): number => {
		if (!opensAt(box, level)) {
			return 1;
		}
		const count = branchBoxes(box).reduce((sum, inner) => sum + shownBy(inner, level + 1), 1);
		counts.set(box, count);
		return count;
	};
	const boxes = [...graph.boxes].sort((a, b) => a.id - b.id);
	let shown = boxes.reduce((sum, box) => sum + shownBy(box, 1), 0);
	const closed = new Set<Box>();
	if (shown <= MAX_SHOWN_BOXES) {
		return closed;
	}

	const countOf = (box: Box): number => counts.get(box) ?? 1;
	const closeLargest = (open: Box[], sizeOf: (box: Box) => number): void => {
		// The sort is stable, so of two boxes that hold as many the first in code order closes.
		for (const box of open.sort((a, b) => sizeOf(b) - sizeOf(a))) {
			if (shown <= MAX_SHOWN_BOXES) {
				return;
			}
			closed.add(box);
			shown -= sizeOf(box) - 1;
		}
	};
	// Only a box the pane can open again in full closes: opening shows the first branch, so one branch, reached through first branches.
	const canClose = (box: Box): boolean => counts.has(box) && box.branches?.length === 1;
	const firstBranchBoxes = (box: Box): Box[] => branchBoxes({ ...box, branches: box.branches?.slice(0, 1) });
	const top = boxes.filter(box => counts.has(box));
	closeLargest(top.flatMap(box => firstBranchBoxes(box).filter(canClose)), countOf);
	closeLargest(top.filter(canClose), box => branchBoxes(box).reduce((sum, inner) => sum + (closed.has(inner) ? 1 : countOf(inner)), 1));
	return closed;
}

/** Sizes a box. A control box with branches that is not closed and not too deep grows to hold its branches side by side. */
function sizeBox(box: Box, level: number, closed: ReadonlySet<Box>): BoxSize {
	if (!box.branches?.length || !opensAt(box, level) || closed.has(box)) {
		// A box that hides its branches makes room for the marker that says it can be opened.
		return { width: boxWidth(box, box.branches?.length ? 2 : 0), height: BOX_HEIGHT };
	}

	const width = boxWidth(box);
	const inner = box.branches.map(branch => ({ name: branch.name, layout: layoutGraph(withoutParameters(branch.graph), level + 1, MAX_ROW_WIDTH, closed) }));
	const total = inner.reduce((sum, branch) => sum + branch.layout.width + PADDING, PADDING);
	const groupWidth = Math.max(width, total);
	const tallest = Math.max(...inner.map(branch => branch.layout.height));

	// Branches are centred as a block; each drawing starts under the header and its caption band.
	let left = (groupWidth - total) / 2 + PADDING;
	const top = BOX_HEIGHT + BRANCH_CAPTION;
	const branches = inner.map(branch => {
		const place: BranchPlace = { name: branch.name, dx: left, dy: top, width: branch.layout.width, height: branch.layout.height, layout: branch.layout };
		left += branch.layout.width + PADDING;
		return place;
	});
	return { width: groupWidth, height: BOX_HEIGHT + BRANCH_CAPTION + tallest + PADDING, branches };
}

/** The ids of the boxes that lie on a cycle of the cords (or between two cycles), found by removing boxes with no way in or no way out. */
function boxesInCycles(ids: number[], cords: Cord[]): Set<number> {
	const remaining = new Set(ids);
	let changed = true;
	while (changed) {
		changed = false;
		for (const id of [...remaining]) {
			const hasWayIn = cords.some(cord => cord.to === id && remaining.has(cord.from));
			const hasWayOut = cords.some(cord => cord.from === id && remaining.has(cord.to));
			if (!hasWayIn || !hasWayOut) {
				remaining.delete(id);
				changed = true;
			}
		}
	}
	return remaining;
}

/**
 * The cords that decide the layers: no cord from a box to itself, and one cord less for every cycle.
 * A cycle is broken at the cord that points into the box with most outgoing cords (tie: lower id), so that box ends up on top
 * and the cord runs up.
 */
function layeringCords(ids: number[], cords: Cord[]): Cord[] {
	const known = new Set(ids);
	// Several names between two boxes are one dependency, so "imported most" counts boxes, not names.
	const pairs = [...new Map(cords.map(cord => [routeKey(cord), cord])).values()];
	const kept = pairs.filter(cord => cord.from !== cord.to && known.has(cord.from) && known.has(cord.to));
	const outgoing = (id: number): number => kept.filter(cord => cord.from === id).length;
	for (let cyclic = boxesInCycles(ids, kept); cyclic.size > 0; cyclic = boxesInCycles(ids, kept)) {
		const [importedMost] = [...cyclic].sort((a, b) => outgoing(b) - outgoing(a) || a - b);
		const [cut] = kept.filter(cord => cord.to === importedMost && cyclic.has(cord.from)).sort((a, b) => a.from - b.from);
		kept.splice(kept.indexOf(cut), 1);
	}
	return kept;
}

/**
 * The layer of every box: the longest path from the top over the cords, so a box always sits below the boxes that send to it.
 * Box 0 (the parameters) is layer 0 and every other box starts at layer 1.
 */
function assignLayers(boxes: Box[], cords: Cord[]): Map<number, number> {
	const kept = layeringCords(boxes.map(box => box.id), cords);
	const layers = new Map(boxes.map((box): [number, number] => [box.id, box.id === 0 ? 0 : 1]));
	const waiting = new Map(boxes.map((box): [number, number] => [box.id, kept.filter(cord => cord.to === box.id).length]));
	const ready = boxes.filter(box => waiting.get(box.id) === 0).map(box => box.id);
	for (const id of ready) {
		for (const cord of kept.filter(entry => entry.from === id)) {
			layers.set(cord.to, Math.max(layers.get(cord.to) ?? 0, (layers.get(id) ?? 0) + 1));
			waiting.set(cord.to, (waiting.get(cord.to) ?? 0) - 1);
			if (waiting.get(cord.to) === 0) {
				ready.push(cord.to);
			}
		}
	}
	return layers;
}

/** Splits a row into lines no wider than `maxWidth`, keeping its order; a single box wider than that has its own line. */
function wrapRow(row: Box[], widthOf: (box: Box) => number, maxWidth: number): Box[][] {
	const lines: Box[][] = [];
	let line: Box[] = [];
	let lineWidth = 0;
	for (const box of row) {
		const needed = line.length === 0 ? widthOf(box) : lineWidth + BOX_GAP + widthOf(box);
		if (line.length > 0 && needed > maxWidth) {
			lines.push(line);
			line = [];
			lineWidth = 0;
		}
		lineWidth = line.length === 0 ? widthOf(box) : lineWidth + BOX_GAP + widthOf(box);
		line.push(box);
	}
	if (line.length > 0) {
		lines.push(line);
	}
	return lines;
}

/** A cord whose two ends are more than one row apart; `first` and `last` are the rows of its sender and receiver. */
interface LongCord {
	key: string;
	from: number;
	to: number;
	first: number;
	last: number;
}

/** What fills a row: a box, or the lane of the cord with `laneKey`. */
interface Slot {
	box?: Box;
	laneKey?: string;
}

/** The key of a cord in `Layout.routes`. */
function routeKey(cord: Cord): string {
	return `${cord.from}>${cord.to}`;
}

/** The cords whose ends are more than one row apart, one per sender and receiver. */
function findLongCords(cords: Cord[], rowOf: ReadonlyMap<number, number>): LongCord[] {
	const found = new Map<string, LongCord>();
	for (const cord of cords) {
		const first = rowOf.get(cord.from);
		const last = rowOf.get(cord.to);
		if (first === undefined || last === undefined || Math.abs(last - first) < 2) {
			continue;
		}
		found.set(routeKey(cord), { key: routeKey(cord), from: cord.from, to: cord.to, first, last });
	}
	return [...found.values()];
}

/**
 * The cords to draw as stubs: too long, from an outlet with too many users, or touching a busy box.
 * A folder box has one outlet per box it feeds, so for the cords that have a folder box at one end a box that feeds or is fed by too many boxes is busy as a whole.
 * A type-only cord is hidden already, so it is neither a stub nor a user.
 */
function stubCords(cords: Cord[], rowOf: ReadonlyMap<number, number>, layerHeights: readonly number[], folderIds: ReadonlySet<number>): Set<Cord> {
	const shown = cords.filter(cord => !cord.typeOnly);
	const outletKey = (cord: Cord): string => `${cord.from}>${cord.name}`;
	const folderCord = (cord: Cord): boolean => folderIds.has(cord.from) || folderIds.has(cord.to);
	const users = new Map<string, Set<number>>();
	const feeds = new Map<number, Set<number>>();
	const fedBy = new Map<number, Set<number>>();
	const add = (map: Map<number, Set<number>>, box: number, other: number): void => {
		map.set(box, (map.get(box) ?? new Set<number>()).add(other));
	};
	for (const cord of shown) {
		users.set(outletKey(cord), (users.get(outletKey(cord)) ?? new Set<number>()).add(cord.to));
		if (folderCord(cord)) {
			add(feeds, cord.from, cord.to);
			add(fedBy, cord.to, cord.from);
		}
	}
	const isBusy = (box: number): boolean => ((feeds.get(box)?.size ?? 0) >= STUB_FAN_OUT || (fedBy.get(box)?.size ?? 0) >= STUB_FAN_OUT);
	// The distance from the top of layer 0 to the top of each layer: a lower bound, because a layer that wraps into more rows is taller.
	const tops = [0];
	for (const height of layerHeights) {
		tops.push(tops[tops.length - 1] + height + LAYER_GAP);
	}
	const topOf = (layer: number): number => tops[Math.min(layer, tops.length - 1)];
	const isLong = (cord: Cord): boolean => {
		const from = rowOf.get(cord.from) ?? 0;
		const to = rowOf.get(cord.to) ?? 0;
		return Math.abs(to - from) > STUB_ROW_GAP || Math.abs(topOf(to) - topOf(from)) > STUB_DISTANCE;
	};
	return new Set(shown.filter(cord => isLong(cord) || (users.get(outletKey(cord))?.size ?? 0) >= STUB_FAN_OUT || (folderCord(cord) && (isBusy(cord.from) || isBusy(cord.to)))));
}

/** Whether the cord passes the row: the row lies strictly between its two ends. */
function passesRow(cord: LongCord, row: number): boolean {
	return row > Math.min(cord.first, cord.last) && row < Math.max(cord.first, cord.last);
}

/** The width of a row of slots, with the gaps between them. */
function lineWidth(slots: Slot[], widthOf: (slot: Slot) => number): number {
	return slots.reduce((sum, slot) => sum + widthOf(slot), 0) + Math.max(0, slots.length - 1) * BOX_GAP;
}

/** The left edge of every slot of a row that starts at `start`. */
function slotLefts(slots: Slot[], widthOf: (slot: Slot) => number, start: number): number[] {
	let left = start;
	return slots.map(slot => {
		const slotLeft = left;
		left += widthOf(slot) + BOX_GAP;
		return slotLeft;
	});
}

/** Adds the lane of every long cord to each line of the layers it passes, next to where the straight line between its ends crosses the row. */
function addLanes(lines: Box[][], lineLayers: number[], longCords: LongCord[], widthOfBox: (box: Box) => number): Slot[][] {
	const boxSlots = lines.map(line => line.map((box): Slot => ({ box })));
	const widthOf = (slot: Slot): number => slot.box ? widthOfBox(slot.box) : LANE_WIDTH;
	if (longCords.length === 0) {
		return boxSlots;
	}

	// Where each box would sit without lanes: the straight line between a cord's ends is read from these.
	const widths = boxSlots.map(slots => lineWidth(slots, widthOf));
	const widest = Math.max(0, ...widths);
	const centres = new Map<number, number>();
	for (const [line, slots] of boxSlots.entries()) {
		const lefts = slotLefts(slots, widthOf, (widest - widths[line]) / 2);
		slots.forEach((slot, index) => centres.set(slot.box?.id ?? -1, lefts[index] + widthOf(slot) / 2));
	}

	return boxSlots.map((slots, line) => {
		const lanes = longCords
			.filter(cord => passesRow(cord, lineLayers[line]))
			.map(cord => {
				const startX = centres.get(cord.from) ?? 0;
				const endX = centres.get(cord.to) ?? 0;
				const target = startX + (endX - startX) * (lineLayers[line] - cord.first) / (cord.last - cord.first);
				return { key: cord.key, target, startX, endX };
			})
			.sort((a, b) => a.startX - b.startX || a.endX - b.endX || a.key.localeCompare(b.key));

		// Lanes keep their order; each goes before the first box whose centre lies right of its target.
		const merged: Slot[] = [];
		let next = 0;
		for (const slot of slots) {
			const centre = centres.get(slot.box?.id ?? -1) ?? 0;
			while (next < lanes.length && lanes[next].target < centre) {
				merged.push({ laneKey: lanes[next].key });
				next++;
			}
			merged.push(slot);
		}
		for (; next < lanes.length; next++) {
			merged.push({ laneKey: lanes[next].key });
		}
		return merged;
	});
}

/**
 * Places every box of the graph top to bottom by data flow, and inside a row in the order that crosses fewest cords.
 * `level` is how deep the graph sits: 1 for a function, 2 for a branch of its control boxes, and so on.
 * A row wider than `maxRowWidth` continues in a new row below it. File and folder boxes with no cord at all come last, by label.
 * `closed` holds the control boxes drawn without their branches; only the graph on level 1 decides them, for all levels below it.
 */
export function layoutGraph(graph: Graph, level = 1, maxRowWidth = MAX_ROW_WIDTH, closed: ReadonlySet<Box> = level === 1 ? closeControlBoxes(graph) : new Set()): Layout {
	const boxes = [...graph.boxes].sort((a, b) => a.id - b.id);

	const hasCords = (box: Box): boolean => graph.cords.some(cord => cord.from === box.id || cord.to === box.id);
	const isLoose = (box: Box): boolean => box.id !== 0 && (box.file !== undefined || box.kind === 'folder') && !hasCords(box);
	const loose = boxes.filter(isLoose).sort((a, b) => a.label.localeCompare(b.label) || a.id - b.id);
	const layers = assignLayers(boxes.filter(box => !isLoose(box)), graph.cords);

	// A branch has no parameters box, so its first layer is 1: start the rows at the first layer that is used.
	const firstLayer = Math.min(...layers.values());
	const rows: Box[][] = [];
	for (const box of boxes) {
		if (!layers.has(box.id)) {
			continue;
		}
		const layer = (layers.get(box.id) ?? 0) - firstLayer;
		const row = rows[layer] ?? [];
		row.push(box);
		rows[layer] = row;
	}
	untangleRows(rows, graph.cords);

	const sizes = new Map<number, BoxSize>(boxes.map(box => [box.id, sizeBox(box, level, closed)]));
	const sizeOf = (box: Box): BoxSize => sizes.get(box.id) ?? { width: boxWidth(box), height: BOX_HEIGHT };

	// A long layer continues in a new row; the boxes without cords follow in their own rows.
	// A row that long cords pass keeps room for their lanes.
	const widthOf = (box: Box): number => sizeOf(box).width;
	const layerOf = new Map<number, number>();
	for (const box of boxes) {
		if (layers.has(box.id)) {
			layerOf.set(box.id, (layers.get(box.id) ?? 0) - firstLayer);
		}
	}
	// The height of the tallest box in each layer, so a cord over a tall box is known to be long.
	const layerHeights: number[] = Array.from({ length: rows.length }, () => 0);
	for (const box of boxes) {
		const layer = layerOf.get(box.id);
		if (layer !== undefined) {
			layerHeights[layer] = Math.max(layerHeights[layer], sizeOf(box).height);
		}
	}
	// A type-only cord is hidden until lit and a stub cord shows only its ends, so neither takes a lane.
	const stubs = stubCords(graph.cords, layerOf, layerHeights, new Set(graph.boxes.filter(box => box.kind === 'folder').map(box => box.id)));
	const passingLayers = findLongCords(graph.cords.filter(cord => !cord.typeOnly && !stubs.has(cord)), layerOf);
	const roomForLanes = (layer: number): number => passingLayers.filter(cord => passesRow(cord, layer)).length * (LANE_WIDTH + BOX_GAP);
	const layerLines = rows.map((row, layer) => wrapRow(row, widthOf, maxRowWidth - roomForLanes(layer)));
	const looseLines = wrapRow(loose, widthOf, maxRowWidth);
	const lines = [...layerLines.flat(), ...looseLines];
	const lineLayers = [...layerLines.flatMap((rowLines, layer) => rowLines.map(() => layer)), ...looseLines.map(() => -1)];

	// A cord that skips a layer gets a lane in every line of each layer it passes, so it runs beside the boxes.
	const longCords = passingLayers;
	const slotLines = addLanes(lines, lineLayers, longCords, widthOf);
	const slotWidth = (slot: Slot): number => slot.box ? widthOf(slot.box) : LANE_WIDTH;

	// Centre every row on the widest one, so the drawing hangs from a middle axis.
	const widths = slotLines.map(slots => lineWidth(slots, slotWidth));
	const widest = Math.max(0, ...widths);

	const places = new Map<number, Place>();
	const lanePoints = new Map<string, { x: number; y: number }>();
	let top = MARGIN;
	for (const [line, slots] of slotLines.entries()) {
		const lefts = slotLefts(slots, slotWidth, MARGIN + (widest - widths[line]) / 2);
		const rowHeight = Math.max(0, ...slots.map(slot => slot.box ? sizeOf(slot.box).height : 0));
		for (const [index, slot] of slots.entries()) {
			if (!slot.box) {
				lanePoints.set(`${line}:${slot.laneKey}`, { x: lefts[index] + LANE_WIDTH / 2, y: top + rowHeight / 2 });
				continue;
			}
			const { width, height, branches } = sizeOf(slot.box);
			places.set(slot.box.id, branches ? { x: lefts[index], y: top, width, height, branches } : { x: lefts[index], y: top, width, height });
		}
		top += rowHeight + LAYER_GAP;
	}

	// The waypoints of a cord are the lanes it passes, in the order the cord travels.
	const routes = new Map<string, { x: number; y: number }[]>();
	for (const cord of longCords) {
		const waypoints = lines.flatMap((_, line) => lanePoints.get(`${line}:${cord.key}`) ?? []);
		routes.set(cord.key, cord.last > cord.first ? waypoints : waypoints.reverse());
	}

	// `top` is the bottom of the last row plus a layer gap, which the drawing does not keep.
	const bottom = lines.length > 0 ? top - LAYER_GAP : MARGIN;
	return { places, routes, stubs, width: widest + 2 * MARGIN, height: bottom + MARGIN };
}
