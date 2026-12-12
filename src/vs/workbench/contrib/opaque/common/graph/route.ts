/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type { Place } from './layout.js';

/** Orthogonal routes for cords that would otherwise pass behind a box: a cheapest-path search over a sparse grid. */

export type Point = { x: number; y: number };

/** One cubic curve: start, two control points, end. */
export type Curve = [Point, Point, Point, Point];

/** A cord to route: from its outlet to its inlet. */
export interface CordEnds {
	start: Point;
	end: Point;
}

/** Length of the straight piece below an outlet and above an inlet. */
const STUB = 10;
/** How far a route stays from a box. */
const CLEARANCE = 10;
/** A lane nearer than this to a box costs a little more. */
const NEAR = 2 * CLEARANCE;
/** A gap between two grid lines wider than this gets a line in its middle. */
const WIDE_GAP = 2 * CLEARANCE;
/** The price of one bend, in pixels of length. */
const BEND_COST = 30;
/** The extra price of a lane close to a box, per pixel of length. */
const NEAR_COST = 0.2;
/** A grid with more points than this is not searched. */
const MAX_GRID_POINTS = 40_000;
/** Shifts tried for a cord that would lie on another one; all smaller than CLEARANCE, so no box is reached. */
const OFFSETS = [0, 3, -3, 6, -6];
/** Below this size a piece of a curve is a point. */
const TINY = 0.5;

/** Whether the rectangle spanned by the points reaches into the inside of the box grown by `margin` on every side. */
function reachesInto(points: readonly Point[], box: Place, margin: number): boolean {
	const xs = points.map(point => point.x);
	const ys = points.map(point => point.y);
	return Math.max(...xs) > box.x - margin && Math.min(...xs) < box.x + box.width + margin
		&& Math.max(...ys) > box.y - margin && Math.min(...ys) < box.y + box.height + margin;
}

const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Whether the curve passes inside the box (running along an edge does not count): halved until its hull misses the box or is tiny. */
export function curveEntersBox(curve: Curve, box: Place): boolean {
	if (!reachesInto(curve, box, -TINY)) {
		return false;
	}
	const [p0, p1, p2, p3] = curve;
	if (curve.every(point => Math.abs(point.x - p0.x) < TINY && Math.abs(point.y - p0.y) < TINY)) {
		return true;
	}
	const a = middle(p0, p1);
	const b = middle(p1, p2);
	const c = middle(p2, p3);
	const ab = middle(a, b);
	const bc = middle(b, c);
	const half = middle(ab, bc);
	return curveEntersBox([p0, a, ab, half], box) || curveEntersBox([half, bc, c, p3], box);
}

/** The sorted, distinct grid lines through the given coordinates, with one more in the middle of each wide gap. */
function gridLines(coordinates: number[]): number[] {
	const sorted = [...new Set(coordinates)].sort((a, b) => a - b);
	return sorted.flatMap((value, index) => {
		const next = sorted[index + 1];
		return next !== undefined && next - value > WIDE_GAP ? [value, (value + next) / 2] : [value];
	});
}

/** The first and one past the last step of `lines` (from one line to the next) that overlaps the open range. */
function stepsWithin(lines: number[], low: number, high: number): [number, number] {
	let first = 0;
	while (first < lines.length - 1 && lines[first + 1] <= low) {
		first++;
	}
	let last = first;
	while (last < lines.length - 1 && lines[last] < high) {
		last++;
	}
	return [first, last];
}

const FREE = 0;
const NEAR_BOX = 1;
const BLOCKED = 2;

