/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { FormRole, LanguageTable } from '../languages.js';

export function collectStatements(body: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	// The root of a file has no parent: its children are statements, whatever its type (Python's module).
	let statements = table.blocks.includes(body.type) || !body.parent ? namedChildren(body) : [body];
	// A body that holds only its statement list (Kotlin's function_body > statements) is that list.
	while (statements.length === 1 && (table.bodyWrappers.includes(statements[0].type) || table.blocks.includes(statements[0].type))) {
		statements = namedChildren(statements[0]);
	}
	// A wrapper among other statements holds statements too (Eiffel's local_declarations beside feature_body).
	return statements.flatMap(statement => table.bodyWrappers.includes(statement.type) ? collectStatements(statement, table) : [statement])
		.filter(statement => !statement.type.includes('comment') && statement.type !== 'empty_statement' && !isKeywordLeaf(statement, table));
}

/**
 * Whether a named leaf is only a keyword or punctuation: Eiffel's routine_mark do, Pascal's kEnd end,
 * D's return in a return_statement, a ; in GAP, an operator token like Pascal's kAssign :=.
 */
export function isKeywordLeaf(node: TreeSitter.Node, table: LanguageTable): boolean {
	if (node.namedChildCount > 0 || table.identifiers.includes(node.type)) {
		return false;
	}
	const type = node.type.toLowerCase().replace(/[^a-z]/g, '');
	return !/\w/.test(node.text) || /(^|_)(mark|keyword|operator)$/.test(node.type) || (/^\w+$/.test(node.text) && type.endsWith(node.text.toLowerCase()));
}

