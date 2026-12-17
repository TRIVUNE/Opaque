/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/** A name a port or a value may have: letters, digits, _ and $, not starting with a digit. */
export const IDENTIFIER = /^[\p{L}_$][\p{L}\p{N}_$]*$/u;

/** One port set by hand: a name and, when the user gave one, the type it expects. */
export interface Port {
	name: string;
	type?: string;
}

/** The ports of a box set by hand, kept in the code as the comment `opaque in(a: number, b) out(c)` above it (D24). */
export interface PortLine {
	inlets: Port[];
	outlets: Port[];
}

// shortcut: a type holding `)` (a function type) ends the list early; allow nested parentheses if someone needs one.
/** `opx` is the older word for it (until 2026-12-17). */
const PORT_LINE = /\b(?:opaque|opx)\s+in\s*\(([^)]*)\)\s+out\s*\(([^)]*)\)/;

/** The ports as the user types them, after the comment mark and `opaque`: nothing else may follow. */
const PORT_INPUT = /^\s*in\s*\(([^)]*)\)\s+out\s*\(([^)]*)\)\s*$/;

/** The result of reading typed ports: the line, or what is wrong with the text. */
export type PortInput = { line: PortLine; error?: undefined } | { error: 'shape' } | { error: 'name'; name: string };

/** Reads the port line from a comment's text, whatever its comment mark; `undefined` when there is none or it is malformed. */
export function parsePortLine(commentText: string): PortLine | undefined {
	const match = PORT_LINE.exec(commentText);
	const inlets = match && parsePorts(match[1]);
	const outlets = match && parsePorts(match[2]);
	return inlets && outlets ? { inlets, outlets } : undefined;
}

/** Reads ports typed by the user, `in(a: number, b) out(c)`: the whole text must fit and every name must be an identifier. */
export function parsePortInput(text: string): PortInput {
	const match = PORT_INPUT.exec(text);
	const inlets = match && parsePorts(match[1]);
	const outlets = match && parsePorts(match[2]);
	if (!inlets || !outlets) {
		return { error: 'shape' };
	}
	const badPort = [...inlets, ...outlets].find(port => !IDENTIFIER.test(port.name));
	return badPort ? { error: 'name', name: badPort.name } : { line: { inlets, outlets } };
}

/** The port line without its comment mark: `opaque in(a: number, b) out(c)`. */
export function formatPortLine(line: PortLine): string {
	return `opaque in(${formatPorts(line.inlets)}) out(${formatPorts(line.outlets)})`;
}

function formatPorts(ports: Port[]): string {
	return ports.map(port => port.type === undefined ? port.name : `${port.name}: ${port.type}`).join(', ');
}

function parsePorts(text: string): Port[] | undefined {
	const ports: Port[] = [];
	for (const item of splitTopLevel(text)) {
		const trimmed = item.trim();
		if (trimmed.length === 0) {
			continue;
		}
		// A name holds no brackets, so the first colon ends it.
		const colon = trimmed.indexOf(':');
		if (colon < 0) {
			ports.push({ name: trimmed });
			continue;
		}
		const name = trimmed.slice(0, colon).trim();
		const type = trimmed.slice(colon + 1).trim();
		if (name.length === 0 || type.length === 0) {
			return undefined;
		}
		ports.push({ name, type });
	}
	return ports;
}

/** Splits on commas outside angle and square brackets, so `Map<string, number>` stays one item. */
function splitTopLevel(text: string): string[] {
	const items: string[] = [];
	let depth = 0;
	let start = 0;
	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		if (ch === '<' || ch === '[') {
			depth++;
		} else if (ch === '>' || ch === ']') {
			depth = Math.max(0, depth - 1);
		} else if (ch === ',' && depth === 0) {
			items.push(text.slice(start, i));
			start = i + 1;
		}
	}
	items.push(text.slice(start));
	return items;
}
