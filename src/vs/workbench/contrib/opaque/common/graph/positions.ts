/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type { Box, Graph } from './graph.js';
import type { Layout, Place } from './layout.js';

/** A kept position for one box, keyed by box key. */
export type Positions = Record<string, { x: number; y: number }>;

/**
 * Key for a box: its label plus its occurrence among boxes with the same label, in id order.
 * Box 0 is always `#params`.
 */
export function boxKey(box: Box, boxes: readonly Box[]): string {
	if (box.id === 0) {
		return '#params';
	}
	const sameLabel = boxes.filter(candidate => candidate.label === box.label).sort((a, b) => a.id - b.id);
	const index = sameLabel.findIndex(candidate => candidate.id === box.id);
	return `${box.label}#${index < 0 ? 0 : index}`;
}

/** Returns a copy of `layout` with kept positions applied and the drawing grown to hold every box. */
export function placeBoxes(layout: Layout, graph: Graph, positions: Positions): Layout {
	const places = new Map<number, Place>();
	for (const [id, place] of layout.places) {
		places.set(id, { x: place.x, y: place.y, width: place.width, height: place.height });
	}

	for (const box of graph.boxes) {
		const key = boxKey(box, graph.boxes);
		const kept = positions[key];
		const place = places.get(box.id);
		if (!kept || !place) {
			continue;
		}
		places.set(box.id, { x: kept.x, y: kept.y, width: place.width, height: place.height });
	}

	let width = layout.width;
	let height = layout.height;
	for (const place of places.values()) {
		width = Math.max(width, place.x + place.width + 20);
		height = Math.max(height, place.y + place.height + 20);
	}

	return { places, width, height };
}
