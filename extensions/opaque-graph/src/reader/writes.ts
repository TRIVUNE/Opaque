/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { LanguageTable } from '../languages.ts';
import { forEachNode, namedChildren, pushUnique } from './tree.ts';

// Fields that hold a property name on a write target, not a variable that is written.
const PROPERTY_FIELDS = ['property', 'attribute', 'field', 'name'];

/** The targets of a write: the children in the table's field, or else its children of that node type (grammars without fields). */
function writeTargetNodes(node: TreeSitter.Node, field: string): TreeSitter.Node[] {
	const targets = node.childrenForFieldName(field).filter((child): child is TreeSitter.Node => child !== null);
	return targets.length > 0 ? targets : namedChildren(node).filter(child => child.type === field);
}

export function collectOutlets(statement: TreeSitter.Node, table: LanguageTable): string[] {
	const outlets: string[] = [];
	for (const target of collectWriteTargets(statement, table)) {
		writeTargetIdentifiers(target, table).forEach(identifier => pushUnique(outlets, identifier.text));
	}
	return outlets;
}

export function collectPropertyWriteInlets(statement: TreeSitter.Node, table: LanguageTable): string[] {
	const inlets: string[] = [];
	for (const target of collectWriteTargets(statement, table)) {
		if (!isPropertyTarget(target, table)) {
			continue;
		}
		const root = collectTargetIdentifiers(target, table)[0];
		if (root) {
			pushUnique(inlets, root.text);
		}
	}
	return inlets;
}

function writeTargetIdentifiers(target: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const identifiers = collectTargetIdentifiers(target, table);
	if (!isPropertyTarget(target, table)) {
		return identifiers;
	}
	// A property target writes only the object at the root of the chain; a keyword object (C#'s this) is a bare token.
	const root = target.child(0);
	return identifiers.length === 0 && root && root.childCount === 0 && /^\w+$/.test(root.text) ? [root] : identifiers.slice(0, 1);
}

/** A write target that changes a property of an object rather than a set of variables. */
function isPropertyTarget(target: TreeSitter.Node, table: LanguageTable): boolean {
	if (table.identifiers.includes(target.type) || target.type.includes('pattern')) {
		return false;
	}
	return namedChildren(target).some((_child, index) => {
		const field = target.fieldNameForNamedChild(index);
		return field !== null && PROPERTY_FIELDS.includes(field);
	});
}

/** Notably identifiers of a write target, skipping property names under a property field. */
function collectTargetIdentifiers(node: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const identifiers: TreeSitter.Node[] = [];
	if (table.identifiers.includes(node.type)) {
		identifiers.push(node);
	}
	namedChildren(node).forEach((child, index) => {
		const field = node.fieldNameForNamedChild(index);
		if (field !== null && PROPERTY_FIELDS.includes(field)) {
			return;
		}
		identifiers.push(...collectTargetIdentifiers(child, table));
	});
	return identifiers;
}

export function collectWriteTargets(statement: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const targets: TreeSitter.Node[] = [];
	forEachNode(statement, table, node => {
		for (const write of table.writes) {
			if (node.type !== write.type) {
				continue;
			}
			targets.push(...writeTargetNodes(node, write.field));
		}
	});
	return targets;
}

function collectWrittenIdentifiers(node: TreeSitter.Node, table: LanguageTable): Set<number> {
	const written = new Set<number>();
	forEachNode(node, table, current => {
		const writes = table.writes.filter(entry => entry.type === current.type);
		if (writes.length === 0) {
			return;
		}
		if (table.readWrites?.includes(current.type) || hasCompoundOperator(current)) {
			return;
		}
		for (const write of writes) {
			for (const target of writeTargetNodes(current, write.field)) {
				writeTargetIdentifiers(target, table).forEach(child => written.add(child.id));
			}
		}
	});
	return written;
}

export function collectReadInlets(node: TreeSitter.Node, table: LanguageTable, known: Set<string>, skip: (node: TreeSitter.Node) => boolean): string[] {
	const written = collectWrittenIdentifiers(node, table);
	const inlets: string[] = [];
	const visit = (current: TreeSitter.Node): void => {
		if (skip(current)) {
			return;
		}
		if (table.identifiers.includes(current.type) && !written.has(current.id) && known.has(current.text)) {
			pushUnique(inlets, current.text);
		}
		for (const child of namedChildren(current)) {
			if (table.functions.includes(child.type)) {
				continue;
			}
			visit(child);
		}
	};
	visit(node);
	return inlets;
}

// An assignment operator that also reads its target: +=, -=, ??=, <<=; not =, := or a comparison.
const COMPOUND_OPERATOR = /^[^=:<>!]+=$|^(<<|>>|>>>)=$/;

/** Whether a write node's own operator token (named or not, with or without a field) is a compound one like +=. */
function hasCompoundOperator(node: TreeSitter.Node): boolean {
	return node.children.some(child => child !== null && (child.childCount === 0 || /operator/.test(child.type)) && COMPOUND_OPERATOR.test(child.text));
}
