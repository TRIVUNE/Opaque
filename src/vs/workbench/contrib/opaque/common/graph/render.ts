/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type { Graph } from './graph.js';
import { inletPoint, MAX_LABELLED_PORTS, outletPoint, PORT_BAND, type Layout } from './layout.js';

/** Smallest vertical distance between a cord's end and its control point. */
const CURVE_MIN = 40;
/** Radius of an inlet or outlet circle. */
const PORT_RADIUS = 5;
/** Radius of an unlabelled port, small enough to stay apart from its neighbours. */
const TAB_RADIUS = 4;
/** Distance from a box edge to the text inside it. */
const TEXT_INSET = 6;
/** Distance from the box's top edge to the label's baseline. */
const LABEL_BASELINE = PORT_BAND + 15;
/** Distance from the box's top edge to the baseline of an inlet name. */
const INLET_BASELINE = PORT_BAND;
/** Distance from the box's bottom edge to the baseline of an outlet name. */
const OUTLET_BASELINE = 8;
/** Distance from the box's left edge to the right edge of the order number. */
const ORDER_INSET = 4;

/** Distance from the top edge of a branch's drawing up to the baseline of its name. */
const BRANCH_NAME_BASELINE = 4;

/** Distance from a cord to the left edge of its count. */
const COUNT_OFFSET = 8;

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

/** One SVG element as plain data: the pane turns it into DOM, `renderGraph` into a string. */
export interface SvgNode {
	tag: string;
	attributes: Record<string, string>;
	text?: string;
	children?: SvgNode[];
}

/** Turns the graph and its layout into one standalone SVG string; colours come from the pane's styles. */
export function renderGraph(graph: Graph, layout: Layout): string {
	return serialize(renderTree(graph, layout));
}

/** Writes the element as SVG text: one line per element, children between their parent's tags. */
function serialize(node: SvgNode): string {
	const attributes = Object.entries(node.attributes).map(([name, value]) => ` ${name}="${escapeXml(value)}"`).join('');
	if (node.children) {
		return [`<${node.tag}${attributes}>`, ...node.children.map(serialize), `</${node.tag}>`].join('\n');
	}
	if (node.text !== undefined) {
		return `<${node.tag}${attributes}>${escapeXml(node.text)}</${node.tag}>`;
	}
	return `<${node.tag}${attributes}/>`;
}

/** Turns the graph and its layout into the tree of one standalone SVG element. */
export function renderTree(graph: Graph, layout: Layout): SvgNode {
	return { tag: 'svg', attributes: { xmlns: 'http://www.w3.org/2000/svg', width: String(layout.width), height: String(layout.height) }, children: renderContents(graph, layout, false) };
}

type Point = { x: number; y: number };

/** The path of a cord with no lane: one curve from the outlet down to the inlet. */
function directPath(start: Point, end: Point): string {
	const bend = Math.max(CURVE_MIN, (end.y - start.y) / 2);
	return `M ${start.x} ${start.y} C ${start.x} ${start.y + bend} ${end.x} ${end.y - bend} ${end.x} ${end.y}`;
}

/**
 * The path of a cord that passes lanes: one curve from each point to the next. The cord leaves its outlet and enters its inlet
 * heading down, and passes every lane heading the way the cord travels (down, or up for a cord that runs up).
 */
function routedPath(start: Point, waypoints: Point[], end: Point): string {
	const direction = waypoints[waypoints.length - 1].y >= waypoints[0].y ? 1 : -1;
	const points = [start, ...waypoints, end];
	let d = `M ${start.x} ${start.y}`;
	for (let index = 1; index < points.length; index++) {
		const from = points[index - 1];
		const to = points[index];
		const bend = Math.max(CURVE_MIN, Math.abs(to.y - from.y) / 2);
		const leave = index === 1 ? 1 : direction;
		const arrive = index === points.length - 1 ? -1 : -direction;
		d += ` C ${from.x} ${from.y + leave * bend} ${to.x} ${to.y + arrive * bend} ${to.x} ${to.y}`;
	}
	return d;
}

/** One port: its circle and label, or, on a side with too many ports for labels, a smaller circle named on hover. */
function portNodes(attributes: Record<string, string>, name: string, count: number, baseline: number): SvgNode[] {
	if (count > MAX_LABELLED_PORTS) {
		return [{ tag: 'circle', attributes: { ...attributes, r: String(TAB_RADIUS) }, children: [{ tag: 'title', attributes: {}, text: name }] }];
	}
	return [
		{ tag: 'circle', attributes },
		{ tag: 'text', attributes: { class: 'port', x: attributes.cx, y: String(baseline), 'text-anchor': 'middle' }, text: name },
	];
}

/**
 * The cords and boxes of one graph. `inner` is true for a graph drawn inside a group box: its boxes get the class `inner`
 * and nothing carries a `data-*` attribute, so the pane cannot find or select them.
 */
