/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { LanguageTable } from '../languages.ts';

export function collectStatements(body: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	let statements = table.blocks.includes(body.type) ? namedChildren(body) : [body];
	while (statements.length === 1 && table.bodyWrappers.includes(statements[0].type)) {
		statements = namedChildren(statements[0]);
	}
	return statements.filter(statement => !statement.type.includes('comment') && statement.type !== 'empty_statement');
}

/** The body of a function: its body field, or else its last block child (grammars without a body field). */
export function functionBody(fn: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | null {
	return fn.childForFieldName(table.body ?? 'body') ?? namedChildren(fn).reverse().find(child => table.blocks.includes(child.type)) ?? null;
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

export function forEachNode(node: TreeSitter.Node, table: LanguageTable, visit: (node: TreeSitter.Node) => void): void {
	visit(node);
	for (const child of namedChildren(node)) {
		if (table.functions.includes(child.type)) {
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
