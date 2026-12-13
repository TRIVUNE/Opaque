/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { LanguageTable } from './languages.js';
import { namedChildren } from './reader/tree.js';

/** A name an import brings in: as the module exports it, and as this file binds it. */
export interface ImportedName {
	name: string;
	local: string;
	typeOnly?: true; // set when the file uses the local name outside its imports, and only as a type
}

/** Node types of a use of a name that the table does not list as a variable: a type, a package, `{ x }`. */
export const NAME_USES = ['type_identifier', 'package_identifier', 'namespace_identifier', 'shorthand_property_identifier'];

/** Node types that build a value of the type they name: `new Foo()`, Rust's `Foo { }`, Go's `Foo{}`. */
const CONSTRUCTIONS = /creation|new_expression|struct_expression|composite_literal/;

/** Whether a type node is the thing built, not a type written beside it: its type arguments stay types. */
function constructs(node: TreeSitter.Node): boolean {
	let named = node;
	// `new a.Foo<T>()` wraps the name in scoped and generic nodes.
	while (named.parent && /generic|scoped|qualified/.test(named.parent.type) && named.parent.type !== 'type_arguments') {
		named = named.parent;
	}
	const holder = named.parent;
	return !!holder && CONSTRUCTIONS.test(holder.type) && (holder.childForFieldName('type') ?? holder.childForFieldName('name'))?.id === named.id;
}

/** An import in a source file: the module it names, the names it brings in, and the span of the import node in the source. */
export interface ImportRef {
	module: string; // the module text, without quotes or angle brackets
	start: number;  // the import node's start index in the source
	end: number;    // the import node's end index in the source
	names: ImportedName[]; // never empty: an import that names nothing gives the module's last segment
}

/** The quote or bracket pairs that can wrap a module's text. */
const WRAPPERS: [string, string][] = [['"', '"'], ['\'', '\''], ['`', '`'], ['<', '>']];

/** Node types of a name written as a path: only its last segment is bound. */
const QUALIFIED_NAMES = /^(dotted_name|qualified_name|scoped_identifier|scoped_type_identifier)$/;

/** Node types of a leaf that binds a name (Go's package_identifier, Haskell's variable). */
const NAME_LEAVES = /identifier|(^|_)name$|^variable$|^constructor$/;

/** Parts of an import node whose identifiers bind nothing (TypeScript's `with { type: 'json' }`, Rust's `pub(in ...)`). */
const UNBOUND_PARTS = /attribute|modifier|comment|string/;

/**
 * Reads the imports of a parsed file, in source order. Nothing inside an import is read again, since an outer import holds inner ones.
 * The same pass sees every use of a name outside the imports, which marks the imported names used only as types.
 * Returns none when the table names no import node types.
 */
export function readImports(root: TreeSitter.Node, table: LanguageTable): ImportRef[] {
	if (!table.imports) {
		return [];
	}
	const imports: ImportRef[] = [];
	// Whether every use of a name so far is a type; a name with no use has no entry.
	const usedOnlyAsType = new Map<string, boolean>();
	// Tree-sitter finds the nodes of these types itself: a walk of the whole tree from here costs as much as the parse.
	const types = [...new Set([...table.imports.map(entry => entry.type), ...table.identifiers, ...NAME_USES])];
	let importEnd = 0;
	for (const node of root.descendantsOfType(types)) {
		// The nodes come in source order, a parent before its children, so one that starts before the last import ends is inside it.
		if (!node?.isNamed || node.startIndex < importEnd) {
			continue;
		}
		const rule = table.imports.find(entry => entry.type === node.type);
		// A node of an import's type that names no module is not an import (TypeScript's `export function`).
		const modules = rule ? importModules(node, rule.field) : [];
		if (modules.length === 0) {
			if (table.identifiers.includes(node.type) || NAME_USES.includes(node.type)) {
				usedOnlyAsType.set(node.text, node.type === 'type_identifier' && !constructs(node) && (usedOnlyAsType.get(node.text) ?? true));
			}
			continue;
		}
		importEnd = node.endIndex;
		for (const { module, part } of modules) {
			const names = importedNames(node, part, module, modules.map(entry => entry.part), table);
			imports.push({ module, start: node.startIndex, end: node.endIndex, names });
		}
	}
	for (const imported of imports.flatMap(importRef => importRef.names)) {
		if (usedOnlyAsType.get(imported.local)) {
			imported.typeOnly = true;
		}
	}
	return imports;
}

