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
/** Height of the top and bottom bands that hold the port names, in pixels. */
export const PORT_BAND = 14;
/** Height of every box in pixels. */
const BOX_HEIGHT = 2 * PORT_BAND + HEADER;
/** Space between the drawing edge and the boxes. */
const MARGIN = 20;
/** Space between two layers in pixels. */
const LAYER_GAP = 60;
/** Space between two boxes side by side in the same layer. */
const BOX_GAP = 20;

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

/** The width a box needs for its label and ports. */
function boxWidth(box: Box): number {
	const longest = (names: string[]) => Math.max(0, ...names.map(name => name.length));
	const side = (names: string[]) => names.length * (longest(names) * CHAR_WIDTH + PADDING);
	return Math.max(MIN_WIDTH, box.label.length * CHAR_WIDTH + 2 * PADDING, side(box.inlets), side(box.outlets));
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

/** Places every box of the graph top to bottom by data flow, and inside a row in the order that crosses fewest cords. */
export function layoutGraph(graph: Graph): Layout {
	const boxes = [...graph.boxes].sort((a, b) => a.id - b.id);

	// Cords go from a lower id to a higher id, so senders always have a layer by now.
	const layers = new Map<number, number>();
	for (const box of boxes) {
		let layer = box.id === 0 ? 0 : 1;
		for (const cord of graph.cords) {
			if (cord.to === box.id) {
				layer = Math.max(layer, (layers.get(cord.from) ?? 0) + 1);
			}
		}
		layers.set(box.id, layer);
	}

	const rows: Box[][] = [];
	for (const box of boxes) {
		const layer = layers.get(box.id) ?? 0;
		const row = rows[layer] ?? [];
		row.push(box);
		rows[layer] = row;
	}
	untangleRows(rows, graph.cords);

	// Centre every row on the widest one, so the drawing hangs from a middle axis.
	const widths = rows.map(row => row.reduce((sum, box) => sum + boxWidth(box), 0) + Math.max(0, row.length - 1) * BOX_GAP);
	const widest = Math.max(0, ...widths);

	const places = new Map<number, Place>();
	let top = MARGIN;
	for (const [layer, row] of rows.entries()) {
		let left = MARGIN + (widest - widths[layer]) / 2;
		for (const box of row) {
			const width = boxWidth(box);
			places.set(box.id, { x: left, y: top, width, height: BOX_HEIGHT });
			left += width + BOX_GAP;
		}
		top += BOX_HEIGHT + LAYER_GAP;
	}

	return { places, width: widest + 2 * MARGIN, height: rows.length * BOX_HEIGHT + Math.max(0, rows.length - 1) * LAYER_GAP + 2 * MARGIN };
}