/** What each grid step runs into: `across[y * columns + x]` leads right from that point, `along[...]` leads down. */
function markSteps(xs: number[], ys: number[], boxes: readonly Place[]): { across: Uint8Array; along: Uint8Array } {
	const across = new Uint8Array(xs.length * ys.length);
	const along = new Uint8Array(xs.length * ys.length);
	const mark = (box: Place, margin: number, value: number): void => {
		const left = box.x - margin;
		const right = box.x + box.width + margin;
		const top = box.y - margin;
		const bottom = box.y + box.height + margin;
		const [firstX, lastX] = stepsWithin(xs, left, right);
		const [firstY, lastY] = stepsWithin(ys, top, bottom);
		for (const [y, line] of ys.entries()) {
			if (line > top && line < bottom) {
				for (let x = firstX; x < lastX; x++) {
					across[y * xs.length + x] = Math.max(across[y * xs.length + x], value);
				}
			}
		}
		for (const [x, line] of xs.entries()) {
			if (line > left && line < right) {
				for (let y = firstY; y < lastY; y++) {
					along[y * xs.length + x] = Math.max(along[y * xs.length + x], value);
				}
			}
		}
	};
	for (const box of boxes) {
		mark(box, NEAR, NEAR_BOX);
		mark(box, CLEARANCE, BLOCKED);
	}
	return { across, along };
}

/** A binary heap of search states, cheapest first. */
class CheapestFirst {
	private readonly _entries: { cost: number; state: number }[] = [];

	push(cost: number, state: number): void {
		const entries = this._entries;
		let index = entries.length;
		while (index > 0) {
			const parent = (index - 1) >> 1;
			if (entries[parent].cost <= cost) {
				break;
			}
			entries[index] = entries[parent];
			index = parent;
		}
		entries[index] = { cost, state };
	}

	pop(): number | undefined {
		const entries = this._entries;
		const top = entries[0];
		const last = entries.pop();
		if (last && entries.length > 0) {
			let index = 0;
			for (let child = 1; child < entries.length; child = 2 * index + 1) {
				if (child + 1 < entries.length && entries[child + 1].cost < entries[child].cost) {
					child++;
				}
				if (entries[child].cost >= last.cost) {
					break;
				}
				entries[index] = entries[child];
				index = child;
			}
			entries[index] = last;
		}
		return top?.state;
	}
}

/** Directions of travel; the opposite of direction d is (d + 2) % 4. */
const DOWN = 0;
const UP = 2;
const STEPS = [{ x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }, { x: 1, y: 0 }];

/** Drops the points in the middle of a straight run, so only the ends and the bends stay. */
function corners(points: Point[]): Point[] {
	return points.filter((point, index) => {
		const before = points[index - 1];
		const after = points[index + 1];
		return !before || !after || !((before.x === point.x && point.x === after.x) || (before.y === point.y && point.y === after.y));
	});
}

/**
 * The bends of the cheapest route (length, plus a price per bend and for lanes close to a box) from the outlet down to the inlet
 * from above, or undefined when there is none or the grid is too large. The state of the search is a grid point and a direction.
 */
