/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import * as marked from '../../../../../base/common/marked/marked.js';
import type { Box, Cord, Graph } from './graph.js';

/** The longest label of a checklist item, with its ellipsis. */
const LABEL_LENGTH = 60;
/** The shallowest and deepest heading level that makes a group box. */
const FIRST_HEADING = 2;
const LAST_HEADING = 4;
/** What an item's id looks like: `UI3`, `SY1`, `L2b`. */
const ITEM_ID = /^[A-Z]+[0-9]+[a-z]?$/;

/** One checklist item of the plan. */
interface PlanItem {
	id: string | undefined;
	text: string;
	label: string;
	done: boolean;
	start: number;
	end: number;
}

/** The checklist items under one heading, or before the first heading. */
interface PlanSection {
	label: string;
	start: number;
	end: number;
	items: PlanItem[];
}

/**
 * Reads a Markdown plan as a graph: each heading (level 2 to 4) with checklist items is a group box, each item a box
 * inside it, and cords show the order of the items and the ids an item names. `name` labels the items before the first heading.
 */
export function readPlan(source: string, name: string): Graph {
	const sections = readSections(source, name).filter(section => section.items.length > 0);
	const boxes: Box[] = sections.map((section, index) => ({
		id: index + 1,
		label: section.label,
		start: section.start,
		end: section.end,
		inlets: [],
		outlets: [],
		kind: 'control',
		branches: [{ name: '', graph: sectionGraph(section) }],
	}));
	const cords = crossCords(sections);
	addPorts(boxes, cords);
	return { name, boxes, cords };
}

/** Splits the plan into its sections, each with the checklist items directly under its heading. */
function readSections(source: string, name: string): PlanSection[] {
	// marked reads line breaks as "\n" whatever the file has, so offsets are found there and moved back after.
	const text = source.replace(/\r\n|\r/g, '\n');
	const hasCarriageReturns = text.length !== source.length;
	const inSource = (offset: number): number => hasCarriageReturns ? offset + text.slice(0, offset).split('\n').length - 1 : offset;

	let current: PlanSection = { label: name, start: 0, end: 0, items: [] };
	const sections = [current];
	let position = 0;
	for (const token of marked.lexer(text)) {
		const start = text.indexOf(token.raw, position);
		if (start < 0) {
			continue;
		}
		position = start + token.raw.length;
		if (token.type === 'heading' && token.depth >= FIRST_HEADING && token.depth <= LAST_HEADING) {
			current = { label: token.text, start: inSource(start), end: inSource(start + token.raw.trimEnd().length), items: [] };
			sections.push(current);
		} else if (token.type === 'list') {
			let itemPosition = start;
			for (const item of token.items) {
				const itemStart = text.indexOf(item.raw, itemPosition);
				itemPosition = itemStart + item.raw.length;
				if (item.task && itemStart >= 0) {
					current.items.push(planItem(item, inSource(itemStart), inSource(itemStart + item.raw.trimEnd().length)));
				}
			}
		}
	}

	// Items before the first heading have no heading to stand for: the box covers the items themselves.
	const first = sections[0];
	if (first.items.length > 0) {
		first.start = first.items[0].start;
		first.end = first.items[first.items.length - 1].end;
	}
	return sections;
}

/** Makes an item from its Markdown: the id is the word before the first dot of its first line, when it looks like one. */
function planItem(item: marked.Tokens.ListItem, start: number, end: number): PlanItem {
	const firstLine = item.text.split('\n')[0].trim();
	const word = firstLine.split('.')[0];
	const label = firstLine.length > LABEL_LENGTH ? `${firstLine.slice(0, LABEL_LENGTH - 1)}…` : firstLine;
	return { id: firstLine.includes('.') && ITEM_ID.test(word) ? word : undefined, text: item.text, label, done: item.checked === true, start, end };
}

/** Whether the text names the id as a whole word. */
function names(text: string, id: string): boolean {
	return new RegExp(`\\b${id}\\b`).test(text);
}

/** The graph inside a group box: one box per item, a cord from each item to the next, and one per id an item names. */
function sectionGraph(section: PlanSection): Graph {
	const boxes: Box[] = section.items.map((item, index) => ({
		id: index + 1,
		label: item.label,
		start: item.start,
		end: item.end,
		inlets: [],
		outlets: [],
		noValue: true,
		...(item.done ? { done: true as const } : {}),
	}));
	const cords: Cord[] = [];
	for (const [index, item] of section.items.entries()) {
		const later = section.items.slice(index + 1);
		if (later.length > 0) {
			addCord(cords, { from: index + 1, to: index + 2, name: '' });
		}
		if (item.id !== undefined) {
			for (const [offset, other] of later.entries()) {
				if (names(other.text, item.id)) {
					addCord(cords, { from: index + 1, to: index + 2 + offset, name: item.id });
				}
			}
		}
	}
	addPorts(boxes, cords);
	return { name: section.label, boxes, cords };
}

/** One cord from heading box A to heading box B for each id that an item under B names and an item under A defines. */
function crossCords(sections: PlanSection[]): Cord[] {
	const definedIn = new Map<string, number>();
	for (const [index, section] of sections.entries()) {
		for (const item of section.items) {
			if (item.id !== undefined && !definedIn.has(item.id)) {
				definedIn.set(item.id, index);
			}
		}
	}
	const cords: Cord[] = [];
	for (const [index, section] of sections.entries()) {
		for (const [id, definer] of definedIn) {
			if (definer !== index && section.items.some(item => names(item.text, id))) {
				addCord(cords, { from: definer + 1, to: index + 1, name: id });
			}
		}
	}
	return cords;
}

/** Adds the cord unless the same one is there already. */
export function addCord(cords: Cord[], cord: Cord): void {
	if (!cords.some(other => other.from === cord.from && other.to === cord.to && other.name === cord.name)) {
		cords.push(cord);
	}
}

/** Gives each box the names of the cords that leave and enter it, in first-seen order, no duplicates. */
export function addPorts(boxes: Box[], cords: Cord[]): void {
	// One pass over the cords: a workspace graph has thousands of boxes and cords.
	const ports = new Map(boxes.map(box => [box.id, { inlets: new Set<string>(), outlets: new Set<string>() }]));
	for (const cord of cords) {
		ports.get(cord.from)?.outlets.add(cord.name);
		ports.get(cord.to)?.inlets.add(cord.toPort ?? cord.name);
	}
	for (const box of boxes) {
		box.outlets = [...ports.get(box.id)!.outlets];
		box.inlets = [...ports.get(box.id)!.inlets];
	}
}
