/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { LanguageTable } from '../languages.js';
import { functionName } from './names.js';
import { collectIdentifiers, formArguments, formRole, isFunction, namedChildren } from './tree.js';
import { collectOwnWriteNames, nodeWriteTargets } from './writes.js';

/**
 * The binding form a statement is, or wraps through single children when it gives an expression
 * (Dhall's expression > let_expression, Nickel's term > uni_term > let_expr; not Haskell's do-let > local_binds).
 */
export function bindingForm(statement: TreeSitter.Node, table: LanguageTable): { form: TreeSitter.Node; parts: BindingParts } | undefined {
	const isBinding = (node: TreeSitter.Node) => table.bindings?.includes(node.type) || formRole(node, table) === 'binding';
	if (isBinding(statement)) {
		const parts = bindingParts(statement, table);
		return parts && { form: statement, parts };
	}
	let only = statement.namedChildCount === 1 ? statement.namedChild(0) : null;
	while (only && !isBinding(only) && only.namedChildCount === 1) {
		only = only.namedChild(0);
	}
	const parts = only && isBinding(only) ? bindingParts(only, table) : undefined;
	return only && parts?.body ? { form: only, parts } : undefined;
}

/**
 * A binding form's definitions, and the expression it gives (the in of let ... in; none for a where).
 * Undefined when it holds no definition node: then it is one declaration (MoonBit's let x = v), read as a write.
 */
function bindingParts(form: TreeSitter.Node, table: LanguageTable): BindingParts | undefined {
	if (formRole(form, table) === 'binding') {
		return formBindingParts(form, table);
	}
	// A named function or a write that is not itself a binding form; a lambda value (let f = fn(x) ...) defines nothing.
	const isDefinition = (node: TreeSitter.Node) => isFunction(node, table)
		? functionName(node, table) !== '(anonymous)'
		: !table.bindings?.includes(node.type) && table.writes.some(write => write.type === node.type);
	// A form's head (Fennel's call: let) is not a definition.
	const children = namedChildren(form).filter((child, index) => !child.type.includes('comment') && form.fieldNameForNamedChild(index) !== 'call');
	// A list of definitions (Nix's binding_set) holds the bindings.
	const isDefinitionList = (node: TreeSitter.Node) => namedChildren(node).length > 0 && namedChildren(node).every(isDefinition);
	// The body is the last child, or the first when the definitions come last (Faust's `f(y) with { y = ...; }`).
	const last = children[children.length - 1];
	const bodyCandidate = children.length > 1 && isDefinitionList(last) ? children[0] : last;
	const body = form.childForFieldName('body') ?? (children.length > 1 && !isDefinition(bodyCandidate) ? bodyCandidate : undefined);
	const bindings = children.filter(child => child.id !== body?.id).flatMap(child => isDefinitionList(child) ? namedChildren(child) : [child]);
	if (bindings.some(isDefinition)) {
		return { bindings, body: body && [body] };
	}
	// A let that is itself the write, with its target, its value and the expression after it (Pkl's let (sum = v) body).
	const isWrite = table.writes.some(write => write.type === form.type);
	if (!isWrite || !body || children.length < 3) {
		return undefined;
	}
	// Its value is the inner graph; the target is not a statement.
	const targets = new Set(nodeWriteTargets(form, table).map(target => target.id));
	const values = bindings.filter(child => !targets.has(child.id));
	return { bindings: values, body: [body], outputs: [{ value: values[values.length - 1], names: collectOwnWriteNames(form, table) }] };
}

/** A binding form (let [sum v f w] body...), (let ((sum v) (f w)) body...): each name, then its value; the forms after them are its body. */
function formBindingParts(form: TreeSitter.Node, table: LanguageTable): BindingParts | undefined {
	const [list, ...body] = formArguments(form, table);
	const items = list ? namedChildren(list) : [];
	// Pairs are lists of their own (Scheme), or follow each other in one vector (Clojure).
	const pairs = items.every(item => table.forms?.lists.includes(item.type)) ? items.map(item => namedChildren(item)) : items.flatMap((_item, index) => index % 2 === 0 ? [items.slice(index, index + 2)] : []);
	const outputs = pairs.filter(pair => pair.length === 2).map(([name, value]) => ({ value, names: collectIdentifiers(name, table).map(identifier => identifier.text) }));
	return outputs.length > 0 ? { bindings: outputs.map(output => output.value), body, outputs } : undefined;
}

/** A binding form's definitions, the expressions it gives, and, when the definitions are only values, the names each value gives. */
export interface BindingParts {
	bindings: TreeSitter.Node[];
	body?: TreeSitter.Node[];
	outputs?: { value: TreeSitter.Node; names: string[] }[];
}
