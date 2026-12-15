/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { Box, ExitKind } from '../graph.js';
import type { LanguageTable } from '../languages.js';
import { collectIdentifiers, collectStatements, formArguments, formRole, isFunction, namedChildren, pushUnique } from './tree.js';
import { callCallee } from './calls.js';
import { collectReadInlets, collectWrittenIdentifiers } from './writes.js';

// Node type names of statements that hold branches, matched generically in every language.
const CONTROL_TYPES = /(^|_)(if|unless|for|foreach|each|while|until|do|loop|repeat|switch|match|case|select|try|begin|conditional|condition)(expr|exp)?(_|$)/; // Koka's ifexpr too

// A conditional value (a ? b : c, Python's b if a else c) is a control box only as a whole statement (OpenSCAD's function body);
// under a return or an expression statement it stays one box, and the return still leaves.
const VALUE_CONDITIONAL_TYPES = /(^|_)(ternary|conditional)(_(expression|expr|exp))?$/;

// Form roles that hold branches.
const CONTROL_ROLES = new Set(['loop', 'when', 'if']);

// Node type names of statements that leave the current place early.
const EXIT_TYPES = /^(return|throw|raise|break|continue|next)(_statement|_expression|expr|_exp)?$/;

// Exit kind for each exit type prefix; raise and next are other languages' spellings.
const EXIT_KINDS: Record<string, ExitKind> = {
	return: 'return',
	throw: 'throw',
	raise: 'throw',
	break: 'break',
	continue: 'continue',
	next: 'continue',
};

// Names of commands and calls that leave the function: return in shells and R, Exit in Pascal.
const EXIT_CALLS = new Set(['return', 'exit']);

// Fields of a branch clause that hold the branch's own variables.
const CLAUSE_VARIABLE_FIELDS = ['parameter', 'pattern', 'name'];

// Node type names of clauses that hold a branch's statements directly, without a block.
const BRANCH_CLAUSE_TYPES = /(^|_)(case|default|when|arm|catch|except|rescue|else|elif)(_|$)|_clause$/;

// Fields that hold a loop's variable names, so those identifiers are not inlets or outlets.
const LOOP_VARIABLE_FIELDS = ['left', 'pattern', 'name', 'binding'];

// Write node types that declare a new variable rather than assign an existing one.
const DECLARATION_TYPES = /(^|_)(declaration|declarator|decl)(_|$)/;

// Fields that hold the expression a control statement tests, not a loop variable binding.
const TESTED_FIELDS = ['condition', 'value', 'iterable'];

// Fields on a branch clause that hold its label, not its statements.
const CLAUSE_LABEL_FIELDS = ['value', 'pattern', 'condition', 'parameter'];

/** The statement and the nodes it wraps one inside the other: Koka's statement > basicexpr > ifexpr. */
function wrapped(statement: TreeSitter.Node): TreeSitter.Node[] {
	const candidates = [statement];
	for (let children = namedChildren(statement); children.length === 1; children = namedChildren(children[0])) {
		candidates.push(children[0]);
	}
	return candidates;
}

