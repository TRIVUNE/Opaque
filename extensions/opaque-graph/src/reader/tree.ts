/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { LanguageTable } from '../languages.ts';

export function collectStatements(body: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	let statements = table.blocks.includes(body.type) ? namedChildren(body) : [body];
	// A body that holds only its statement list (Kotlin's function_body > statements) is that list.
	while (statements.length === 1 && (table.bodyWrappers.includes(statements[0].type) || table.blocks.includes(statements[0].type))) {
		statements = namedChildren(statements[0]);
	}
	return statements.filter(statement => !statement.type.includes('comment') && statement.type !== 'empty_statement');
}

/** The body of a function: its body field, or else its last block child (grammars without a body field). */
export function functionBody(fn: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | null {
	return fn.childForFieldName(table.body ?? 'body') ?? namedChildren(fn).reverse().find(child => table.blocks.includes(child.type)) ?? null;
}

/**
 * The statements of a function without a body node (Fortran, FreeBASIC, a lambda whose body is one expression):
 * its named children after the child that holds its parameters, else after its name, without types and end markers.
 */
export function headerlessStatements(fn: TreeSitter.Node, parameters: TreeSitter.Node[]): TreeSitter.Node[] {
	const children = namedChildren(fn);
	let header = -1;
	children.forEach((child, index) => {
		const holdsParameters = parameters.some(parameter => child.startIndex <= parameter.startIndex && parameter.endIndex <= child.endIndex);
		if (holdsParameters || fn.fieldNameForNamedChild(index) === 'name') {
			header = index;
		}
	});
	return children
		// A keyword kept as a named node (PureScript's where, Eiffel's do) is not a statement.
		.filter((child, index) => index > header && !isTypeLike(fn, index) && !/^end_|_end$/.test(child.type) && child.text !== child.type)
		.filter(statement => !statement.type.includes('comment'));
}

export function firstLineText(node: TreeSitter.Node): string {
	return node.text.split('\n')[0].slice(0, 40);
}

export function collectIdentifiers(node: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const identifiers: TreeSitter.Node[] = [];
	if (table.identifiers.includes(node.type)) {
		identifiers.push(node);
	}
	for (const child of namedChildren(node)) {
		identifiers.push(...collectIdentifiers(child, table));
	}
	return identifiers;
}

// Node types that only say what kind of thing a name is: its type, modifiers or keywords.
const TYPE_LIKE = /(^|_)(type|basetype|modifier|modifiers|keyword|kind|annotation|attribute)(_|$)/;

/** Whether the named child at `index` is a type or modifier beside a name, not the name. */
export function isTypeLike(node: TreeSitter.Node, index: number): boolean {
	const child = node.namedChild(index);
	return node.fieldNameForNamedChild(index) === 'type' || (child !== null && TYPE_LIKE.test(child.type));
}

/** The first named child that holds a variable name, skipping types and modifiers: x in `x: Double` and in `double x`. */
export function firstNamingChild(node: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | undefined {
	return namedChildren(node).find((child, index) => !isTypeLike(node, index) && collectIdentifiers(child, table).length > 0);
}

/**
 * Whether a node defines a function: a function node type, or a write whose own children are parameters
 * (OCaml's let mix m input = ..., Jsonnet's mix(input, gain) = ..., TLA+'s Mix(input, gain) == ...)
 * or whose left side names more than the function (Elm's mix input gain = ...).
 */
export function isFunction(node: TreeSitter.Node, table: LanguageTable): boolean {
	if (table.functions.includes(node.type)) {
		return true;
	}
	if (!table.writes.some(write => write.type === node.type)) {
		return false;
	}
	const left = equationLeft(node);
	return (left !== undefined && collectIdentifiers(left, table).length > 1) || namedChildren(node).some((child, index) =>
		isParameterField(node.fieldNameForNamedChild(index)) || table.parameterLists.includes(child.type) || table.parameterTypes?.includes(child.type) === true);
}

/** An equation's left side, which holds the name and then the parameters: Agda's lhs, Elm's function_declaration_left. */
export function equationLeft(node: TreeSitter.Node): TreeSitter.Node | undefined {
	return node.childForFieldName('lhs') ?? namedChildren(node).find(child => /(^|_)(lhs|left)$/.test(child.type));
}

/** Whether a field holds one parameter (JavaScript's x => x, Unison's mix input gain). */
export function isParameterField(field: string | null): boolean {
	return field === 'parameter' || field === 'param';
}

export function forEachNode(node: TreeSitter.Node, table: LanguageTable, visit: (node: TreeSitter.Node) => void): void {
	visit(node);
	for (const child of namedChildren(node)) {
		if (isFunction(child, table)) {
			continue;
		}
		forEachNode(child, table, visit);
	}
}

export function pushUnique(names: string[], name: string): void {
	if (!names.includes(name)) {
		names.push(name);
	}
}

export function namedChildren(node: TreeSitter.Node): TreeSitter.Node[] {
	return node.namedChildren.filter((child): child is TreeSitter.Node => child !== null);
}
