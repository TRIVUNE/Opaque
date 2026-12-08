/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { LanguageTable } from '../languages.ts';
import { firstNamingChild, forEachNode, isFunction, namedChildren, pushUnique } from './tree.ts';

// Fields that hold a property name on a write target, not a variable that is written.
const PROPERTY_FIELDS = ['property', 'attribute', 'field', 'name'];

// Fields that hold the target of a write, most specific first, for write entries that name no field.
const TARGET_FIELDS = ['left', 'lhs', 'target', 'name', 'pattern', 'pat', 'declarator', 'variable', 'var_name', 'attrpath'];

/**
 * The targets of a write: the children in the table's field, or else its children of that node type (grammars without fields).
 * An entry without a field takes the node's first target field, else its first named child that holds a variable name.
 */
function writeTargetNodes(node: TreeSitter.Node, field: string | undefined, table: LanguageTable): TreeSitter.Node[] {
	if (field === undefined) {
		return guessedTargetNodes(node, table);
	}
	const targets = node.childrenForFieldName(field).filter((child): child is TreeSitter.Node => child !== null);
	return targets.length > 0 ? targets : namedChildren(node).filter(child => child.type === field);
}

/** A target that is itself a write (C's declaration > init_declarator) is read as that write, so its value is not a target. */
function guessedTargetNodes(node: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const isWrite = (child: TreeSitter.Node) => table.writes.some(write => write.type === child.type);
	for (const field of TARGET_FIELDS) {
		const targets = node.childrenForFieldName(field).filter((child): child is TreeSitter.Node => child !== null);
		if (targets.length > 0) {
			return targets.filter(target => !isWrite(target));
		}
	}
	const first = firstNamingChild(node, table);
	return first && !isWrite(first) ? [first] : [];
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
	forEachNode(statement, table, node => targets.push(...nodeWriteTargets(node, table)));
	return targets;
}

/** The targets a node writes: by its table entries, else by an assignment operator between two operands. */
function nodeWriteTargets(node: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const writes = table.writes.filter(write => write.type === node.type);
	if (writes.length > 0) {
		return writes.flatMap(write => writeTargetNodes(node, write.field, table));
	}
	const operands = namedChildren(node).filter((_child, index) => node.fieldNameForNamedChild(index) !== 'operator');
	const operator = node.childForFieldName('operator') ?? node.children.find(child => child !== null && !child.isNamed && child.startIndex >= operands[0]?.endIndex);
	// A tested = compares (Pascal's if X = 1 then), it does not write.
	const tested = operator?.text === '=' && node.parent?.childForFieldName('condition')?.id === node.id;
	return operands.length === 2 && operator && ASSIGNMENT_OPERATOR.test(operator.text) && !tested ? [operands[0]] : [];
}

function collectWrittenIdentifiers(node: TreeSitter.Node, table: LanguageTable): Set<number> {
	const written = new Set<number>();
	forEachNode(node, table, current => {
		if (table.readWrites?.includes(current.type) || hasCompoundOperator(current)) {
			return;
		}
		for (const target of nodeWriteTargets(current, table)) {
			writeTargetIdentifiers(target, table).forEach(child => written.add(child.id));
		}
	});
	return written;
}

/** The known names a node reads, in first-read order; inside nested functions too when `intoFunctions` is set. */
export function collectReadInlets(node: TreeSitter.Node, table: LanguageTable, known: Set<string>, skip: (node: TreeSitter.Node) => boolean, intoFunctions = false): string[] {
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
			if (isFunction(child, table) && !intoFunctions) {
				continue;
			}
			visit(child);
		}
	};
	visit(node);
	return inlets;
}

// An operator token that writes its left operand (Hack's $x = 1, R's x <- 1, Bash's (( x += 1 ))): =, :=, <-, <<- or a compound one.
const ASSIGNMENT_OPERATOR = /^(=|:=|<-|<<-)$|^[^=:<>!]+=$|^(<<|>>|>>>)=$/;

// An assignment operator that also reads its target: +=, -=, ??=, <<=; not =, := or a comparison.
const COMPOUND_OPERATOR = /^[^=:<>!]+=$|^(<<|>>|>>>)=$/;

/** Whether a write node's own operator token (named or not, with or without a field) is a compound one like +=. */
function hasCompoundOperator(node: TreeSitter.Node): boolean {
	return node.children.some(child => child !== null && (child.childCount === 0 || /operator/.test(child.type)) && COMPOUND_OPERATOR.test(child.text));
}
