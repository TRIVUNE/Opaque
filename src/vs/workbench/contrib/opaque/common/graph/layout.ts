/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type { Box, Graph } from './graph.js';

/** Smallest box width in pixels, so short labels still get a usable box. */
const MIN_WIDTH = 80;
/** Width of one label character in pixels. */
const CHAR_WIDTH = 7;
/** Padding inside a box on each side of the label. */
const PADDING = 12;
/** Height of the box header in pixels. */
const HEADER = 22;
/** Vertical space given to each port in pixels. */
const PORT_GAP = 16;
/** Space between the drawing edge and the boxes. */
const MARGIN = 20;
/** Space between two columns in pixels. */
const COLUMN_GAP = 60;
/** Space between two boxes stacked in the same column. */
const ROW_GAP = 20;

/** Where a box sits, in pixels; x, y is the top-left corner. */
export interface Place {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** One place per box id, plus the size of the whole drawing. */
export interface Layout {
	places: Map<number, Place>;
	width: number;
	height: number;
}

/** The width and height a box needs for its label and ports. */
function boxSize(box: Box): { width: number; height: number } {
	const longest = (names: string[]) => Math.max(0, ...names.map(name => name.length));
	const portsWidth = (longest(box.inlets) + longest(box.outlets)) * CHAR_WIDTH + 3 * PADDING;
	const width = Math.max(MIN_WIDTH, box.label.length * CHAR_WIDTH + 2 * PADDING, portsWidth);
	const rows = Math.max(box.inlets.length, box.outlets.length, 1);
	return { width, height: HEADER + rows * PORT_GAP };
}

/** Vertical centre of the port with the given index. */
function portY(place: Place, index: number): number {
	return place.y + HEADER + PORT_GAP * index + PORT_GAP / 2;
}

/** Position of the inlet with the given index, on the left edge of the box. */
export function inletPoint(place: Place, index: number): { x: number; y: number } {
	return { x: place.x, y: portY(place, index) };
}

/** Position of the outlet with the given index, on the right edge of the box. */
export function outletPoint(place: Place, index: number): { x: number; y: number } {
	return { x: place.x + place.width, y: portY(place, index) };
}

/** Places every box of the graph left to right by data flow, stacked in id order inside a column. */
export function layoutGraph(graph: Graph): Layout {
	const boxes = [...graph.boxes].sort((a, b) => a.id - b.id);

	// Cords go from a lower id to a higher id, so senders always have a column by now.
	const columns = new Map<number, number>();
	for (const box of boxes) {
		let column = box.id === 0 ? 0 : 1;
		for (const cord of graph.cords) {
			if (cord.to === box.id) {
				column = Math.max(column, (columns.get(cord.from) ?? 0) + 1);
			}
		}
		columns.set(box.id, column);
	}

	const groups: Box[][] = [];
	const places = new Map<number, Place>();
	let left = MARGIN;
	let right = 0;
	let bottom = 0;

	for (const box of boxes) {
		const column = columns.get(box.id) ?? 0;
		const group = groups[column] ?? [];
		group.push(box);
		groups[column] = group;
	}

	for (let column = 0; column < groups.length; column++) {
		const group = groups[column] ?? [];
		let top = MARGIN;
		let widest = 0;
		for (const box of group) {
			const size = boxSize(box);
			places.set(box.id, { x: left, y: top, width: size.width, height: size.height });
			top += size.height + ROW_GAP;
			widest = Math.max(widest, size.width);
			right = Math.max(right, left + size.width);
			bottom = Math.max(bottom, top - ROW_GAP);
		}
		left += widest + COLUMN_GAP;
	}

	return { places, width: right + MARGIN, height: bottom + MARGIN };
}
