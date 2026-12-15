/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { LanguageTable } from '../languages.js';
import { collectIdentifiers, equationLeft, firstNamingChild, formFunction, functionBody, isFunction, isParameterField, isTypeLike, namedChildren, pushUnique } from './tree.js';

export function findParameterList(fn: TreeSitter.Node, body: TreeSitter.Node | null, table: LanguageTable): TreeSitter.Node | undefined {
	const form = formFunction(fn, table);
	if (form) {
		return form.header;
	}
	const named = fn.childForFieldName('parameters');
	if (named && table.parameterLists.includes(named.type)) {
		return named;
	}
	// Common Lisp's defun_header > lambda_list: a field that is always a parameter list.
	const lambdaList = namedChildren(fn).find(child => child.id !== body?.id && !isFunction(child, table) && child.childForFieldName('lambda_list'))?.childForFieldName('lambda_list') ?? fn.childForFieldName('lambda_list');
	if (lambdaList) {
		return lambdaList;
	}
	let result: TreeSitter.Node | undefined;
	const visit = (node: TreeSitter.Node): void => {
		for (const child of namedChildren(node)) {
			// A function deeper in (Idris's lambda in sum = foldl (\acc, s => ...)) has its own parameters; a direct child is a header (Pascal's declProc).
			if (result || child.id === body?.id || (node.id !== fn.id && table.functions.includes(child.type))) {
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
	const signature = result ? undefined : signatureBeside(fn);
	if (signature) {
		visit(signature);
	}
	return result;
}

/** The signature written beside a body that holds no parameters (Dart's method_signature before its function_body). */
function signatureBeside(fn: TreeSitter.Node): TreeSitter.Node | undefined {
	const previous = fn.previousNamedSibling;
	return previous && /(^|_)signature$/.test(previous.type) ? previous : undefined;
}

export function collectParameterNames(parameterList: TreeSitter.Node, table: LanguageTable): string[] {
	const form = parameterList.parent ? formFunction(parameterList.parent, table) : undefined;
	if (form?.header.id === parameterList.id) {
		return form.parameters.map(parameter => collectIdentifiers(parameter, table)[0].text);
	}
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
	return nodes.length > 0 ? nodes.flatMap(parameter => parameterNames(parameter, table)) : flaggedParameters(fn, table) ?? collectPositionalParameters(fn, body, table);
}

/** The words after a parameter flag in a function's header, up to the next option: function mix --argument-names input gain. */
function flaggedParameters(fn: TreeSitter.Node, table: LanguageTable): string[] | undefined {
	const children = namedChildren(fn);
	const flag = children.findIndex(child => table.parameterFlags?.includes(child.text));
	if (flag < 0) {
		return undefined;
	}
	const after = children.slice(flag + 1);
	const end = after.findIndex(child => child.namedChildCount > 0 || child.text.startsWith('-'));
	return after.slice(0, end < 0 ? after.length : end).map(child => child.text);
}

/** The nodes that hold a function's parameters when it has no parameter list: parameter nodes outside its body, else an equation's left side. */
export function looseParameterNodes(fn: TreeSitter.Node, body: TreeSitter.Node | null, table: LanguageTable): TreeSitter.Node[] {
	const own: TreeSitter.Node[] = [];
	// In the function or its signature (Clarity's function_signature > function_parameter); a name that has a parameter's node type is no parameter (TLA+'s identifier).
	const visit = (node: TreeSitter.Node): void => namedChildren(node).forEach((child, index) => {
		if (isParameterField(node.fieldNameForNamedChild(index)) || (table.parameterTypes?.includes(child.type) && node.fieldNameForNamedChild(index) !== 'name')) {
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
	const form = formFunction(fn, table);
	if (form) {
		return form.name ? collectIdentifiers(form.name, table)[0].text : '(anonymous)';
	}
	const name = fn.childForFieldName('name') ?? fn.childForFieldName('identifier') ?? fn.childForFieldName('function_name');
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
	const nameNode = namedChildren(fn).find(child => child.type.endsWith('_name') || FUNCTION_NAME_TYPES.test(child.type));
	const lhs = equationLeft(fn);
	return nameNode?.text ?? (lhs ? collectIdentifiers(lhs, table)[0]?.text : undefined) ?? headerName(fn, table) ?? nameInHeader(fn, table) ?? '(anonymous)';
}

/** The name held by a header child that holds the name or the parameters (Ada's function_specification, Pkl's methodHeader). */
function nameInHeader(fn: TreeSitter.Node, table: LanguageTable): string | undefined {
	const body = functionBody(fn, table);
	const children = namedChildren(fn);
	const parameters = findParameterList(fn, body, table);
	// A lone child wraps the whole definition (Standard ML's fun_dec > fvalbind > fmrule); a header never comes after the parameters.
	const header = children.find(child => child.id !== body?.id && (!parameters || child.startIndex <= parameters.startIndex)
		&& (children.length === 1 || child.childForFieldName('name') !== null || holdsParameters(child, table)
			|| (parameters !== undefined && child.id !== parameters.id && child.startIndex <= parameters.startIndex && parameters.endIndex <= child.endIndex))
		&& !table.parameterLists.includes(child.type) && !table.parameterTypes?.includes(child.type)) ?? signatureBeside(fn);
	// Else the identifier a first child leads to through single children (Eiffel's new_feature > extended_feature_name > identifier).
	let first: TreeSitter.Node | undefined = !header && parameters && children[0].endIndex <= parameters.startIndex ? children[0] : undefined;
	while (first && !table.identifiers.includes(first.type)) {
		first = first.namedChildCount === 1 ? namedChildren(first)[0] : undefined;
	}
	const name = first?.text ?? (header && functionName(header, table));
	return name === '(anonymous)' ? undefined : name;
}

/**
 * The name of the function a graph shows: its own, else the name a definition around it gives it
 * (Odin's mix :: proc, GAP's Mix := function, Nix's mix = m: input: ...), climbing through curried functions.
 */
export function graphName(fn: TreeSitter.Node, table: LanguageTable): string {
	const own = functionName(fn, table);
	let node = fn;
	// Only a value climbs: the last child of what holds it, and the only one when that is a block (Roc's expr_body).
	for (let parent = fn.parent; own === '(anonymous)' && parent && isLastChild(parent, node); node = parent, parent = parent.parent) {
		const name = isFunction(parent, table) ? functionName(parent, table) : '(anonymous)';
		if (name !== '(anonymous)') {
			return name;
		}
		const before = namedChildren(parent).filter(child => child.endIndex <= node.startIndex);
		if (before.length > 0 && DEFINITION_TYPES.test(parent.type)) {
			const named = NAME_FIELDS.map(field => parent.childForFieldName(field)).find(child => child !== null) ?? before.find(child => collectIdentifiers(child, table).length > 0);
			const identifier = named && (table.identifiers.includes(named.type) ? named : collectIdentifiers(named, table)[0]);
			return identifier?.text ?? named?.text ?? own;
		}
		if (table.blocks.includes(parent.type) && parent.namedChildCount > 1) {
			break;
		}
	}
	return own;
}

function isLastChild(parent: TreeSitter.Node, node: TreeSitter.Node): boolean {
	return parent.namedChild(parent.namedChildCount - 1)?.id === node.id;
}

// Node types that give a name to the value they hold: definitions, and entries of a map (Koto's mix: |input, gain|).
const DEFINITION_TYPES = /assign|declaration|definition|binding|bind|decl|_def$|^def|entry|pair/;

// Fields of a definition that hold the name it gives.
const NAME_FIELDS = ['name', 'label', 'key'];

// Node types of a function's own name (MoonBit's function_identifier).
const FUNCTION_NAME_TYPES = /^(function|method|func|fn|proc|procedure|subprogram|routine)_(identifier|id)$/;

/** The last variable name before a function's parameters (Kotlin's fun mix(...)); none for a function without parameters in its header. */
function headerName(fn: TreeSitter.Node, table: LanguageTable): string | undefined {
	const children = namedChildren(fn);
	const parameters = children.findIndex(child => holdsParameters(child, table));
	return children.slice(0, Math.max(parameters, 0)).reverse().find(child => table.identifiers.includes(child.type))?.text;
}

/** Whether a node is, or holds outside a function body, a parameter list or a parameter (VHDL's parameter_list_specification > interface_list). */
function holdsParameters(node: TreeSitter.Node, table: LanguageTable): boolean {
	return table.parameterLists.includes(node.type) || table.parameterTypes?.includes(node.type) === true
		|| (!table.blocks.includes(node.type) && !isFunction(node, table) && namedChildren(node).some(child => holdsParameters(child, table)));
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
	// An array declarator (SNL's input[4]) names its first identifier.
	const arrayName = /(^|_)array(_|$)/.test(innermost.type) ? innermost.namedChild(0) : null;
	if (arrayName && table.identifiers.includes(arrayName.type)) {
		return arrayName.text;
	}
	if (innermost !== node) {
		return innermost.text;
	}
	return undefined;
}
