/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { LanguageTable } from '../languages.js';
import { firstNamingChild, forEachNode, formArguments, formRole, isFunction, isNameNode, nameChildren, namedChildren, pushUnique } from './tree.js';

// Fields that hold a property name on a write target, not a variable that is written.
const PROPERTY_FIELDS = ['property', 'attribute', 'field', 'name', 'member'];

// Node types that hold a property name after an object.
const PROPERTY_TYPES = /(^|_)(navigation_suffix|selector)$/;

// Keywords that name the object a method runs on.
const OBJECT_KEYWORD = /^(this|self|Self|me|Me)$/;

// Node types of a variable that belongs to the object (Ruby's @x and @@x).
const INSTANCE_VARIABLE = /(^|_)(instance|class)_var(iable)?$/;

// Fields that hold the target of a write, most specific first, for write entries that name no field.
const TARGET_FIELDS = ['left', 'lhs', 'target', 'name', 'pattern', 'pat', 'declarator', 'variable', 'variables', 'var_name', 'attrpath'];

/**
 * The targets of a write: the children in the table's field, or else its children of that node type (grammars without fields).
 * An entry without a field takes the node's first target field, else its first named child that holds a variable name.
 */
function writeTargetNodes(node: TreeSitter.Node, { field, last }: LanguageTable['writes'][number], table: LanguageTable): TreeSitter.Node[] {
	if (last) {
		// The target of value => target is the last operand, unless that is itself a write (ChucK's float sum).
		const target = namedChildren(node).at(-1);
		return target && !table.writes.some(write => write.type === target.type) ? [target] : [];
	}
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

/** The names one write node writes itself, not those of the writes inside it. */
export function collectOwnWriteNames(node: TreeSitter.Node, table: LanguageTable): string[] {
	const names: string[] = [];
	for (const target of nodeWriteTargets(node, table)) {
		writeTargetIdentifiers(target, table).forEach(identifier => pushUnique(names, identifier.text));
	}
	return names;
}

export function collectPropertyWriteInlets(statement: TreeSitter.Node, table: LanguageTable): string[] {
	const inlets: string[] = [];
	for (const target of collectWriteTargets(statement, table)) {
		// An instance variable (Ruby's @x) is a property of self: writing it changes the object, as this.x = v does.
		if (!isPropertyTarget(target, table) && !INSTANCE_VARIABLE.test(target.type)) {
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
	// A target that starts with a this or self keyword token (Groovy's this.last) changes that object.
	const first = target.child(0);
	if (first && !first.isNamed && target.childCount > 1 && OBJECT_KEYWORD.test(first.text)) {
		return [first];
	}
	const identifiers = collectTargetIdentifiers(target, table);
	// A form's target can be a plain word (Fish's set sum).
	if (identifiers.length === 0 && formRole(target.parent ?? target, table) && /^[A-Za-z_]\w*$/.test(target.text)) {
		return [target];
	}
	if (!isPropertyTarget(target, table)) {
		return identifiers;
	}
	// A property target writes only the object at the root of the chain; a keyword object (C#'s this) is a bare token.
	const root = target.child(0);
	return identifiers.length === 0 && root && root.childCount === 0 && /^\w+$/.test(root.text) ? [root] : identifiers.slice(0, 1);
}

/**
 * Whether a target's child names a property: a leaf in a property field after the object (not Luau's name: self.last),
 * or a suffix or selector (Kotlin's navigation_suffix .last).
 */
function isPropertyName(target: TreeSitter.Node, index: number): boolean {
	const child = target.namedChild(index);
	const field = target.fieldNameForNamedChild(index);
	// A property follows its object: Move's module_access > member: sum alone is a variable.
	return child !== null && index > 0 && ((field !== null && PROPERTY_FIELDS.includes(field) && child.namedChildCount === 0) || PROPERTY_TYPES.test(child.type));
}

/** A write target that changes a property of an object rather than a set of variables. */
function isPropertyTarget(target: TreeSitter.Node, table: LanguageTable): boolean {
	if (table.identifiers.includes(target.type) || target.type.includes('pattern')) {
		return false;
	}
	return namedChildren(target).some((_child, index) => isPropertyName(target, index));
}

/** Notably identifiers of a write target, skipping property names under a property field. */
function collectTargetIdentifiers(node: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const identifiers: TreeSitter.Node[] = [];
	if (table.identifiers.includes(node.type)) {
		identifiers.push(node);
	}
	namedChildren(node).forEach((child, index) => {
		if (isPropertyName(node, index)) {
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
export function nodeWriteTargets(node: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const role = formRole(node, table);
	if (role) {
		// (setq sum v), (define sum v); a form target writes its object: (setf (slot-value mixer 'last) v) writes mixer.
		// Options before the target are not it: Fish's set -l sum 0.
		const target = role === 'write' || role === 'update' || (role === 'function' && !isFunction(node, table)) ? formArguments(node, table).find(argument => !argument.text.startsWith('-')) : undefined;
		const object = target && table.forms?.lists.includes(target.type) ? formArguments(target, table)[0] : target;
		return object ? [object] : [];
	}
	const writes = table.writes.filter(write => write.type === node.type);
	if (writes.length > 0) {
		return writes.flatMap(write => writeTargetNodes(node, write, table));
	}
	const operands = namedChildren(node).filter((_child, index) => node.fieldNameForNamedChild(index) !== 'operator');
	const operator = node.childForFieldName('operator') ?? node.children.find(child => child !== null && !child.isNamed && child.startIndex >= operands[0]?.endIndex);
	// A tested = compares (Pascal's if X = 1 then), it does not write.
	const tested = operator?.text === '=' && node.parent?.childForFieldName('condition')?.id === node.id;
	// A statement can list its parts flat, with no node for the operation (FunC's sum += input.at(i) * gain): the operator then sits right after the target.
	const fitsOperands = operands.length === 2 || (operands.length > 2 && STATEMENT_TYPE.test(node.type) && operator && operands[1].startIndex > operator.startIndex);
	return fitsOperands && operator && ASSIGNMENT_OPERATOR.test(operator.text) && !tested ? [operands[0]] : [];
}

export function collectWrittenIdentifiers(node: TreeSitter.Node, table: LanguageTable): Set<number> {
	const written = new Set<number>();
	forEachNode(node, table, current => {
		if (table.readWrites?.includes(current.type) || hasCompoundOperator(current) || formRole(current, table) === 'update') {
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
		if (isNameNode(current, table) && !written.has(current.id) && known.has(current.text)) {
			pushUnique(inlets, current.text);
		}
		for (const child of nameChildren(current)) {
			if (isFunction(child, table) && !intoFunctions) {
				continue;
			}
			visit(child);
		}
	};
	visit(node);
	return inlets;
}

// Node types of one statement, whose parts may sit flat inside it.
const STATEMENT_TYPE = /_statement$/;

// An operator token that writes its left operand (Hack's $x = 1, R's x <- 1, Bash's (( x += 1 ))): =, :=, <-, <<- or a compound one.
const ASSIGNMENT_OPERATOR = /^(=|:=|<-|<<-)$|^[^=:<>!]+=$|^(<<|>>|>>>)=$/;

// An assignment operator that also reads its target: +=, -=, ??=, <<=; not =, := or a comparison.
const COMPOUND_OPERATOR = /^[^=:<>!]+=$|^(<<|>>|>>>)=$/;

/** Whether a write node's own operator token (named or not, with or without a field) is a compound one like +=. */
function hasCompoundOperator(node: TreeSitter.Node): boolean {
	return node.children.some(child => child !== null && (child.childCount === 0 || /operator/.test(child.type)) && COMPOUND_OPERATOR.test(child.text));
}
