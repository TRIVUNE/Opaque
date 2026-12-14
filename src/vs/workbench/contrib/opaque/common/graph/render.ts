/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { truncate } from '../../../../../base/common/strings.js';
import type { Cord, Graph } from './graph.js';
import { inletPoint, MAX_LABELLED_PORTS, outletPoint, PORT_BAND, type Layout } from './layout.js';
import { curveEntersBox, routeCords, type Curve, type Point } from './route.js';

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
/** Room left of a box for its number: cords keep out of it too. */
const NUMBER_ROOM = 16;

/** Distance from the top edge of a branch's drawing up to the baseline of its name. */
const BRANCH_NAME_BASELINE = 4;

/** Distance from a cord to the left edge of its count. */
const COUNT_OFFSET = 8;
/** Where a call cord's order number sits, right of and below its outlet. */
const ORDER_NUMBER = { x: 4, y: 16 };
/** Radius of the rounded bends of a cord routed around boxes. */
const CORNER_RADIUS = 5;

/** Distance from a port to the far end of its stub. */
const STUB_END = 10;
/** Distance from an outlet down to the baseline of its stub's name. */
const STUB_NAME_BELOW = 19;
/** Distance from an inlet up to the baseline of its stub's name. */
const STUB_NAME_ABOVE = 13;
/** Width of one character of a stub's name. */
const STUB_CHAR_WIDTH = 6;
/** Where a stub cord's order number sits below its outlet: under the stub's name. */
const STUB_ORDER_BELOW = 30;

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

/** How a cord is drawn: as a curve, or as one straight line from outlet to inlet, as in Max. */
export type CordStyle = 'curved' | 'straight';

/** Turns the graph and its layout into the tree of one standalone SVG element. With `route` false every cord keeps its curve, which is quick enough to redraw while a box is dragged. */
export function renderTree(graph: Graph, layout: Layout, route = true, style: CordStyle = 'curved'): SvgNode {
	return { tag: 'svg', attributes: { xmlns: 'http://www.w3.org/2000/svg', width: String(layout.width), height: String(layout.height) }, children: renderContents(graph, layout, false, route, style) };
}

/** The curve of a cord with no lane: from the outlet down to the inlet. */
function directCurve(start: Point, end: Point): Curve {
	const bend = Math.max(CURVE_MIN, (end.y - start.y) / 2);
	return [start, { x: start.x, y: start.y + bend }, { x: end.x, y: end.y - bend }, end];
}

/**
 * The curves of a cord that passes lanes: one from each point to the next. The cord leaves its outlet and enters its inlet
 * heading down, and passes every lane heading the way the cord travels (down, or up for a cord that runs up).
 */
function laneCurves(start: Point, waypoints: Point[], end: Point): Curve[] {
	const direction = waypoints[waypoints.length - 1].y >= waypoints[0].y ? 1 : -1;
	const points = [start, ...waypoints, end];
	return points.slice(1).map((to, index): Curve => {
		const from = points[index];
		const bend = Math.max(CURVE_MIN, Math.abs(to.y - from.y) / 2);
		const leave = index === 0 ? 1 : direction;
		const arrive = index === points.length - 2 ? -1 : -direction;
		return [from, { x: from.x, y: from.y + leave * bend }, { x: to.x, y: to.y + arrive * bend }, to];
	});
}

/** The path of curves that follow one another. */
function curvedPath(curves: Curve[]): string {
	const pieces = curves.map(([, a, b, to]) => ` C ${a.x} ${a.y} ${b.x} ${b.y} ${to.x} ${to.y}`);
	return `M ${curves[0][0].x} ${curves[0][0].y}${pieces.join('')}`;
}

/** The path of a routed cord: straight pieces with rounded bends. */
function roundedPath(points: Point[]): string {
	let d = `M ${points[0].x} ${points[0].y}`;
	for (let index = 1; index < points.length - 1; index++) {
		const corner = points[index];
		// The point on the way to a neighbour where the rounding begins or ends: at most half that piece.
		const toward = (other: Point): Point => {
			const length = Math.abs(other.x - corner.x) + Math.abs(other.y - corner.y);
			const part = length === 0 ? 0 : Math.min(CORNER_RADIUS, length / 2) / length;
			return { x: corner.x + (other.x - corner.x) * part, y: corner.y + (other.y - corner.y) * part };
		};
		const before = toward(points[index - 1]);
		const after = toward(points[index + 1]);
		d += ` L ${before.x} ${before.y} Q ${corner.x} ${corner.y} ${after.x} ${after.y}`;
	}
	const last = points[points.length - 1];
	return `${d} L ${last.x} ${last.y}`;
}

