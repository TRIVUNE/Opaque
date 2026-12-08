/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { LanguageTable } from '../languages.ts';
import { namedChildren, pushUnique } from './tree.ts';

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
	for (const parameter of namedChildren(parameterList)) {
		for (const name of parameterNames(parameter, table)) {
			names.push(name);
		}
	}
	return names;
}

export function collectPositionalParameters(fn: TreeSitter.Node, body: TreeSitter.Node | null, table: LanguageTable): string[] {
	if (!table.positionalParameters || !body) {
		return [];
	}
	const pattern = new RegExp(table.positionalParameters);
	const names: string[] = [];
	const visit = (node: TreeSitter.Node): void => {
		if (node.id !== fn.id && table.functions.includes(node.type)) {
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
			const name = declaratorName(candidate, table);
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
		const last = children[children.length - 1];
		if (last) {
			const name = declaratorName(last, table);
			if (name) {
				return [name];
			}
		}
	}
	return [];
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
	return nameNode?.text ?? '(anonymous)';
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