/** The body of a function: its body field, or else its last block child (grammars without a body field). */
export function functionBody(fn: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | null {
	return fn.childForFieldName(table.body ?? 'body') ?? namedChildren(fn).reverse().find(child => table.blocks.includes(child.type)) ?? null;
}

/**
 * The statements of a function without a body node (Fortran, FreeBASIC, a lambda whose body is one expression):
 * its named children after the child that holds its parameters, else after its name, without types and end markers.
 */
export function headerlessStatements(fn: TreeSitter.Node, parameters: TreeSitter.Node[], table: LanguageTable): TreeSitter.Node[] {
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
		// An option of the header (Fish's --argument-names input gain) is not a statement either.
		.filter((child, index) => index > header && !isTypeLike(fn, index) && fn.fieldNameForNamedChild(index) !== 'option' && !/^end_|_end$/.test(child.type) && child.text !== child.type && !isKeywordLeaf(child, table))
		.filter(statement => !statement.type.includes('comment'));
}

export function firstLineText(node: TreeSitter.Node): string {
	return node.text.split('\n')[0].slice(0, 40);
}

/** The first line as a box label: a cut line ends in '…', which `boxKey` leaves out of its key. */
export function labelText(node: TreeSitter.Node): string {
	const line = node.text.split('\n')[0];
	return line.length > 40 ? `${line.slice(0, 40)}…` : line;
}

/** The longest text a box shows on its line. */
const MAX_TEXT = 72;

/**
 * What a box shows beyond its short label: the first line of `node` (cut at 72 characters with '…') as `text`,
 * and the whole line as `full` when it was cut (the tooltip). Each is left out when it adds nothing to the label.
 */
export function boxText(node: TreeSitter.Node, label: string): { text?: string; full?: string } {
	const line = node.text.split('\n')[0];
	const cut = line.length > MAX_TEXT;
	const text = cut ? `${line.slice(0, MAX_TEXT - 1)}…` : line;
	return {
		...(text !== label ? { text } : {}),
		...(cut ? { full: line } : {}),
	};
}

export function collectIdentifiers(node: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const identifiers: TreeSitter.Node[] = [];
	if (isNameNode(node, table)) {
		identifiers.push(node);
	}
	for (const child of nameChildren(node)) {
		identifiers.push(...collectIdentifiers(child, table));
	}
	return identifiers;
}

/** Whether a node holds a variable's name: a node type the table lists, or `this` written as a keyword. */
export function isNameNode(node: TreeSitter.Node, table: LanguageTable): boolean {
	return table.identifiers.includes(node.type) || isThisKeyword(node);
}

/** The children that can hold a name: the named ones, and `this` written as a keyword. */
export function nameChildren(node: TreeSitter.Node): TreeSitter.Node[] {
	return node.children.filter((child): child is TreeSitter.Node => child !== null && (child.isNamed || isThisKeyword(child)));
}

/** C# writes `this` as a keyword, not a named node; in a modifier or `: this(…)` it is not the object. */
function isThisKeyword(node: TreeSitter.Node): boolean {
	return node.type === 'this' && !node.isNamed && node.parent?.type !== 'modifier' && node.parent?.type !== 'constructor_initializer';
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
// Asking a node for its `type` children walks all its children, so a file with thousands of functions would walk the root once per function: read them once per node and tree.
const typeFieldCache = new WeakMap<TreeSitter.Tree, Map<number, Set<number>>>();

function typeFieldChildren(parent: TreeSitter.Node): Set<number> {
	let byNode = typeFieldCache.get(parent.tree);
	if (!byNode) {
		byNode = new Map();
		typeFieldCache.set(parent.tree, byNode);
	}
	let ids = byNode.get(parent.id);
	if (!ids) {
		ids = new Set(parent.childrenForFieldName('type').flatMap(typeNode => typeNode ? [typeNode.id] : []));
		byNode.set(parent.id, ids);
	}
	return ids;
}

/** Whether `node` lies in a `type` field: a function type there (Haskell's mix :: [Double] -> Double) is not a function. */
function isInTypeField(node: TreeSitter.Node): boolean {
	for (let child = node, parent = node.parent; parent; child = parent, parent = parent.parent) {
		if (typeFieldChildren(parent).has(child.id)) {
			return true;
		}
	}
	return false;
}

export function isFunction(node: TreeSitter.Node, table: LanguageTable): boolean {
	if (formRole(node, table)) {
		return formFunction(node, table) !== undefined;
	}
	if (table.functions.includes(node.type)) {
		if (isInTypeField(node)) {
			return false;
		}
		// A node type that is a function and a block is a block in a body field (Groovy's closure after a method header).
		return !(table.blocks.includes(node.type) && node.parent?.childForFieldName('body')?.id === node.id);
	}
	// A write of its last operand (ChucK's value => target) does not name a function first.
	if (!table.writes.some(write => write.type === node.type && !write.last)) {
		return false;
	}
	const left = equationLeft(node);
	// The first child is the name, even when it has a parameter's node type (Dhall's let_binding > label).
	return (left !== undefined && collectIdentifiers(left, table).length > 1) || namedChildren(node).some((child, index) => index > 0
		&& (isParameterField(node.fieldNameForNamedChild(index)) || table.parameterLists.includes(child.type) || table.parameterTypes?.includes(child.type) === true));
}

/** An equation's left side, which holds the name and then the parameters: Agda's lhs, Elm's function_declaration_left. */
export function equationLeft(node: TreeSitter.Node): TreeSitter.Node | undefined {
	return node.childForFieldName('lhs') ?? namedChildren(node).find(child => /(^|_)(lhs|left)$/.test(child.type));
}

/** Whether a field holds one parameter (JavaScript's x => x, Unison's mix input gain). */
export function isParameterField(field: string | null): boolean {
	return field !== null && PARAMETER_FIELDS.includes(field);
}

// Fields that hold one parameter: Nix's universal (x: ...), Nickel's pats.
const PARAMETER_FIELDS = ['parameter', 'param', 'universal', 'pats'];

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

/** The role of a Lisp-like form, by its head symbol; undefined for any other node. */
export function formRole(node: TreeSitter.Node, table: LanguageTable): FormRole | undefined {
	const head = formHead(node, table);
	return head && Object.hasOwn(table.forms?.heads ?? {}, head.text) ? table.forms?.heads[head.text] : undefined;
}

/** The head of a form: its first child after the bracket, named or a keyword token (Emacs Lisp's special_form (let ...)). */
export function formHead(node: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | undefined {
	return table.forms?.lists.includes(node.type) ? node.children.find(child => child !== null && !/^[([{]$/.test(child.text)) ?? undefined : undefined;
}

/** The named children of a form after its head. */
export function formArguments(node: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const head = formHead(node, table);
	return namedChildren(node).filter(child => child.id !== head?.id);
}

/** The parts of a function form: (head [name] params body...), or Scheme's (head (name params...) body...). */
interface FormFunction {
	name?: TreeSitter.Node;
	header: TreeSitter.Node;
	parameters: TreeSitter.Node[];
	statements: TreeSitter.Node[];
}

/**
 * The parts of a function form; undefined when it has no parameters after its head and name, so it defines a value
 * (Scheme's (define sum ...)). A function names itself before its parameters (Clojure's (defn mix [...] ...)) or first
 * in them (Scheme's (define (mix input gain) ...)); a lambda's name, if any, comes before its parameters.
 */
export function formFunction(form: TreeSitter.Node, table: LanguageTable): FormFunction | undefined {
	const role = formRole(form, table);
	if (role !== 'function' && role !== 'lambda') {
		return undefined;
	}
	const children = formArguments(form, table);
	// A name has no brackets: a one-name vector [x] is a parameter list.
	const isName = (node: TreeSitter.Node) => node.childCount <= 1 && collectIdentifiers(node, table).length === 1;
	const named = children[0] !== undefined && isName(children[0]);
	const header = children[named ? 1 : 0];
	// After a name, the parameters are a vector, never a list: (define x (foo bar)) defines a value.
	if (!header || isName(header) || !namedChildren(header).every(isName) || (named && table.forms?.lists.includes(header.type))) {
		return undefined;
	}
	const inHeader = namedChildren(header);
	const nameInHeader = role === 'function' && !named;
	if (nameInHeader && inHeader.length === 0) {
		return undefined;
	}
	return {
		name: named ? children[0] : nameInHeader ? inHeader[0] : undefined,
		header,
		parameters: nameInHeader ? inHeader.slice(1) : inHeader,
		statements: children.slice(children.indexOf(header) + 1),
	};
}