function findRoute({ start, end }: CordEnds, boxes: readonly Place[], width: number, height: number): Point[] | undefined {
	const from = { x: start.x, y: start.y + STUB };
	const to = { x: end.x, y: end.y - STUB };
	const inside = (values: number[], size: number): number[] => values.filter(value => value >= 0 && value <= size);
	const xs = gridLines([from.x, to.x, ...inside(boxes.flatMap(box => [box.x - CLEARANCE, box.x + box.width + CLEARANCE]), width)]);
	const ys = gridLines([from.y, to.y, ...inside(boxes.flatMap(box => [box.y - CLEARANCE, box.y + box.height + CLEARANCE]), height)]);
	const columns = xs.length;
	if (columns * ys.length > MAX_GRID_POINTS) {
		return undefined;
	}
	const { across, along } = markSteps(xs, ys, boxes);

	const goal = columns * ys.length * 4;
	const cost = new Float64Array(goal + 1).fill(Infinity);
	const previous = new Int32Array(goal + 1).fill(-1);
	const done = new Uint8Array(goal + 1);
	const open = new CheapestFirst();
	// The rest of the way is at least this long, so the search heads for the inlet first and still finds the cheapest route.
	const remaining = (x: number, y: number): number => Math.abs(xs[x] - to.x) + Math.abs(ys[y] - to.y);
	const offer = (state: number, price: number, rest: number, parent: number): void => {
		if (price < cost[state]) {
			cost[state] = price;
			previous[state] = parent;
			open.push(price + rest, state);
		}
	};
	const target = ys.indexOf(to.y) * columns + xs.indexOf(to.x);
	offer((ys.indexOf(from.y) * columns + xs.indexOf(from.x)) * 4 + DOWN, 0, 0, -1);

	for (let state = open.pop(); state !== undefined && state !== goal; state = open.pop()) {
		if (done[state]) {
			continue;
		}
		done[state] = 1;
		const point = state >> 2;
		const heading = state & 3;
		const x = point % columns;
		const y = (point - x) / columns;
		// The last stub runs down, so a route cannot arrive from below.
		if (point === target && heading !== UP) {
			offer(goal, cost[state] + (heading === DOWN ? 0 : BEND_COST), 0, state);
		}
		for (const [direction, step] of STEPS.entries()) {
			const nextX = x + step.x;
			const nextY = y + step.y;
			if (direction === (heading + 2) % 4 || nextX < 0 || nextX >= columns || nextY < 0 || nextY >= ys.length) {
				continue;
			}
			const lane = step.x === 0 ? along[Math.min(y, nextY) * columns + x] : across[y * columns + Math.min(x, nextX)];
			if (lane === BLOCKED) {
				continue;
			}
			const length = Math.abs(xs[nextX] - xs[x]) + Math.abs(ys[nextY] - ys[y]);
			const price = cost[state] + length * (lane === FREE ? 1 : 1 + NEAR_COST) + (direction === heading ? 0 : BEND_COST);
			offer((nextY * columns + nextX) * 4 + direction, price, remaining(nextX, nextY), state);
		}
	}
	if (previous[goal] < 0) {
		return undefined;
	}

	const path: Point[] = [end];
	for (let state = previous[goal]; state >= 0; state = previous[state]) {
		const point = state >> 2;
		path.push({ x: xs[point % columns], y: ys[Math.floor(point / columns)] });
	}
	path.push(start);
	return corners(path.reverse());
}

/** A straight piece of an already routed cord: the line it lies on and the range it covers. */
interface Run {
	vertical: boolean;
	at: number;
	low: number;
	high: number;
}

function runOf(a: Point, b: Point): Run {
	const vertical = a.x === b.x;
	const [low, high] = vertical ? [a.y, b.y] : [a.x, b.x];
	return { vertical, at: vertical ? a.x : a.y, low: Math.min(low, high), high: Math.max(low, high) };
}

/** Shifts each middle piece of the route that lies on an earlier cord a few pixels sideways, then records the route. The stubs stay. */
function separate(route: Point[], boxes: readonly Place[], taken: Run[]): void {
	for (let index = 1; index < route.length - 2; index++) {
		const [a, b] = [route[index], route[index + 1]];
		const { vertical } = runOf(a, b);
		const shift = (point: Point, offset: number): Point => vertical ? { x: point.x + offset, y: point.y } : { x: point.x, y: point.y + offset };
		// shortcut: a sixth cord in one corridor lies on the first; widen OFFSETS and CLEARANCE when that is seen.
		const offset = OFFSETS.find(candidate => {
			const piece = [shift(a, candidate), shift(b, candidate)];
			const run = runOf(piece[0], piece[1]);
			const covered = taken.some(other => other.vertical === run.vertical && Math.abs(other.at - run.at) < 3 && other.low < run.high && run.low < other.high);
			const hits = candidate !== 0 && boxes.some(box => reachesInto(piece, box, 0)
				|| reachesInto([route[index - 1], piece[0]], box, 0) || reachesInto([piece[1], route[index + 2]], box, 0));
			return !covered && !hits;
		}) ?? 0;
		route[index] = shift(a, offset);
		route[index + 1] = shift(b, offset);
	}
	for (let index = 1; index < route.length; index++) {
		taken.push(runOf(route[index - 1], route[index]));
	}
}

/** Routes each cord around the boxes, in a drawing of the given size. An entry is undefined when that cord has no route. */
export function routeCords(cords: readonly CordEnds[], boxes: readonly Place[], width: number, height: number): (Point[] | undefined)[] {
	const taken: Run[] = [];
	return cords.map(cord => {
		const route = findRoute(cord, boxes, width, height);
		if (route) {
			separate(route, boxes, taken);
		}
		return route;
	});
}