export function controlNode(statement: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | undefined {
	const candidates = wrapped(statement);
	for (const candidate of candidates) {
		if (CONTROL_ROLES.has(formRole(candidate, table) ?? '')) {
			return candidate;
		}
		const isValueConditional = VALUE_CONDITIONAL_TYPES.test(candidate.type);
		const isControlType = candidate === statement ? CONTROL_TYPES.test(candidate.type) || isValueConditional : CONTROL_TYPES.test(candidate.type) && !isValueConditional;
		if (isControlType && (containsBranch(candidate, table) || looseStatements(candidate, table).length > 0)) {
			return candidate;
		}
	}
	return undefined;
}

function containsBranch(node: TreeSitter.Node, table: LanguageTable): boolean {
	return namedChildren(node).some((child, index) =>
		!isFunction(child, table)
		&& (table.blocks.includes(child.type) || isBranchClause(child, table) || isStatementBranch(node, index, table) || containsBranch(child, table))
	);
}

/** Statements sitting directly in a control node, with no block and no field (Bash's if ...; then a; b; fi). */
function looseStatements(control: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const children = namedChildren(control);
	// A lone child is a wrapper around the statement (Leo's conditional_statement > branch), not its body.
	if (children.length === 1 || children.some(child => table.blocks.includes(child.type))) {
		return [];
	}
	return children.filter((child, index) => control.fieldNameForNamedChild(index) === null
		&& !BRANCH_CLAUSE_TYPES.test(child.type) && !isFunction(child, table));
}

// Fields of a control node that hold what runs, as opposed to its condition or header.
const BRANCH_FIELDS = ['consequence', 'alternative', 'body', 'then', 'else', 'item'];

/** A single statement without braces in a branch field: if (x) return; or Ruby's return x if y. */
function isStatementBranch(parent: TreeSitter.Node, index: number, table: LanguageTable): boolean {
	const child = parent.namedChild(index);
	const field = parent.fieldNameForNamedChild(index);
	return child !== null && field !== null && BRANCH_FIELDS.includes(field)
		&& !table.blocks.includes(child.type) && !BRANCH_CLAUSE_TYPES.test(child.type) && !containsBlock(child, table);
}

export function isBranchClause(node: TreeSitter.Node, table: LanguageTable): boolean {
	return BRANCH_CLAUSE_TYPES.test(node.type)
		&& (labelBody(node) !== undefined || clauseStatements(node, table).some(statement => !table.blocks.includes(statement.type)));
}

/** Children of a clause outside its label fields. */
function directStatements(clause: TreeSitter.Node): TreeSitter.Node[] {
	return namedChildren(clause).filter((_child, index) => {
		const field = clause.fieldNameForNamedChild(index);
		return field === null || !CLAUSE_LABEL_FIELDS.includes(field);
	});
}

/** The body of a clause that keeps it in a label field after its pattern (a match arm's value); undefined otherwise. */
function labelBody(clause: TreeSitter.Node): TreeSitter.Node | undefined {
	const children = namedChildren(clause);
	return directStatements(clause).length === 0 && children.length >= 2 ? children[children.length - 1] : undefined;
}

/** Returns the statements of a branch clause, unwrapping a label-field body when the clause carries no direct statements. */
export function clauseStatements(clause: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const body = labelBody(clause);
	if (!body) {
		return directStatements(clause);
	}
	return table.blocks.includes(body.type) ? collectStatements(body, table) : [body];
}

export interface BranchNode {
	name: string;
	node: TreeSitter.Node;
	clause?: TreeSitter.Node;
	statements?: TreeSitter.Node[];
}

export function collectBranchNodes(control: TreeSitter.Node, table: LanguageTable): BranchNode[] {
	// A form: (if condition then else) has a branch per form; a loop or a when has one body after its header.
	const [, ...rest] = formArguments(control, table);
	const role = formRole(control, table);
	if (role === 'if') {
		return rest.map((branch, index) => ({ name: index === 0 ? 'then' : 'else', node: branch, statements: [branch] }));
	}
	if (role && rest.length > 0) {
		return [{ name: 'body', node: rest[0], statements: rest }];
	}
	const branches: BranchNode[] = [];
	const loose = looseStatements(control, table);
	if (loose.length > 0) {
		branches.push({ name: 'body', node: control, statements: loose });
	}
	const looseIds = new Set(loose.map(statement => statement.id));
	const walk = (parent: TreeSitter.Node, name?: string, clause?: TreeSitter.Node): void => {
		const children = namedChildren(parent);
		// A control node with a block branch has blocks, not clauses: its other children are its header.
		const hasBlockChild = children.some(child => table.blocks.includes(child.type));
		children.forEach((child, index) => {
			if (isFunction(child, table) || looseIds.has(child.id)) {
				return;
			}
			const outerName = name ?? parent.fieldNameForNamedChild(index) ?? undefined;
			const childClause = BRANCH_CLAUSE_TYPES.test(child.type) ? child : clause;
			if (!hasBlockChild && isBranchClause(child, table)) {
				// A clause names itself: its statements sit directly inside it.
				branches.push({ name: child.type, node: child, clause: child });
			} else if (table.blocks.includes(child.type)) {
				branches.push({ name: outerName ?? child.type, node: child, clause });
			} else if (namedChildren(child).some(grandchild => isBranchClause(grandchild, table))) {
				// A list of clauses (a match block) is not a nested control statement, even when its type name says match.
				walk(child, outerName, childClause);
			} else if (isStatementBranch(parent, index, table)) {
				branches.push({ name: outerName ?? child.type, node: child, clause });
			} else {
				const nested = controlNode(child, table);
				if (nested && containsBlock(nested, table)) {
					branches.push({ name: outerName ?? nested.type, node: nested, clause: childClause });
				} else {
					walk(child, outerName, childClause);
				}
			}
		});
	};
	walk(control);
	return branches;
}

function containsBlock(node: TreeSitter.Node, table: LanguageTable): boolean {
	return namedChildren(node).some(child =>
		!isFunction(child, table) && (table.blocks.includes(child.type) || containsBlock(child, table))
	);
}

export function collectLoopVariables(control: TreeSitter.Node, table: LanguageTable, excluded: Set<number>): TreeSitter.Node[] {
	// A loop form's header names its variables, then what it walks: (dolist (s input) ...), (each [_ s (ipairs input)] ...).
	const role = formRole(control, table);
	if (role) {
		const header = role === 'loop' ? formArguments(control, table)[0] : undefined;
		const parts = header ? (table.identifiers.includes(header.type) || header.namedChildCount <= 1 ? [header] : namedChildren(header).slice(0, -1)) : [];
		return parts.flatMap(part => part.namedChildCount <= 1 ? collectIdentifiers(part, table) : []);
	}
	const variables: TreeSitter.Node[] = [];
	const visit = (node: TreeSitter.Node, underLoopField: boolean): void => {
		if (excluded.has(node.id)) {
			return;
		}
		if (underLoopField && table.identifiers.includes(node.type)) {
			variables.push(node);
		}
		// A declaration in the header (C's for (int i = 0; ...)) lives only inside the control statement.
		if (DECLARATION_TYPES.test(node.type) && table.writes.some(write => write.type === node.type)) {
			const declared = collectWrittenIdentifiers(node, table);
			variables.push(...collectIdentifiers(node, table).filter(identifier => declared.has(identifier.id)));
		}
		namedChildren(node).forEach((child, index) => {
			const field = node.fieldNameForNamedChild(index);
			if (field !== null && TESTED_FIELDS.includes(field)) {
				return;
			}
			visit(child, underLoopField || (field !== null && LOOP_VARIABLE_FIELDS.includes(field)));
		});
	};
	visit(control, false);
	return variables;
}

export function collectExits(boxes: Box[]): ExitKind[] {
	const exits: ExitKind[] = [];
	for (const box of boxes) {
		if (box.exit) {
			pushUnique(exits, box.exit);
		}
		box.exits?.forEach(kind => pushUnique(exits, kind));
	}
	return exits;
}

export function clauseVariables(clause: TreeSitter.Node, table: LanguageTable): string[] {
	const names: string[] = [];
	namedChildren(clause).forEach((child, index) => {
		const field = clause.fieldNameForNamedChild(index);
		if (field !== null && CLAUSE_VARIABLE_FIELDS.includes(field)) {
			collectIdentifiers(child, table)
				// The type in a pattern (Some in Some(n)) is not a variable.
				.filter(identifier => identifier.parent?.childForFieldName('type')?.id !== identifier.id)
				.forEach(identifier => pushUnique(names, identifier.text));
		}
	});
	return names;
}

// Words in a node type for a statement that holds no value: Python's pass_statement, Rust's use_declaration, Go's package_clause.
// Not `declaration` alone: `lexical_declaration` (`const x = 1;`) holds a value.
const NO_VALUE_TYPES = /(^|_)(import|pass|global|nonlocal|use|using|include|package|break|continue|goto|label)(_|$)/;

/** Whether the statement holds no value that could be named: an import, a pass, a jump. */
export function holdsNoValue(statement: TreeSitter.Node): boolean {
	return NO_VALUE_TYPES.test(statement.type);
}

export function exitKind(statement: TreeSitter.Node, table: LanguageTable): ExitKind | undefined {
	const candidates = wrapped(statement);
	for (const candidate of candidates) {
		if (formRole(candidate, table) === 'exit') {
			return 'return';
		}
		const match = EXIT_TYPES.exec(candidate.type);
		if (match) {
			return EXIT_KINDS[match[1]];
		}
		// An exit written as a command or call: Bash's return, R's return(x), Pascal's Exit(x).
		const callee = table.calls.includes(candidate.type) ? callCallee(candidate, table)?.text.toLowerCase() : undefined;
		if (callee && EXIT_CALLS.has(callee)) {
			return 'return';
		}
	}
	// Some grammars wrap every exit in one node type and tell them apart by the keyword (PowerShell's flow_control_statement),
	// or start a command with it (Tcl's return [clamp $sum], CMake's return(), Nushell's pipeline > command).
	const isExitWord = (word: string) => Object.hasOwn(EXIT_KINDS, word) || EXIT_CALLS.has(word);
	const firstWords = candidates.map(candidate => candidate.child(0)).map(keyword => keyword && keyword.childCount === 0 ? keyword.text.toLowerCase() : '');
	// Haxe's block lists a return as a bare token before its value, which then stands as a statement of its own.
	const before = statement.previousSibling;
	const bareWord = before && !before.isNamed ? before.text.toLowerCase() : '';
	const word = [...firstWords, bareWord].find(isExitWord) ?? '';
	return Object.hasOwn(EXIT_KINDS, word) ? EXIT_KINDS[word] : EXIT_CALLS.has(word) ? 'return' : undefined;
}

export function collectBranchInlets(statements: TreeSitter.Node[], table: LanguageTable, loopVariables: string[], known: Set<string>): string[] {
	const loopNames = new Set(loopVariables);
	const loopInlets: string[] = [];
	const outerInlets: string[] = [];
	for (const statement of statements) {
		collectReadInlets(statement, table, loopNames, () => false).forEach(name => pushUnique(loopInlets, name));
		// A function value inside the branch captures names from outside it, so the branch needs them too.
		for (const name of collectReadInlets(statement, table, known, () => false, true)) {
			if (!loopNames.has(name)) {
				pushUnique(outerInlets, name);
			}
		}
	}
	return loopInlets.concat(outerInlets);
}
