/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { LanguageTable } from '../languages.ts';
import { collectIdentifiers, equationLeft, firstNamingChild, functionBody, isFunction, isParameterField, isTypeLike, namedChildren, pushUnique } from './tree.ts';

export function findParameterList(fn: TreeSitter.Node, body: TreeSitter.Node | null, table: LanguageTable): TreeSitter.Node | undefined {
	const named = fn.childForFieldName('parameters');
	if (named && table.parameterLists.includes(named.type)) {
		return named;
	}
	let result: TreeSitter.Node | undefined;
	const visit = (node: TreeSitter.Node): void => {
		for (const child of namedChildren(node)) {
			if (result || child.id === body?.id) {
				continue;
			}
			if (table.parameterLists.includes(child.type)) {
				result = child;
				return;
			}
			visit(child);
		}
	};
	visit(fn);
	return result;
}

export function collectParameterNames(parameterList: TreeSitter.Node, table: LanguageTable): string[] {
	const names: string[] = [];
	for (const [index, parameter] of namedChildren(parameterList).entries()) {
		// A list without parameter nodes holds names and their types side by side (Quint's input: List[int]).
		if (isTypeLike(parameterList, index)) {
			continue;
		}
		for (const name of parameterNames(parameter, table)) {
			names.push(name);
		}
	}
	return names;
}

/** Parameters of a function without a parameter list: its own parameter nodes (Swift, Cairo, JavaScript's x => x), else positional ones. */
export function collectLooseParameters(fn: TreeSitter.Node, body: TreeSitter.Node | null, table: LanguageTable): string[] {
	const nodes = looseParameterNodes(fn, body, table);
	const lhs = equationLeft(fn);
	if (lhs && nodes[0] === lhs) {
		// An equation's left side holds the name, then the parameters (Agda's mix input gain = ...).
		return collectIdentifiers(lhs, table).slice(1).map(identifier => identifier.text);
	}
	return nodes.length > 0 ? nodes.flatMap(parameter => parameterNames(parameter, table)) : collectPositionalParameters(fn, body, table);
}

/** The nodes that hold a function's parameters when it has no parameter list: parameter nodes outside its body, else an equation's left side. */
export function looseParameterNodes(fn: TreeSitter.Node, body: TreeSitter.Node | null, table: LanguageTable): TreeSitter.Node[] {
	const own: TreeSitter.Node[] = [];
	// In the function or its signature (Clarity's function_signature > function_parameter).
	const visit = (node: TreeSitter.Node): void => namedChildren(node).forEach((child, index) => {
		if (isParameterField(node.fieldNameForNamedChild(index)) || table.parameterTypes?.includes(child.type)) {
			own.push(child);
		} else if (child.id !== body?.id && !isFunction(child, table) && !table.blocks.includes(child.type)) {
			visit(child);
		}
	});
	visit(fn);
	const lhs = equationLeft(fn);
	return own.length > 0 || !lhs ? own : [lhs];
}

/**
 * A named function without parameters whose body is one expression, not a block: an equation that defines a value
 * (sum = foldl ... in a Haskell-like where). It reads as a write of its name.
 */
export function isValueDefinition(fn: TreeSitter.Node, table: LanguageTable): boolean {
	if (!isFunction(fn, table) || functionName(fn, table) === '(anonymous)') {
		return false;
	}
	const body = functionBody(fn, table);
	return !(body && table.blocks.includes(body.type)) && !findParameterList(fn, body, table) && collectLooseParameters(fn, body, table).length === 0;
}

function collectPositionalParameters(fn: TreeSitter.Node, body: TreeSitter.Node | null, table: LanguageTable): string[] {
	if (!table.positionalParameters || !body) {
		return [];
	}
	const pattern = new RegExp(table.positionalParameters);
	const names: string[] = [];
	const visit = (node: TreeSitter.Node): void => {
		if (node.id !== fn.id && isFunction(node, table)) {
			return;
		}
		if (table.identifiers.includes(node.type) && pattern.test(node.text)) {
			pushUnique(names, node.text);
		}
		for (const child of namedChildren(node)) {
			visit(child);
		}
	};
	visit(body);
	return names;
}

