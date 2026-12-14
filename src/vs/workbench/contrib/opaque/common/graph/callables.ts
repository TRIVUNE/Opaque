/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import { readImports } from './imports.js';
import type { LanguageTable } from './languages.js';
import { graphName } from './reader/names.js';
import { isFunction, namedChildren } from './reader/tree.js';

/** Where a callable name was found. */
export interface Callable {
	name: string;
	from: 'file' | 'import';
}

/**
 * The names a new call line can use that Tree-sitter alone shows, so every language has some: the functions the file
 * defines (also inside other functions), then the names it imports (not those imported only as types). Each name once,
 * in source order.
 */
export function callableNames(root: TreeSitter.Node, table: LanguageTable): Callable[] {
	const found = new Map<string, Callable>();
	const add = (name: string, from: Callable['from']): void => {
		if (name && !found.has(name)) {
			found.set(name, { name, from });
		}
	};
	const visit = (node: TreeSitter.Node): void => {
		if (isFunction(node, table)) {
			const name = graphName(node, table);
			if (name !== '(anonymous)') {
				add(name, 'file');
			}
		}
		for (const child of namedChildren(node)) {
			visit(child);
		}
	};
	visit(root);
	for (const reference of readImports(root, table)) {
		for (const imported of reference.names) {
			if (!imported.typeOnly) {
				add(imported.local, 'import');
			}
		}
	}
	return [...found.values()];
}

/** A new line that calls `name` with `value`: `(f v)` in a Lisp-like language, else `f(v)`, ending with `;` when the neighbouring statement does. */
export function callLine(name: string, value: string, neighbour: string, lisp = false): string {
	return lisp ? `(${name} ${value})` : `${name}(${value})${neighbour.trimEnd().endsWith(';') ? ';' : ''}`;
}
