/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { Box, Cord, Graph } from './graph.js';
import { readImports } from './imports.js';
import type { LanguageTable } from './languages.js';
import { callCallee } from './reader/calls.js';
import { graphName } from './reader/names.js';
import { forEachNode, isFunction, namedChildren } from './reader/tree.js';

/** Node types of a holder of functions (a class, an impl, a namespace...), matched on their type name so every grammar is read the same way. */
const HOLDER_TYPES = /class|struct|interface|trait|impl|mod|namespace|object|enum|record|instance|protocol|extension/;

/** Level 2: the file's functions as boxes, call cords between them, its imports as boxes after them. */
export function fileGraph(root: TreeSitter.Node, table: LanguageTable, name: string): Graph {
	const graph = functionsGraph(name, collectItems(root, table), table);
	for (const importRef of readImports(root, table)) {
		const id = graph.boxes.length + 1;
		graph.boxes.push({ id, label: importRef.module, start: importRef.start, end: importRef.end, inlets: [], outlets: [] });
	}
	return graph;
}

/** The graph of a list of items: their boxes in order, and a cord for each call between two of them. */
function functionsGraph(name: string, items: Item[], table: LanguageTable): Graph {
	const boxes = items.map((item, index) => ({ ...item.box, id: index + 1 }));
	const cords: Cord[] = [];
	items.forEach((caller, callerIndex) => {
		if (!caller.node) {
			return;
		}
		for (const calleeName of calledNames(caller.node, table)) {
			items.forEach((callee, calleeIndex) => {
				if (callee.node && callee.box.label === calleeName) {
					cords.push({ from: callerIndex + 1, to: calleeIndex + 1, name: calleeName });
				}
			});
		}
	});
	return { name, boxes, cords };
}

/** A box of the file graph: a function with its node, or a holder (no node: it has no calls of its own). */
interface Item {
	box: Box;
	node?: TreeSitter.Node;
}

/** The functions and holders under a node, in source order. A node that is neither is looked through. */
function collectItems(node: TreeSitter.Node, table: LanguageTable): Item[] {
	const items: Item[] = [];
	for (const child of namedChildren(node)) {
		if (isFunction(child, table)) {
			items.push({ box: { id: 0, label: graphName(child, table), start: child.startIndex, end: child.endIndex, inlets: [], outlets: [], kind: 'function' }, node: child });
			continue;
		}
		const inner = collectItems(child, table);
		const holderName = HOLDER_TYPES.test(child.type) ? (child.childForFieldName('name') ?? child.childForFieldName('type'))?.text : undefined;
		if (holderName !== undefined && inner.length > 0) {
			const branch = { name: '', graph: functionsGraph(holderName, inner, table) };
			items.push({ box: { id: 0, label: holderName, start: child.startIndex, end: child.endIndex, inlets: [], outlets: [], kind: 'control', branches: [branch] } });
		} else {
			items.push(...inner);
		}
	}
	return items;
}

/** The names a function calls, once each, without its nested functions: for a.b.c() the name is c. */
function calledNames(fn: TreeSitter.Node, table: LanguageTable): string[] {
	const names: string[] = [];
	forEachNode(fn, table, node => {
		if (!table.calls.includes(node.type)) {
			return;
		}
		const callee = callCallee(node, table);
		const name = callee?.text.match(/\w+$/)?.[0];
		if (name !== undefined && !names.includes(name)) {
			names.push(name);
		}
	});
	return names;
}
