/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { LanguageTable } from './languages.js';
import { namedChildren } from './reader/tree.js';

/** An import in a source file: the module it names, and the span of the import node in the source. */
export interface ImportRef {
	module: string; // the module text, without quotes or angle brackets
	start: number;  // the import node's start index in the source
	end: number;    // the import node's end index in the source
}

/** The quote or bracket pairs that can wrap a module's text. */
const WRAPPERS: [string, string][] = [['"', '"'], ['\'', '\''], ['`', '`'], ['<', '>']];

/**
 * Reads the imports of a parsed file, in source order. The walk does not enter an import, since an outer import holds inner ones.
 * Returns none when the table names no import node types.
 */
export function readImports(root: TreeSitter.Node, table: LanguageTable): ImportRef[] {
	if (!table.imports) {
		return [];
	}
	const imports: ImportRef[] = [];
	const visit = (node: TreeSitter.Node): void => {
		const rule = table.imports?.find(entry => entry.type === node.type);
		if (!rule) {
			namedChildren(node).forEach(visit);
			return;
		}
		for (const module of importModules(node, rule.field)) {
			imports.push({ module, start: node.startIndex, end: node.endIndex });
		}
	};
	visit(root);
	return imports;
}

/** The modules one import names: one per child of its field, else the module node that has no field. */
function importModules(node: TreeSitter.Node, field: string | undefined): string[] {
	const parts = field === undefined ? [firstModuleNode(node)] : node.childrenForFieldName(field);
	const modules: string[] = [];
	for (const part of parts) {
		// An aliased import (Python's `import a as b`) names its module in its name field.
		const named = part?.type.includes('alias') ? part.childForFieldName('name') ?? part : part;
		const module = named ? moduleText(named.text) : '';
		if (module !== '') {
			modules.push(module);
		}
	}
	return modules;
}

/** The node that names an import without a field: its first string, else its first child that is a name. */
function firstModuleNode(node: TreeSitter.Node): TreeSitter.Node | undefined {
	return firstStringNode(node) ?? namedChildren(node).find(child => child.type.includes('identifier') || child.type.includes('name'));
}

/** The first named descendant, in source order, whose type contains 'string'. */
function firstStringNode(node: TreeSitter.Node): TreeSitter.Node | undefined {
	for (const child of namedChildren(node)) {
		if (child.type.includes('string')) {
			return child;
		}
		const inside = firstStringNode(child);
		if (inside) {
			return inside;
		}
	}
	return undefined;
}

/** The module text with the trimmed text's one pair of quotes or angle brackets removed: "./a" is ./a, <stdio.h> is stdio.h. */
function moduleText(text: string): string {
	const trimmed = text.trim();
	const wrapper = WRAPPERS.find(([open, close]) => trimmed.length >= 2 && trimmed.startsWith(open) && trimmed.endsWith(close));
	return wrapper ? trimmed.slice(1, -1) : trimmed;
}