export function parameterNames(parameter: TreeSitter.Node, table: LanguageTable): string[] {
	if (table.identifiers.includes(parameter.type)) {
		return [parameter.text];
	}
	let hasField = false;
	for (const field of ['pattern', 'name', 'declarator']) {
		const candidates = parameter.childrenForFieldName(field).filter((child): child is TreeSitter.Node => child !== null);
		if (candidates.length === 0) {
			continue;
		}
		hasField = true;
		const names: string[] = [];
		for (const candidate of candidates) {
			// A leaf in a name field is the name, whatever its node type (FunC's parameter).
			const name = declaratorName(candidate, table) ?? (candidate.namedChildCount === 0 ? candidate.text : undefined);
			if (name) {
				names.push(name);
			}
		}
		if (names.length > 0) {
			return names;
		}
	}
	if (!hasField) {
		const children = namedChildren(parameter);
		const naming = firstNamingChild(parameter, table) ?? children[children.length - 1];
		if (naming) {
			const name = declaratorName(naming, table) ?? namingIdentifier(naming, table)?.text;
			if (name) {
				return [name];
			}
		}
	}
	return [];
}

/** The first variable name in a node, never one inside a type: m in WGSL's `m: ptr<function, Mixer>`. */
function namingIdentifier(node: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | undefined {
	if (table.identifiers.includes(node.type)) {
		return node;
	}
	const child = firstNamingChild(node, table);
	return child ? namingIdentifier(child, table) : undefined;
}

export function functionName(fn: TreeSitter.Node, table: LanguageTable): string {
	const name = fn.childForFieldName('name');
	if (name) {
		return declaratorName(name, table) ?? name.text;
	}
	const declarator = fn.childForFieldName('declarator');
	if (declarator) {
		const resolved = declaratorName(declarator, table);
		if (resolved) {
			return resolved;
		}
	}
	// Grammars without a name field keep the name in a node of its own (PowerShell's function_name).
	const nameNode = namedChildren(fn).find(child => child.type.endsWith('_name'));
	const lhs = equationLeft(fn);
	return nameNode?.text ?? (lhs ? collectIdentifiers(lhs, table)[0]?.text : undefined) ?? headerName(fn, table) ?? '(anonymous)';
}

/** The last variable name before a function's parameters (Kotlin's fun mix(...)); none for a function without parameters in its header. */
function headerName(fn: TreeSitter.Node, table: LanguageTable): string | undefined {
	const children = namedChildren(fn);
	const parameters = children.findIndex(child => table.parameterLists.includes(child.type) || table.parameterTypes?.includes(child.type));
	return children.slice(0, Math.max(parameters, 0)).reverse().find(child => table.identifiers.includes(child.type))?.text;
}

/**
 * Resolves the variable or function name held by a declarator node by following `declarator` fields.
 * When a node has no `declarator` field, continues with its only named child, unless that child is a parameter list.
 * When no identifier type is found, returns the text of the innermost node reached, unless that node is the starting node.
 */
function declaratorName(node: TreeSitter.Node, table: LanguageTable): string | undefined {
	let candidate: TreeSitter.Node | null = node;
	let innermost = node;
	while (candidate) {
		if (table.identifiers.includes(candidate.type)) {
			return candidate.text;
		}
		innermost = candidate;
		const next = candidate.childForFieldName('declarator');
		if (next) {
			candidate = next;
			continue;
		}
		const children = namedChildren(candidate);
		// A lambda's declarator holds only its parameter list: a parameter is not the lambda's name.
		candidate = children.length === 1 && !table.parameterLists.includes(children[0].type) ? children[0] : null;
	}
	if (innermost !== node) {
		return innermost.text;
	}
	return undefined;
}
