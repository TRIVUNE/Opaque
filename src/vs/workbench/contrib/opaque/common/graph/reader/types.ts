/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { LanguageTable } from '../languages.js';
import { collectIdentifiers, isFunction, isTypeLike, namedChildren } from './tree.js';

// A node type that is a written type or type annotation, for a grammar that names no `type` field.
const TYPE_NODE = /(^|_)(type|annotation)$/;

// Words that stand where a type does and leave it to the compiler (C#'s var, C++'s auto).
const INFERRED = /^(var|let|val|auto|const|final)\b[&*]*$/;

/**
 * A written type in one normal form, the same in every language: no leading `:` or `->`, no quotes, no space beside a
 * symbol, one space between words. `: number | undefined` and `number|undefined` are both `number|undefined`.
 */
export function normalType(text: string): string {
	return text
		.trim()
		.replace(/^(:|->)\s*/, '')
		.replace(/^(["'])(.*)\1$/, '$2')
		.replace(/\s*(\W)\s*/g, '$1')
		.replace(/\s+/g, ' ');
}

/**
 * The written type of each variable that a function declares (a parameter, or a local with a type), by name. A type
 * stands beside the names it types: after them (`x: number`, `x, y int`) or before them (`int *a`, `int a`).
 * Nested functions are left out. A name declared again with another type has none.
 */
export function readDeclaredTypes(fn: TreeSitter.Node, table: LanguageTable): Record<string, string> {
	const types: Record<string, string> = {};
	const ambiguous = new Set<string>();
	const declare = (identifier: TreeSitter.Node, type: string) => {
		const name = identifier.text;
		if (name === 'this' || name === 'self' || INFERRED.test(type)) {
			return;
		}
		if (Object.hasOwn(types, name) && types[name] !== type) {
			ambiguous.add(name);
		}
		types[name] = type;
	};
	const visit = (node: TreeSitter.Node) => {
		const children = namedChildren(node);
		// The function's own header holds its return type, which is not a variable.
		const typeIndex = node === fn ? -1 : children.findIndex((_, index) => node.fieldNameForNamedChild(index) === 'type');
		// A cast (`x as T`, `(T)x`) names a type but declares nothing.
		const declares = node !== fn && !node.type.endsWith('expression');
		const index = !declares ? -1 : typeIndex >= 0 ? typeIndex : children.findIndex(child => TYPE_NODE.test(child.type));
		if (index >= 0) {
			const typeText = children[index].text;
			const before = children.slice(0, index).filter((_, i) => !isTypeLike(node, i));
			if (before.length > 0) {
				for (const child of before) {
					const [name] = collectIdentifiers(child, table);
					if (name) {
						declare(name, normalType(typeText));
					}
				}
			} else {
				for (const child of children.slice(index + 1).filter((_, i) => !isTypeLike(node, index + 1 + i))) {
					const [name] = collectIdentifiers(child, table);
					if (name) {
						const extra = child.text.slice(0, name.startIndex - child.startIndex).replace(/\s+/g, '');
						declare(name, normalType(typeText + extra));
					}
				}
			}
		}
		for (const child of children) {
			if (!isFunction(child, table) && !TYPE_NODE.test(child.type)) {
				visit(child);
			}
		}
	};
	visit(fn);
	ambiguous.forEach(name => delete types[name]);
	return types;
}