function renderContents(graph: Graph, layout: Layout, inner: boolean): SvgNode[] {
	const children: SvgNode[] = [];
	const data = (attributes: Record<string, string>): Record<string, string> => inner ? {} : attributes;

	for (const cord of graph.cords) {
		const from = layout.places.get(cord.from);
		const to = layout.places.get(cord.to);
		const sender = graph.boxes.find(box => box.id === cord.from);
		const receiver = graph.boxes.find(box => box.id === cord.to);
		if (!from || !to || !sender || !receiver) {
			continue;
		}
		const start = outletPoint(from, Math.max(0, sender.outlets.indexOf(cord.name)), sender.outlets.length);
		// A cord with no inlet of its own (a call into parameters, an import into a class) lands at the top centre.
		const inlet = receiver.inlets.indexOf(cord.toPort ?? cord.name);
		const end = inlet < 0 ? inletPoint(to, 0, 1) : inletPoint(to, inlet, receiver.inlets.length);
		const waypoints = layout.routes.get(`${cord.from}>${cord.to}`) ?? [];
		const cordData = data({ 'data-from': String(cord.from), 'data-to': String(cord.to), 'data-name': cord.name });
		const d = waypoints.length > 0 ? routedPath(start, waypoints, end) : directPath(start, end);
		// The stylesheet hides a type-only cord, its hit area and its count until the pane lights them.
		const hidden = cord.typeOnly ? ' type-only' : '';
		// A wide transparent copy under the cord makes it easy to click.
		children.push({ tag: 'path', attributes: { class: `cord-hit${hidden}`, ...cordData, d } });
		// A cord that does not end below its start runs up: it is a cycle's returning cord.
		children.push({ tag: 'path', attributes: { class: `${end.y <= start.y ? 'cord up' : 'cord'}${hidden}`, ...cordData, d } });
		if (cord.count !== undefined && cord.count > 1) {
			// The label sits beside the cord: at its first lane, or right of the middle between its two ends.
			const anchor = waypoints[0] ?? { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
			children.push({ tag: 'text', attributes: { class: `cord-count${hidden}`, ...(hidden ? cordData : {}), x: String(anchor.x + COUNT_OFFSET), y: String(anchor.y), 'text-anchor': 'start' }, text: String(cord.count) });
		}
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
		// An SVG title must be the first child of its group: it is the box's tooltip.
		const titles: SvgNode[] = box.purpose === undefined ? [] : [{ tag: 'title', attributes: {}, text: box.purpose }];
		const parts: SvgNode[] = [
			...titles,
			{ tag: 'rect', attributes: { class: classes.join(' '), x: String(place.x), y: String(place.y), width: String(place.width), height: String(place.height) } },
			{ tag: 'text', attributes: { class: 'label', x: String(place.x + TEXT_INSET), y: String(place.y + LABEL_BASELINE) }, text: box.label },
			{ tag: 'text', attributes: { class: 'order', x: String(place.x - ORDER_INSET), y: String(place.y + LABEL_BASELINE), 'text-anchor': 'end' }, text: String(box.id) },
		];
		for (const [index, name] of box.inlets.entries()) {
			const point = inletPoint(place, index, box.inlets.length);
			// The first inlet is the hot one: it starts the box's work when a value arrives (coloured apart, as in a patcher).
			const attributes = { class: index === 0 ? 'inlet hot' : 'inlet', cx: String(point.x), cy: String(point.y), r: String(PORT_RADIUS), ...data({ 'data-box': String(box.id), 'data-name': name, 'data-side': 'in' }) };
			parts.push(...portNodes(attributes, name, box.inlets.length, place.y + INLET_BASELINE));
		}
		for (const [index, name] of box.outlets.entries()) {
			const point = outletPoint(place, index, box.outlets.length);
			const attributes = { class: 'outlet', cx: String(point.x), cy: String(point.y), r: String(PORT_RADIUS), ...data({ 'data-box': String(box.id), 'data-name': name, 'data-side': 'out' }) };
			parts.push(...portNodes(attributes, name, box.outlets.length, place.y + place.height - OUTLET_BASELINE));
		}
		// A statement whose value has no name yet gets an empty outlet: dragging a cord from it names the value (D24).
		const hasUnnamedValue = box.id > 0 && !box.kind && !box.leaves && !box.noValue && box.outlets.length === 0;
		if (hasUnnamedValue) {
			const point = outletPoint(place, 0, 1);
			parts.push({ tag: 'circle', attributes: { class: 'outlet unnamed', cx: String(point.x), cy: String(point.y), r: String(PORT_RADIUS), ...data({ 'data-box': String(box.id), 'data-name': '', 'data-side': 'out' }) } });
		}
		if (exits.length > 0) {
			parts.push({ tag: 'text', attributes: { class: 'exit', x: String(right - TEXT_INSET), y: String(place.y + LABEL_BASELINE), 'text-anchor': 'end' }, text: exits.join(', ') });
		}
		// A group box draws each branch's graph inside itself; the branch's drawing starts at its dx, dy.
		for (const [index, branch] of (place.branches ?? []).entries()) {
			const branchGraph = box.branches?.[index]?.graph;
			if (!branchGraph) {
				continue;
			}
			parts.push({
				tag: 'g',
				attributes: { class: 'group', transform: `translate(${place.x + branch.dx} ${place.y + branch.dy})` },
				children: [
					{ tag: 'text', attributes: { class: 'branch-name', x: '0', y: String(-BRANCH_NAME_BASELINE) }, text: branch.name },
					...renderContents(branchGraph, branch.layout, true),
				],
			});
		}
		const boxClasses = [inner ? 'box inner' : 'box', ...(box.done ? ['done'] : [])];
		children.push({ tag: 'g', attributes: { class: boxClasses.join(' '), ...data({ 'data-id': String(box.id) }) }, children: parts });
	}

	return children;
}
