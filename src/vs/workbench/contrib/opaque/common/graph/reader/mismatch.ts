/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { Box, Graph } from '../graph.js';
import type { LanguageTable } from '../languages.js';
import { callArguments, callCallee } from './calls.js';
import { findParameterList, functionName, looseParameterNodes, parameterNames } from './names.js';
import { functionBody, namedChildren } from './tree.js';
import { readDeclaredTypes } from './types.js';

// The plain text and number types of the typed languages. No typed language passes one for the other by itself, except PHP.
const TEXT_TYPE = /^&?('\w+ )?(std::|java\.lang\.)?(str|string|string_view)&?$/i;
const NUMBER_TYPE = /^(number|integer|real|float\d*|double|decimal|s?byte|u?(int|long|short)\d*(_t)?|[iuf]\d+|[iu]size|size_t)&?$/i;

// A parameter or an argument that stands for several, so the ones after it have no known position.
const SEVERAL = /pattern|splat|spread|rest|variadic|separator|expansion|unpack/;

// A call of a function by its name, or of a method of the object itself.
const OWN_CALL = /^(?<self>(\$?this|self)(\.|->))?(?<name>[\w$]+)$/;

interface CalledFunction {
	parameters: string[]; // by position
	types: Record<string, string>;
}

/**
 * Sets `expected` on each cord that carries a text into a number parameter, or a number into a text parameter, of a
 * function of this file. Any other difference (a subclass, a union, a generic, an alias, a wider number) can be right
 * code, which only the language itself can tell, so it is not marked.
 */
export function markMismatchedCords(graph: Graph, root: TreeSitter.Node, functions: TreeSitter.Node[], table: LanguageTable): void {
	const types = graph.types;
	// PHP turns a number into a text, and back, unless the file asks for strict types.
	if (!types || table.grammar.startsWith('php')) {
		return;
	}

	const byName = new Map<string, TreeSitter.Node[]>();
	for (const fn of functions) {
		const name = functionName(fn, table);
		const sameName = byName.get(name);
		if (sameName) {
			sameName.push(fn);
		} else {
			byName.set(name, [fn]);
		}
	}
	const called = new Map<TreeSitter.Node, CalledFunction>();
	const writers = countWriters(graph);

	const visit = (inner: Graph): void => {
		for (const box of inner.boxes) {
			const call = box.kind ? undefined : callOfBox(root, box, table);
			const fn = call && calledFunction(call, box, byName, table);
			if (call && fn) {
				const callee = called.get(fn) ?? { parameters: positionalParameters(fn, table), types: readDeclaredTypes(fn, table) };
				called.set(fn, callee);
				for (const [index, name] of positionalVariables(call, table).entries()) {
					const parameter = callee.parameters[index];
					// A variable written again may have another type by now (Rust's second let, Python's text = int(text)).
					if (name === undefined || parameter === undefined || writers.get(name) !== 1 || !Object.hasOwn(types, name) || !Object.hasOwn(callee.types, parameter)) {
						continue;
					}
					if (clash(types[name], callee.types[parameter])) {
						inner.cords.filter(cord => cord.to === box.id && cord.name === name).forEach(cord => { cord.expected = callee.types[parameter]; });
					}
				}
			}
			// A nested function has its own variables.
			if (box.kind !== 'function') {
				box.branches?.forEach(branch => visit(branch.graph));
			}
		}
	};
	visit(graph);
}

function clash(have: string, want: string): boolean {
	return TEXT_TYPE.test(have) && NUMBER_TYPE.test(want) || NUMBER_TYPE.test(have) && TEXT_TYPE.test(want);
}

/** How many boxes write each variable, at any depth; what flows into an inner graph is not a write. */
function countWriters(graph: Graph): Map<string, number> {
	const writers = new Map<string, number>();
	const visit = (inner: Graph): void => inner.boxes.forEach((box, index) => {
		if (!box.kind && (index > 0 || inner === graph)) {
			box.outlets.forEach(name => writers.set(name, (writers.get(name) ?? 0) + 1));
		}
		box.branches?.forEach(branch => visit(branch.graph));
	});
	visit(graph);
	return writers;
}

/** The call a box stands for: a call box spans exactly its call. */
function callOfBox(root: TreeSitter.Node, box: Box, table: LanguageTable): TreeSitter.Node | undefined {
	let node = root.descendantForIndex(box.start, box.end);
	while (node && node.startIndex === box.start && node.endIndex === box.end) {
		if (table.calls.includes(node.type)) {
			return node;
		}
		node = node.parent;
	}
	return undefined;
}

/** The one function of the file that a call names, or undefined when several have the name or a variable holds what is called. */
function calledFunction(call: TreeSitter.Node, box: Box, byName: Map<string, TreeSitter.Node[]>, table: LanguageTable): TreeSitter.Node | undefined {
	const callee = callCallee(call, table);
	// Some grammars hold the receiver beside the method's name, in the call (Java, Ruby).
	const receiver = call.childForFieldName('object') ?? call.childForFieldName('receiver');
	const own = OWN_CALL.exec(receiver && callee ? `${receiver.text}.${callee.text}` : callee?.text ?? '')?.groups;
	const candidates = own ? byName.get(own.name) : undefined;
	if (!own || candidates?.length !== 1 || box.callee === own.name) {
		return undefined;
	}
	// In JavaScript and TypeScript a bare name never calls a method.
	return !own.self && candidates[0].type === 'method_definition' ? undefined : candidates[0];
}

/** A function's parameter names by position, without a written receiver (Python's self), up to the first that stands for several. */
function positionalParameters(fn: TreeSitter.Node, table: LanguageTable): string[] {
	const body = functionBody(fn, table);
	const list = findParameterList(fn, body, table);
	const nodes = list ? namedChildren(list) : looseParameterNodes(fn, body, table);
	const end = nodes.findIndex(node => [node, ...namedChildren(node)].some(part => SEVERAL.test(part.type)));
	const names = nodes.slice(0, end < 0 ? nodes.length : end).flatMap(node => node.type === 'self_parameter' ? ['self'] : parameterNames(node, table));
	return names[0] === 'self' || names[0] === 'this' ? names.slice(1) : names;
}

/** For each argument by position, the variable it passes as it is, up to the first argument that stands for several. */
function positionalVariables(call: TreeSitter.Node, table: LanguageTable): (string | undefined)[] {
	const nodes = callArguments(call, table);
	const end = nodes.findIndex(node => SEVERAL.test(node.type));
	return nodes.slice(0, end < 0 ? nodes.length : end).map(node => {
		// C#, PHP and Kotlin wrap each argument in a node.
		const value = /argument$/.test(node.type) && node.namedChildCount === 1 ? namedChildren(node)[0] : node;
		return table.identifiers.includes(value.type) ? value.text : undefined;
	});
}
