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

/** How a language writes a call: `f(v)`, a Lisp list `(f v)`, or a shell command `f $v`. */
export type CallStyle = 'brackets' | 'list' | 'command';

export function callStyle(table: LanguageTable): CallStyle {
	if (table.forms?.heads.lambda === 'lambda' && table.calls.includes(table.forms.lists[0])) {
		return 'list';
	}
	return table.calls.includes('command') || table.forms?.lists.includes('command') ? 'command' : 'brackets';
}

/** A new line that calls `name` with `value`, in the language's call style; the bracket style ends with `;` when the neighbouring statement does. */
export function callLine(name: string, value: string, neighbour: string, style: CallStyle = 'brackets'): string {
	if (style === 'list') {
		return value ? `(${name} ${value})` : `(${name})`;
	}
	return style === 'command' ? `${name} $${value}` : `${name}(${value})${neighbour.trimEnd().endsWith(';') ? ';' : ''}`;
}