/** The middle of the longest piece of a routed cord. */
function longestMiddle(points: Point[]): Point {
	const length = (index: number): number => Math.abs(points[index].x - points[index - 1].x) + Math.abs(points[index].y - points[index - 1].y);
	let longest = 1;
	for (let index = 2; index < points.length; index++) {
		if (length(index) > length(longest)) {
			longest = index;
		}
	}
	return { x: (points[longest - 1].x + points[longest].x) / 2, y: (points[longest - 1].y + points[longest].y) / 2 };
}

/** A cord with its ends and how it is drawn. */
interface DrawnCord {
	cord: Cord;
	start: Point;
	end: Point;
	d: string;
	countAnchor: Point; // where the cord's count sits beside it
	stubbed: boolean;
}

/** Draws every cord between two placed boxes; a cord whose curve would pass behind a box goes around the boxes instead. */
function drawCords(graph: Graph, layout: Layout, route: boolean, style: CordStyle): DrawnCord[] {
	const boxes = [...layout.places.values()].map(place => ({ ...place, x: place.x - NUMBER_ROOM, width: place.width + NUMBER_ROOM }));
	const crossing: DrawnCord[] = [];
	const drawn = graph.cords.flatMap(cord => {
		const from = layout.places.get(cord.from);
		const to = layout.places.get(cord.to);
		const sender = graph.boxes.find(box => box.id === cord.from);
		const receiver = graph.boxes.find(box => box.id === cord.to);
		if (!from || !to || !sender || !receiver) {
			return [];
		}
		const start = outletPoint(from, Math.max(0, sender.outlets.indexOf(cord.name)), sender.outlets.length);
		// A cord with no inlet of its own (a call into parameters, an import into a class) lands at the top centre.
		const inlet = receiver.inlets.indexOf(cord.toPort ?? cord.name);
		const end = inlet < 0 ? inletPoint(to, 0, 1) : inletPoint(to, inlet, receiver.inlets.length);
		const stubbed = layout.stubs.has(cord);
		// Another cord between the same two boxes may have lanes; a stub cord never takes them.
		const waypoints = (stubbed ? undefined : layout.routes.get(`${cord.from}>${cord.to}`)) ?? [];
		// A straight cord is one line, like a Max patch cord: it takes no lanes and does not go around boxes.
		const straight = style === 'straight';
		const curves = waypoints.length > 0 ? laneCurves(start, waypoints, end) : [directCurve(start, end)];
		// The count sits at the cord's first lane, or at the middle between its two ends.
		const entry: DrawnCord = { cord, start, end, d: straight ? `M ${start.x} ${start.y} L ${end.x} ${end.y}` : curvedPath(curves), countAnchor: (straight ? undefined : waypoints[0]) ?? { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }, stubbed };
		if (route && !straight && curves.some(curve => boxes.some(box => curveEntersBox(curve, box)))) {
			crossing.push(entry);
		}
		return [entry];
	});
	const routes = routeCords(crossing, boxes, layout.width, layout.height);
	routes.forEach((route, index) => {
		// No route: the cord keeps its curve.
		if (route) {
			crossing[index].d = roundedPath(route);
			crossing[index].countAnchor = longestMiddle(route);
		}
	});
	return drawn;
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

/** A port where stub cords end, drawn once for all of them. */
interface Stub {
	id: string;
	box: number;
	side: 'in' | 'out';
	point: Point;
	names: Set<string>; // of its cords; a cord with no name gives the label of the box at its other end
	repeatsPort: boolean; // its one name is the label already drawn at the port, so the stub does not write it again
}

/** A short line at each stub's port, with the names of its cords cut to the room up to the box's edges and the neighbouring stubs. */
function stubNodes(stubs: Stub[], layout: Layout, data: (attributes: Record<string, string>) => Record<string, string>): SvgNode[] {
	// The gap from each stub to the nearest stub on its side of its box: sorted by x, that is a neighbour in the order.
	const gaps = new Map<Stub, number>();
	const sides = new Map<string, Stub[]>();
	for (const stub of stubs) {
		const key = `${stub.box} ${stub.side}`;
		const side = sides.get(key) ?? [];
		side.push(stub);
		sides.set(key, side);
	}
	for (const side of sides.values()) {
		side.sort((a, b) => a.point.x - b.point.x);
		side.forEach((stub, index) => gaps.set(stub, Math.min(
			index > 0 ? stub.point.x - side[index - 1].point.x : Infinity,
			index < side.length - 1 ? side[index + 1].point.x - stub.point.x : Infinity,
		)));
	}
	return stubs.map(stub => {
		const place = layout.places.get(stub.box)!;
		const { x, y } = stub.point;
		const fits = Math.floor(Math.min(2 * (x - place.x), 2 * (place.x + place.width - x), gaps.get(stub)!) / STUB_CHAR_WIDTH);
		const name = [...stub.names].join(', ');
		const [direction, baseline] = stub.side === 'out' ? [1, y + STUB_NAME_BELOW] : [-1, y - STUB_NAME_ABOVE];
		const d = `M ${x} ${y + direction * PORT_RADIUS} L ${x} ${y + direction * STUB_END}`;
		const children: SvgNode[] = [
			{ tag: 'title', attributes: {}, text: name },
			{ tag: 'path', attributes: { class: 'stub-hit', d } },
			{ tag: 'path', attributes: { class: 'stub-line', d } },
		];
		// With room for less than one letter and the dots, the name is left to the tooltip.
		if (fits >= 2 && !stub.repeatsPort) {
			children.push({ tag: 'text', attributes: { class: 'stub-name', x: String(x), y: String(baseline), 'text-anchor': 'middle' }, text: name.length > fits ? truncate(name, fits - 1) : name });
		}
		return { tag: 'g', attributes: { class: 'stub', ...data({ 'data-stub': stub.id }) }, children };
	});
}

/**
 * The cords and boxes of one graph. `inner` is true for a graph drawn inside a group box: its boxes get the class `inner`
 * and nothing carries a `data-*` attribute, so the pane cannot find or select them.
 */
function renderContents(graph: Graph, layout: Layout, inner: boolean, route: boolean, style: CordStyle): SvgNode[] {
	const children: SvgNode[] = [];
	const data = (attributes: Record<string, string>): Record<string, string> => inner ? {} : attributes;

	const stubs = new Map<string, Stub>();
	/** Adds a cord's end to the stub at its port, and returns the stub's id. */
	const addStub = (side: Stub['side'], box: number, point: Point, name: string, otherBox: number, portName: string): string => {
		const id = `${side}:${point.x},${point.y}`;
		const stub = stubs.get(id) ?? { id, box, side, point, names: new Set<string>(), repeatsPort: true };
		const shown = name || (graph.boxes.find(entry => entry.id === otherBox)?.label ?? '');
		const ports = graph.boxes.find(entry => entry.id === box)?.[side === 'out' ? 'outlets' : 'inlets'] ?? [];
		stub.repeatsPort &&= shown === portName && ports.includes(portName) && ports.length <= MAX_LABELLED_PORTS;
		stub.names.add(shown);
		stubs.set(id, stub);
		return id;
	};

	for (const { cord, start, end, d, countAnchor, stubbed } of drawCords(graph, layout, route, style)) {
		// A stub cord lists its two stubs, so the pane can tell which cords end at a port.
		const stubData: Record<string, string> = stubbed ? { 'data-stubs': `${addStub('out', cord.from, start, cord.name, cord.to, cord.name)} ${addStub('in', cord.to, end, cord.name, cord.from, cord.toPort ?? cord.name)}` } : {};
		const cordData = data({ 'data-from': String(cord.from), 'data-to': String(cord.to), 'data-name': cord.name, 'data-to-port': cord.toPort ?? cord.name, ...stubData });
		// The stylesheet hides a type-only or stub cord, its hit area and its count until the pane lights them.
		const hidden = cord.typeOnly ? ' type-only' : stubbed ? ' stubbed' : '';
		// A wide transparent copy under the cord makes it easy to click.
		children.push({ tag: 'path', attributes: { class: `cord-hit${hidden}`, ...cordData, d } });
		// A cord that does not end below its start runs up: it is a cycle's returning cord.
		children.push({ tag: 'path', attributes: { class: `${end.y <= start.y ? 'cord up' : 'cord'}${hidden}`, ...cordData, d } });
		// The order of a call, shown while its cord is lit; it follows the cord so the stylesheet can show it for a selected one.
		if (cord.order !== undefined) {
			children.push({ tag: 'text', attributes: { class: 'cord-order', ...cordData, x: String(start.x + ORDER_NUMBER.x), y: String(start.y + (stubbed ? STUB_ORDER_BELOW : ORDER_NUMBER.y)) }, text: String(cord.order) });
		}
		if (cord.count !== undefined && cord.count > 1) {
			children.push({ tag: 'text', attributes: { class: `cord-count${hidden}`, ...(hidden ? cordData : {}), x: String(countAnchor.x + COUNT_OFFSET), y: String(countAnchor.y), 'text-anchor': 'start' }, text: String(cord.count) });
		}
	}
	children.push(...stubNodes([...stubs.values()], layout, data));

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
					...renderContents(branchGraph, branch.layout, true, route, style),
				],
			});
		}
		const boxClasses = [inner ? 'box inner' : 'box', ...(box.done ? ['done'] : [])];
		children.push({ tag: 'g', attributes: { class: boxClasses.join(' '), ...data({ 'data-id': String(box.id) }) }, children: parts });
	}

	return children;
}
