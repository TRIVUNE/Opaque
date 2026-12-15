/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { LanguageTable } from '../languages.js';
import { firstLineText, forEachNode, formHead, formRole, isFunction, isKeywordLeaf, namedChildren, pushUnique } from './tree.js';
import { collectReadInlets, collectWriteTargets } from './writes.js';

// Fields of a callee that hold the receiver of a method call.
const RECEIVER_FIELDS = ['object', 'receiver', 'operand', 'value', 'argument', 'expression'];

interface CallTree {
	node: TreeSitter.Node;
	children: CallTree[];
}

interface CallTrees {
	order: CallTree[];
	roots: CallTree[];
	boxed: Set<number>;
}

interface Component {
	node: TreeSitter.Node;
	call?: CallTree;
	fn?: TreeSitter.Node;
}

export function collectCalls(statement: TreeSitter.Node, table: LanguageTable): CallTrees {
	const calls: TreeSitter.Node[] = [];
	forEachNode(statement, table, node => {
		if (table.calls.includes(node.type) && !isOperatorCall(node, table) && !STRUCTURE_ROLES.has(formRole(node, table) ?? '')) {
			calls.push(node);
		}
	});

	// A callee that is itself a call is a curried call: only its outermost call gets a box.
	const merged = new Set<number>();
	for (const call of calls) {
		let callee = callCallee(call, table);
		while (callee && table.calls.includes(callee.type)) {
			merged.add(callee.id);
			callee = callCallee(callee, table);
		}
	}

	const boxed = calls.filter(call => !merged.has(call.id)).sort((first, second) => first.startIndex - second.startIndex || second.endIndex - first.endIndex);
	const trees = new Map<number, CallTree>();
	for (const call of boxed) {
		trees.set(call.id, { node: call, children: [] });
	}

	const roots: CallTree[] = [];
	for (const call of boxed) {
		const tree = trees.get(call.id);
		if (!tree) {
			continue;
		}
		let parent: CallTree | undefined;
		for (const candidate of boxed) {
			if (candidate.id !== call.id && candidate.startIndex <= call.startIndex && call.endIndex <= candidate.endIndex) {
				const candidateTree = trees.get(candidate.id);
				if (candidateTree && (!parent || candidate.endIndex - candidate.startIndex < parent.node.endIndex - parent.node.startIndex)) {
					parent = candidateTree;
				}
			}
		}
		if (parent) {
			parent.children.push(tree);
		} else {
			roots.push(tree);
		}
	}

	const order: CallTree[] = [];
	const flatten = (tree: CallTree): void => {
		tree.children.forEach(flatten);
		order.push(tree);
	};
	roots.forEach(flatten);
	return { order, roots, boxed: new Set(boxed.map(call => call.id)) };
}

