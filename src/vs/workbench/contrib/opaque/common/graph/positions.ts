/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type { Box, Graph } from './graph.js';
import { LANE_WIDTH, type Layout, type Place } from './layout.js';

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
	// Without the '…' of a cut label, so places kept before labels had it are still found; and a cut label counts with the label it cuts to.
	const label = box.label.replace(/\u2026$/, '');
	const sameLabel = boxes.filter(candidate => candidate.label.replace(/\u2026$/, '') === label).sort((a, b) => a.id - b.id);
	const index = sameLabel.findIndex(candidate => candidate.id === box.id);
	return `${label}#${index < 0 ? 0 : index}`;
}

/** Returns a copy of `layout` with kept positions applied and the drawing grown to hold every box. */
export function placeBoxes(layout: Layout, graph: Graph, positions: Positions): Layout {
	const places = new Map<number, Place>();
	for (const [id, place] of layout.places) {
		places.set(id, { ...place });
	}

	const moved = new Set<number>();
	for (const box of graph.boxes) {
		const key = boxKey(box, graph.boxes);
		const kept = positions[key];
		const place = places.get(box.id);
		if (!kept || !place) {
			continue;
		}
		moved.add(box.id);
		places.set(box.id, { ...place, x: kept.x, y: kept.y });
	}

	let width = layout.width;
	let height = layout.height;
	for (const place of places.values()) {
		width = Math.max(width, place.x + place.width + 20);
		height = Math.max(height, place.y + place.height + 20);
	}

	// A lane no longer fits once one of its cord's boxes moved or a moved box covers it: that cord is drawn direct.
	const routes = new Map<string, { x: number; y: number }[]>();
	for (const [key, waypoints] of layout.routes) {
		const ends = key.split('>').map(Number);
		const coversLane = (id: number): boolean => waypoints.some(point => {
			const place = places.get(id);
			return place !== undefined && point.x + LANE_WIDTH / 2 > place.x && point.x - LANE_WIDTH / 2 < place.x + place.width && point.y >= place.y && point.y <= place.y + place.height;
		});
		if (!ends.some(id => moved.has(id)) && ![...moved].some(coversLane)) {
			routes.set(key, waypoints);
		}
	}

	return { places, routes, stubs: layout.stubs, width, height };
}
