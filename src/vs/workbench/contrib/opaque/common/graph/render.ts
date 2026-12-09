/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type { Graph } from './graph.ts';
import { inletPoint, outletPoint } from './layout.ts';
import type { Layout } from './layout.ts';

/** Smallest horizontal distance between a cord's end and its control point. */
const CURVE_MIN = 40;
/** Radius of an inlet or outlet circle. */
const PORT_RADIUS = 5;
/** Distance from a box edge to the text inside it. */
const TEXT_INSET = 6;
/** Text baseline of the label inside the header. */
const HEADER_BASELINE = 15;
/** Text baseline of the order number, just above the box's top-left corner. */
const ORDER_BASELINE = -4;
/** Text baseline offset below the centre of a port. */
const PORT_BASELINE = 4;

/** XML entities for the five characters that must not appear raw in text. */
const XML_ENTITIES: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&apos;',
};

/** Escapes text taken from the source before it goes into the SVG. */
export function escapeXml(text: string): string {
	return text.replace(/[&<>"']/g, character => XML_ENTITIES[character] ?? character);
}

/** Turns the graph and its layout into one standalone SVG string; colours come from the webview styles. */
export function renderGraph(graph: Graph, layout: Layout): string {
	const parts: string[] = [
		`<svg xmlns="http://www.w3.org/2000/svg" width="${layout.width}" height="${layout.height}">`,
	];

	for (const cord of graph.cords) {
		const from = layout.places.get(cord.from);
		const to = layout.places.get(cord.to);
		const sender = graph.boxes.find(box => box.id === cord.from);
		const receiver = graph.boxes.find(box => box.id === cord.to);
		if (!from || !to || !sender || !receiver) {
			continue;
		}
		const start = outletPoint(from, Math.max(0, sender.outlets.indexOf(cord.name)));
		const end = inletPoint(to, Math.max(0, receiver.inlets.indexOf(cord.name)));
		const bend = Math.max(CURVE_MIN, (end.x - start.x) / 2);
		const data = `data-from="${escapeXml(String(cord.from))}" data-to="${escapeXml(String(cord.to))}" data-name="${escapeXml(cord.name)}"`;
		const d = `M ${start.x} ${start.y} C ${start.x + bend} ${start.y} ${end.x - bend} ${end.y} ${end.x} ${end.y}`;
		// A wide transparent copy under the cord makes it easy to click.
		parts.push(`<path class="cord-hit" ${data} d="${d}"/>`);
		parts.push(`<path class="cord" ${data} d="${d}"/>`);
	}

	for (const box of graph.boxes) {
		const place = layout.places.get(box.id);
		if (!place) {
			continue;
		}
		const classes = ['box-rect'];
		if (box.kind) {
			classes.push(box.kind);
		}
		const right = place.x + place.width;
		const exits = box.exits ?? (box.exit ? [box.exit] : []);
		parts.push(`<g class="box" data-id="${escapeXml(String(box.id))}">`);
		parts.push(`<rect class="${classes.join(' ')}" x="${place.x}" y="${place.y}" width="${place.width}" height="${place.height}"/>`);
		parts.push(`<text class="label" x="${place.x + TEXT_INSET}" y="${place.y + HEADER_BASELINE}">${escapeXml(box.label)}</text>`);
		parts.push(`<text class="order" x="${place.x + TEXT_INSET}" y="${place.y + ORDER_BASELINE}">${escapeXml(String(box.id))}</text>`);
		for (const [index, name] of box.inlets.entries()) {
			const point = inletPoint(place, index);
			parts.push(`<circle class="inlet" cx="${point.x}" cy="${point.y}" r="${PORT_RADIUS}" data-box="${escapeXml(String(box.id))}" data-name="${escapeXml(name)}" data-side="in"/>`);
			parts.push(`<text class="port" x="${place.x + TEXT_INSET}" y="${point.y + PORT_BASELINE}">${escapeXml(name)}</text>`);
		}
		for (const [index, name] of box.outlets.entries()) {
			const point = outletPoint(place, index);
			parts.push(`<circle class="outlet" cx="${point.x}" cy="${point.y}" r="${PORT_RADIUS}" data-box="${escapeXml(String(box.id))}" data-name="${escapeXml(name)}" data-side="out"/>`);
			parts.push(`<text class="port" x="${right - TEXT_INSET}" y="${point.y + PORT_BASELINE}" text-anchor="end">${escapeXml(name)}</text>`);
		}
		if (exits.length > 0) {
			parts.push(`<text class="exit" x="${right - TEXT_INSET}" y="${place.y + HEADER_BASELINE}" text-anchor="end">${escapeXml(exits.join(', '))}</text>`);
		}
		parts.push('</g>');
	}

	parts.push('</svg>');
	return parts.join('\n');
}