/** An operator written as a method call (Crystal's s * gain calls *): an expression, not a box. */
function isOperatorCall(call: TreeSitter.Node, table: LanguageTable): boolean {
	const callee = callCallee(call, table);
	return callee !== undefined && callee.namedChildCount === 0 && /^[^\w$@'"]+$/.test(callee.text);
}

/** Collects the function nodes a statement holds, without descending into each function's own body. */
export function collectFunctionNodes(statement: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const functions: TreeSitter.Node[] = [];
	const visit = (node: TreeSitter.Node): void => {
		if (isFunction(node, table)) {
			functions.push(node);
			return;
		}
		namedChildren(node).forEach(visit);
	};
	visit(statement);
	return functions;
}

/** Puts call and function boxes in post-order: a nested box comes before the box that contains it. */
export function orderComponents(calls: CallTrees, functions: TreeSitter.Node[]): Component[] {
	const order: Component[] = calls.order.map(call => ({ node: call.node, call }));
	const sorted = functions.slice().sort((first, second) => first.startIndex - second.startIndex || second.endIndex - first.endIndex);
	for (const fn of sorted) {
		const call = containingCall(fn, calls);
		const index = call ? order.findIndex(component => component.node.id === call.id) : -1;
		order.splice(index < 0 ? order.length : index, 0, { node: fn, fn });
	}
	return order;
}

export function containingCall(fn: TreeSitter.Node, calls: CallTrees): TreeSitter.Node | undefined {
	let innermost: TreeSitter.Node | undefined;
	for (const call of calls.order) {
		if (call.node.startIndex <= fn.startIndex && fn.endIndex <= call.node.endIndex) {
			if (!innermost || call.node.endIndex - call.node.startIndex < innermost.endIndex - innermost.startIndex) {
				innermost = call.node;
			}
		}
	}
	return innermost;
}

export function isStatementValue(statement: TreeSitter.Node, call: TreeSitter.Node, table: LanguageTable): boolean {
	const excluded = new Set<number>();
	forEachNode(call, table, node => excluded.add(node.id));
	for (const target of collectWriteTargets(statement, table)) {
		forEachNode(target, table, node => excluded.add(node.id));
	}
	return !hasNamedLeafOutside(statement, excluded, table);
}

function hasNamedLeafOutside(node: TreeSitter.Node, excluded: Set<number>, table: LanguageTable): boolean {
	if (excluded.has(node.id)) {
		return false;
	}
	const children = namedChildren(node);
	if (children.length === 0) {
		return !isKeywordLeaf(node, table);
	}
	for (const child of children) {
		if (isFunction(child, table)) {
			continue;
		}
		if (node.childrenForFieldName('type').some(typeChild => typeChild?.id === child.id)) {
			continue;
		}
		if (hasNamedLeafOutside(child, excluded, table)) {
			return true;
		}
	}
	return false;
}

export function statementLabel(statement: TreeSitter.Node, table: LanguageTable): string {
	const call = findCall(statement, table);
	let callee = call ? callCallee(call, table) : undefined;
	while (callee && table.calls.includes(callee.type)) {
		callee = callCallee(callee, table);
	}
	return callee ? callee.text : firstLineText(statement);
}

/** The call a call box stands for, as written in the code (the statement itself when it holds none). */
export function statementCall(statement: TreeSitter.Node, table: LanguageTable): TreeSitter.Node {
	return findCall(statement, table) ?? statement;
}

export function callCallee(call: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | undefined {
	const named = call.childForFieldName(table.callee);
	if (named) {
		return named;
	}
	for (const field of ['function', 'method', 'name']) {
		const fallback = call.childForFieldName(field);
		if (fallback) {
			return fallback;
		}
	}
	// A form calls its head: (f y).
	return formHead(call, table);
}

// Form roles that are structure (a function, a binding, a loop, a branch), never a call box.
const STRUCTURE_ROLES = new Set(['function', 'lambda', 'binding', 'loop', 'when', 'if']);

/** The variable at the root of a callee's receiver chain, e.g. cart for cart.items.push. */
export function callReceiverRoot(call: TreeSitter.Node, table: LanguageTable): string | undefined {
	const callee = callCallee(call, table);
	let receiver = callee ? receiverField(callee) : undefined;
	while (receiver) {
		if (table.identifiers.includes(receiver.type)) {
			return receiver.text;
		}
		receiver = receiverField(receiver);
	}
	return undefined;
}

/** The name a call box takes as an inlet to say what it calls: the called variable, else the receiver root. */
export function calleePort(call: TreeSitter.Node, table: LanguageTable): string | undefined {
	const callee = callCallee(call, table);
	return callee && table.identifiers.includes(callee.type) ? callee.text : callReceiverRoot(call, table);
}

function receiverField(node: TreeSitter.Node): TreeSitter.Node | undefined {
	for (const field of RECEIVER_FIELDS) {
		const child = node.childForFieldName(field);
		if (child) {
			return child;
		}
	}
	return undefined;
}

function findCall(node: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | undefined {
	if (table.calls.includes(node.type)) {
		return node;
	}
	for (const child of namedChildren(node)) {
		const call = findCall(child, table);
		if (call) {
			return call;
		}
	}
	return undefined;
}

export function collectCallInlets(call: CallTree, table: LanguageTable, known: Set<string>, boxed: Set<number>): string[] {
	const inlets = collectReadInlets(call.node, table, known, node => node.id !== call.node.id && boxed.has(node.id));
	for (const child of call.children) {
		pushUnique(inlets, firstLineText(child.node));
	}
	return inlets;
}

export function collectExpressionInlets(statement: TreeSitter.Node, table: LanguageTable, known: Set<string>, calls: CallTrees): string[] {
	const inlets = collectReadInlets(statement, table, known, node => calls.boxed.has(node.id));
	for (const root of calls.roots) {
		pushUnique(inlets, firstLineText(root.node));
	}
	return inlets;
}

/** The arguments of a call, including those of a curried callee that is itself a call. */
export function callArguments(call: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const argumentsWithoutCallee = (node: TreeSitter.Node): TreeSitter.Node[] => {
		const list = node.childForFieldName('arguments');
		if (list) {
			return namedChildren(list);
		}
		const callee = callCallee(node, table);
		return namedChildren(node).filter(child => child.id !== callee?.id);
	};
	const args = argumentsWithoutCallee(call);
	for (let callee = callCallee(call, table); callee && table.calls.includes(callee.type); callee = callCallee(callee, table)) {
		args.push(...argumentsWithoutCallee(callee));
	}
	return args;
}
