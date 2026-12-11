/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { Box, Cord, Graph } from './graph.js';

/**
 * Writes a graph as Mermaid flowchart text. A box with branches becomes a subgraph; with two or more
 * branches, each branch is a nested subgraph too.
 */
export function toMermaid(graph: Graph): string {
	const lines = ['flowchart LR'];
	appendGraph(lines, graph, 'n', 1);
	return lines.join('\n');
}

/** Adds the boxes of one graph, then its cords. `prefix` makes the node ids unique; `depth` sets the indent. */
function appendGraph(lines: string[], graph: Graph, prefix: string, depth: number): void {
	for (const box of graph.boxes) {
		appendBox(lines, box, prefix, depth);
	}
	for (const cord of graph.cords) {
		lines.push(indentOf(depth) + cordText(cord, prefix));
	}
}

/** Adds one box as a node, or as a subgraph holding its branches. */
function appendBox(lines: string[], box: Box, prefix: string, depth: number): void {
	const id = `${prefix}${box.id}`;
	const indent = indentOf(depth);
	if (!box.branches?.length) {
		lines.push(`${indent}${id}["${escapeLabel(box.label)}"]`);
		return;
	}
	lines.push(`${indent}subgraph ${id}["${escapeLabel(box.label)}"]`);
	if (box.branches.length === 1) {
		appendGraph(lines, box.branches[0].graph, `${id}_`, depth + 1);
	} else {
		for (const [index, branch] of box.branches.entries()) {
			appendBranch(lines, `${id}_b${index}`, branch.name || ' ', branch.graph, depth + 1);
		}
	}
	lines.push(`${indent}end`);
}

/** Adds one branch of a box with several branches as a named subgraph. */
function appendBranch(lines: string[], id: string, name: string, graph: Graph, depth: number): void {
	const indent = indentOf(depth);
	lines.push(`${indent}subgraph ${id}["${escapeLabel(name)}"]`);
	appendGraph(lines, graph, `${id}_`, depth + 1);
	lines.push(`${indent}end`);
}

/** Writes a cord as an arrow, with its name on the arrow when it has one. */
function cordText(cord: Cord, prefix: string): string {
	const from = `${prefix}${cord.from}`;
	const to = `${prefix}${cord.to}`;
	return cord.name ? `${from} -->|"${escapeLabel(cord.name)}"| ${to}` : `${from} --> ${to}`;
}

/** Makes label text safe inside Mermaid's double quotes: quotes become entities, line breaks become spaces. */
function escapeLabel(text: string): string {
	return text.replace(/\r?\n/g, ' ').replace(/"/g, '#quot;');
}

/** Four spaces per nesting level. */
function indentOf(depth: number): string {
	return '    '.repeat(depth);
}