/** The modules one import names, each with its node: one per child of its field, else the module node that has no field. */
function importModules(node: TreeSitter.Node, field: string | undefined): { module: string; part: TreeSitter.Node }[] {
	const parts = field === undefined ? [firstModuleNode(node)] : node.childrenForFieldName(field);
	const modules: { module: string; part: TreeSitter.Node }[] = [];
	for (const part of parts) {
		// An aliased import (Python's `import a as b`) names its module in its name field.
		const named = part?.type.includes('alias') ? part.childForFieldName('name') ?? part : part;
		const module = named ? moduleText(named.text) : '';
		if (part && module !== '') {
			modules.push({ module, part });
		}
	}
	return modules;
}

/**
 * The names one module of an import brings in. An alias on the module itself (`import a.b as c`, Go's `m "x/y"`,
 * Haskell's `as M`) renames the module; listed names win over it.
 */
function importedNames(node: TreeSitter.Node, part: TreeSitter.Node, module: string, moduleNodes: TreeSitter.Node[], table: LanguageTable): ImportedName[] {
	// Go writes a package's alias in the name field, beside the path field that holds the module.
	const nodeAlias = node.childForFieldName('alias') ?? (node.childForFieldName('path') ? node.childForFieldName('name') : null);
	const alias = part.childForFieldName('alias') ?? nodeAlias;
	const skipped = new Set(moduleNodes.map(moduleNode => moduleNode.id));
	if (nodeAlias) {
		skipped.add(nodeAlias.id);
	}
	const names: ImportedName[] = [];
	collectNames(node, skipped, table, lastSegment(module, part), names);
	// A module node can hold names of its own: Rust's `a::{b, c as d}`.
	collectGroupedNames(part, table, names);
	if (names.length > 0) {
		return names.filter((entry, index) => names.findIndex(other => other.local === entry.local) === index);
	}
	const segment = lastSegment(module, part);
	// `_` binds nothing: Go's side-effect import.
	return [{ name: segment, local: alias && alias.text !== '_' ? alias.text : segment }];
}

/** Adds the names written under `node`, without the skipped nodes. `owner` is what Rust's `self` in a group stands for. */
function collectNames(node: TreeSitter.Node, skipped: ReadonlySet<number>, table: LanguageTable, owner: string, names: ImportedName[]): void {
	for (const child of namedChildren(node)) {
		if (skipped.has(child.id) || UNBOUND_PARTS.test(child.type)) {
			continue;
		}
		const alias = child.childForFieldName('alias');
		if (child.childForFieldName('list')) {
			collectGroupedNames(child, table, names);
		} else if (alias) {
			const original = child.childForFieldName('name') ?? child.childForFieldName('path');
			// An aliased module (Python's `import a as b`) is read with its module, not here.
			if (original && !skipped.has(original.id)) {
				names.push({ name: lastSegment(original.text, original), local: alias.text });
			}
		} else if (QUALIFIED_NAMES.test(child.type)) {
			const segment = lastSegment(child.text, child);
			names.push({ name: segment, local: segment });
		} else if (child.text === 'self') {
			names.push({ name: owner, local: owner });
		} else if (child.namedChildCount === 0 && (table.identifiers.includes(child.type) || NAME_LEAVES.test(child.type))) {
			if (child.text !== '_') {
				names.push({ name: child.text, local: child.text });
			}
		} else {
			collectNames(child, skipped, table, owner, names);
		}
	}
}

/** Adds the names of a module written as a group or with an alias; a plain path binds no name of its own. */
function collectGroupedNames(part: TreeSitter.Node, table: LanguageTable, names: ImportedName[]): void {
	const path = part.childForFieldName('path');
	const list = part.childForFieldName('list');
	const alias = part.childForFieldName('alias');
	if (list) {
		collectNames(list, new Set(), table, path ? lastSegment(path.text, path) : '', names);
	} else if (alias && path) {
		names.push({ name: lastSegment(path.text, path), local: alias.text });
	}
}

/** The last segment of a module: of a file path without its extension, else of a dotted or `::` name. */
function lastSegment(module: string, node: TreeSitter.Node): string {
	const text = moduleText(module);
	if (node.type.includes('string') || text.includes('/')) {
		// shortcut: a dot in a path's last part counts as an extension ('./a.service' gives a), upgrade with the language's file endings
		const file = text.split('/').filter(part => part !== '').pop() ?? text;
		return file.replace(/(?<=.)\.\w+$/, '');
	}
	return text.split(/::|\./).filter(part => /[\w$]/.test(part)).pop() ?? text;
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
