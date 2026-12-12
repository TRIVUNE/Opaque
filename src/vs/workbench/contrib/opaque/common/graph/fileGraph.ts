/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { Box, Cord, Graph } from './graph.js';
import { NAME_USES, readImports } from './imports.js';
import type { LanguageTable } from './languages.js';
import { callCallee } from './reader/calls.js';
import { readSignature } from './reader/functionGraph.js';
import { graphName } from './reader/names.js';
import { collectIdentifiers, isFunction, namedChildren } from './reader/tree.js';

/** Node types of a holder of functions (a class, an impl, a namespace...), matched on their type name so every grammar is read the same way. */
const HOLDER_TYPES = /class|struct|interface|trait|impl|mod|namespace|object|enum|record|instance|protocol|extension/;

/** Level 2: the file's functions as boxes, call cords between them, its imports as boxes after them with a cord to each user. */
export function fileGraph(root: TreeSitter.Node, table: LanguageTable, name: string): Graph {
	const items = collectItems(root, table);
	const graph = functionsGraph(name, items, table);
	const useTable = { ...table, identifiers: [...table.identifiers, ...NAME_USES] };
	const used = items.map(item => new Set(collectIdentifiers(item.code, useTable).map(identifier => identifier.text)));
	for (const importRef of readImports(root, table)) {
		const id = graph.boxes.length + 1;
		const locals = [...new Set(importRef.names.map(imported => imported.local))];
		graph.boxes.push({ id, label: importRef.module, start: importRef.start, end: importRef.end, inlets: [], outlets: locals });
		for (const local of locals) {
			const typeOnly = importRef.names.some(imported => imported.local === local && imported.typeOnly);
			used.forEach((names, index) => {
				if (names.has(local)) {
					graph.cords.push({ from: id, to: index + 1, name: local, ...(typeOnly ? { typeOnly: true as const } : {}) });
				}
			});
		}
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
	// A function has one outlet per function it calls here, in call order; with 2 or more, their cords are numbered.
	for (const box of boxes) {
		const calls = cords.filter(cord => cord.from === box.id);
		box.outlets = [...new Set(calls.map(cord => cord.name))];
		if (box.outlets.length > 1) {
			calls.forEach(cord => cord.order = box.outlets.indexOf(cord.name) + 1);
		}
	}
	return { name, boxes, cords };
}

/** A box of the file graph with its code: a function with its node, or a holder (no node: it has no calls of its own). */
interface Item {
	box: Box;
	code: TreeSitter.Node;
	node?: TreeSitter.Node;
}

/** The functions and holders under a node, in source order. A node that is neither is looked through. */
function collectItems(node: TreeSitter.Node, table: LanguageTable): Item[] {
	const items: Item[] = [];
	for (const child of namedChildren(node)) {
		if (isFunction(child, table)) {
			const inlets = readSignature(child, table).inputs;
			items.push({ box: { id: 0, label: graphName(child, table), start: child.startIndex, end: child.endIndex, inlets, outlets: [], kind: 'function' }, code: child, node: child });
			continue;
		}
		const inner = collectItems(child, table);
		const holderName = HOLDER_TYPES.test(child.type) ? (child.childForFieldName('name') ?? child.childForFieldName('type'))?.text : undefined;
		if (holderName !== undefined && inner.length > 0) {
			const branch = { name: '', graph: functionsGraph(holderName, inner, table) };
			items.push({ box: { id: 0, label: holderName, start: child.startIndex, end: child.endIndex, inlets: [], outlets: [], kind: 'control', branches: [branch] }, code: child });
		} else {
			items.push(...inner);
		}
	}
	return items;
}

/** The names a function calls, once each, in the order the calls run, with its callbacks and without its other nested functions: for a.b.c() the name is c. */
function calledNames(fn: TreeSitter.Node, table: LanguageTable): string[] {
	const calls: { name: string; end: number }[] = [];
	// A function written inside a call is that call's callback; one that is only stored or declared may never run.
	const walk = (node: TreeSitter.Node, inCall: boolean) => {
		const isCall = table.calls.includes(node.type);
		const name = isCall ? callCallee(node, table)?.text.match(/\w+$/)?.[0] : undefined;
		if (name !== undefined) {
			calls.push({ name, end: node.endIndex });
		}
		for (const child of namedChildren(node)) {
			if (inCall || isCall || !isFunction(child, table)) {
				walk(child, inCall || isCall);
			}
		}
	};
	walk(fn, false);
	// A call runs once its arguments have, so the one that ends first runs first: a(b()) is b, then a.
	calls.sort((a, b) => a.end - b.end);
	return [...new Set(calls.map(call => call.name))];
}
