/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { Box } from './graph.js';
import type { LanguageTable } from './languages.js';
import { formatPortLine, parsePortLine, PortLine } from './ports.js';
import { bindingForm } from './reader/bindings.js';
import { callCallee } from './reader/calls.js';
import { collectIdentifiers, namedChildren } from './reader/tree.js';

/** Replaces source[start, end) with text. */
export interface TextEdit {
	start: number;
	end: number;
	text: string;
}

/** Edits that make the box read `to` instead of `from`: one per identifier of that text inside the box. */
export function renameInlet(root: TreeSitter.Node, table: LanguageTable, box: Box, from: string, to: string): TextEdit[] {
	return collectIdentifiers(root, table)
		.filter(node => box.start <= node.startIndex && node.endIndex <= box.end && node.text === from)
		.map(node => ({ start: node.startIndex, end: node.endIndex, text: to }));
}

/** Edits that add `name` as the last argument of the box's first call; undefined when the box has no call. */
export function addArgument(root: TreeSitter.Node, table: LanguageTable, box: Box, name: string): TextEdit[] | undefined {
	const call = firstCall(root, table, box);
	if (!call) {
		return undefined;
	}
	const list = argumentList(call, table);
	const callee = callCallee(call, table);
	if (!list) {
		return callee ? [{ start: callee.endIndex, end: callee.endIndex, text: ` ${name}` }] : [];
	}
	if (isParenthesised(list) || hasAnonymousComma(list)) {
		const close = list.lastChild;
		const at = close && !close.isNamed ? close.startIndex : list.endIndex;
		return [{ start: at, end: at, text: `${namedChildren(list).length === 0 ? '' : ', '}${name}` }];
	}
	return [{ start: list.endIndex, end: list.endIndex, text: ` ${name}` }];
}

/** Edits that remove the box's first call argument whose text is exactly `name`; undefined when there is none. */
export function removeArgument(root: TreeSitter.Node, table: LanguageTable, box: Box, name: string): TextEdit[] | undefined {
	const call = firstCall(root, table, box);
	const argument = call ? callArguments(call, table).find(node => node.text === name) : undefined;
	if (!argument) {
		return undefined;
	}
	return [removal(argument)];
}

/**
 * Edits that remove the box's whole statement (`const y = scale(sum, 2);`, not only `scale(sum, 2)`): its lines when
 * nothing else is on them, else only its text. Undefined when the box is a call inside another call, which cannot go
 * without breaking that call.
 */
export function deleteBox(source: string, root: TreeSitter.Node, table: LanguageTable, box: Box): TextEdit[] | undefined {
	const found = statementOfBox(source, root, table, box);
	if (!found || found.insideCall) {
		return undefined;
	}
	const statement = found.node;
	const before = source.slice(startOfLine(source, statement.startIndex), statement.startIndex);
	const after = source.slice(statement.endIndex, endOfLine(source, statement.endIndex));
	if (/^[ \t]*$/.test(before) && /^[ \t]*;?[ \t]*$/.test(after)) {
		const end = endOfLine(source, statement.endIndex);
		return [{ start: startOfLine(source, statement.startIndex), end: end < source.length ? end + 1 : end, text: '' }];
	}
	return [{ start: statement.startIndex, end: statement.endIndex, text: '' }];
}

/**
 * The statement the box is part of: the box's node, widened to the largest parent that stays on the box's lines and is
 * not a statement holder. `insideCall` is true when a call lies between the box and that statement.
 */
export function statementOfBox(source: string, root: TreeSitter.Node, table: LanguageTable, box: Box): { node: TreeSitter.Node; insideCall: boolean } | undefined {
	const node = root.descendantForIndex(box.start, Math.max(box.start, box.end - 1));
	if (!node) {
		return undefined;
	}
	const lineStart = startOfLine(source, node.startIndex);
	const lineEnd = endOfLine(source, node.endIndex);
	let statement = node;
	let insideCall = false;
	for (let parent = node.parent; parent && lineStart <= parent.startIndex && parent.endIndex <= lineEnd && !isStatementHolder(parent, table); parent = parent.parent) {
		if (table.calls.includes(parent.type)) {
			insideCall = true;
		}
		statement = parent;
	}
	return { node: statement, insideCall };
}

/** Whether `node` holds statements (a block, a body wrapper, a function or the file), so a statement stops below it. */
function isStatementHolder(node: TreeSitter.Node, table: LanguageTable): boolean {
	return node.parent === null || table.blocks.includes(node.type) || table.bodyWrappers.includes(node.type) || table.functions.includes(node.type);
}

/**
 * The edit that inserts one empty line for a new statement: after the line where the statement of `after` ends (before
 * the closing brackets that end an enclosing form when only those follow it), or before `firstStatement`
 * when `after` is the parameters box, indented like that neighbour and with the source's own line break. `cursor` is
 * the offset in the new text at the end of the new line's indentation. Undefined when there is no statement to place
 * the line next to (an empty body).
 */
export function insertLine(source: string, root: TreeSitter.Node, table: LanguageTable, after: Box, firstStatement: Box | undefined): { edit: TextEdit; cursor: number } | undefined {
	const eol = source.includes('\r\n') ? '\r\n' : '\n';
	if (after.id === 0) {
		if (!firstStatement) {
			return undefined;
		}
		const start = startOfLine(source, firstStatement.start);
		const indent = indentation(source, firstStatement.start);
		return { edit: { start, end: start, text: indent + eol }, cursor: start + indent.length };
	}
	const lastBinding = after.kind === 'binding' ? lastBindingOfBox(source, root, table, after) : undefined;
	if (lastBinding) {
		// A new binding goes inside the group, below its last binding and indented like it.
		const bindingIndent = indentation(source, lastBinding.startIndex);
		const bindingLineEnd = endOfLine(source, lastBinding.endIndex);
		const lineBreakAt = source[bindingLineEnd - 1] === '\r' ? bindingLineEnd - 1 : bindingLineEnd;
		const at = Math.max(lineBreakAt, lastBinding.endIndex);
		return { edit: { start: at, end: at, text: eol + bindingIndent }, cursor: at + eol.length + bindingIndent.length };
	}
	const indent = indentation(source, after.start);
	const statement = statementOfBox(source, root, table, after)?.node;
	const statementEnd = statement?.endIndex ?? after.end;
	const lineEnd = endOfLine(source, statementEnd);
	// Only closing brackets follow the statement on its line and they end a top-level form (Lisp): the new line goes before them.
	if (statement && /^[ \t]*[)\]}]+[ \t\r]*$/.test(source.slice(statementEnd, lineEnd)) && isLastInTopLevelForm(source, statement, lineEnd)) {
		return { edit: { start: statementEnd, end: statementEnd, text: eol + indent }, cursor: statementEnd + eol.length + indent.length };
	}
	if (lineEnd < source.length) {
		return { edit: { start: lineEnd + 1, end: lineEnd + 1, text: indent + eol }, cursor: lineEnd + 1 + indent.length };
	}
	return { edit: { start: lineEnd, end: lineEnd, text: eol + indent }, cursor: lineEnd + eol.length + indent.length };
}

/**
 * The last definition of a binding box's group (a Haskell where, a Nix let), found in the tree; undefined when the
 * group's names come from values only (Lisp's let pairs) or when the last binding shares its line with other code
 * (Fennel's `[f v] (body)`), where a new line inside the group would not parse.
 */
export function lastBindingOfBox(source: string, root: TreeSitter.Node, table: LanguageTable, box: Box): TreeSitter.Node | undefined {
	let group = root.descendantForIndex(box.start, Math.max(box.start, box.end - 1));
	while (group?.parent && group.parent.startIndex >= box.start && group.parent.endIndex <= box.end) {
		group = group.parent;
	}
	const parts = group ? bindingForm(group, table)?.parts : undefined;
	const last = parts?.outputs ? undefined : parts?.bindings.at(-1);
	const restOfLine = last ? source.slice(last.endIndex, endOfLine(source, last.endIndex)) : '';
	return /^[ \t]*[;,]?[ \t\r]*$/.test(restOfLine) ? last : undefined;
}

/** Whether the top-level node that contains `statement` ends where the line ends, so `statement` is the last thing in it. */
function isLastInTopLevelForm(source: string, statement: TreeSitter.Node, lineEnd: number): boolean {
	const contentEnd = source.slice(0, lineEnd).trimEnd().length;
	let outer = statement;
	while (outer.parent?.parent) {
		outer = outer.parent;
	}
	return outer.endIndex === contentEnd;
}

/** The port line directly above the box: its range (the whole line) and its ports. It counts only when the line starts with the comment mark. */
export function portLineAbove(source: string, box: Box, commentToken: string): { start: number; end: number; line: PortLine } | undefined {
	const lineStart = startOfLine(source, box.start);
	if (lineStart === 0) {
		return undefined;
	}
	const start = startOfLine(source, lineStart - 1);
	const end = endOfLine(source, start);
	const text = source.slice(start, end);
	const line = text.trimStart().startsWith(commentToken) ? parsePortLine(text) : undefined;
	return line && { start, end, line };
}

/**
 * The edit that writes `line` as the port comment above the box: replaces the comment already there, or inserts one.
 * With no `line`, removes the comment. `commentToken` is the language's line comment mark, such as `//`.
 */
export function setPortLine(source: string, box: Box, line: PortLine | undefined, commentToken: string): TextEdit {
	const lineStart = startOfLine(source, box.start);
	const existing = portLineAbove(source, box, commentToken);
	if (!line) {
		if (!existing) {
			return { start: box.start, end: box.start, text: '' };
		}
		return { start: existing.start, end: existing.end < source.length ? existing.end + 1 : existing.end, text: '' };
	}
	const text = `${indentation(source, box.start)}${commentToken} ${formatPortLine(line)}`;
	if (!existing) {
		const eol = source.includes('\r\n') ? '\r\n' : '\n';
		return { start: lineStart, end: lineStart, text: text + eol };
	}
	return { start: existing.start, end: source[existing.end - 1] === '\r' ? existing.end - 1 : existing.end, text };
}

/** The edit that removes line `lineNumber` (counted from 1) with one of its line breaks, so no empty line is left. */
export function removeLine(source: string, lineNumber: number): TextEdit {
	let start = 0;
	for (let line = 1; line < lineNumber; line++) {
		start = source.indexOf('\n', start) + 1;
	}
	const end = endOfLine(source, start);
	if (lineNumber === 1) {
		return { start, end: end < source.length ? end + 1 : end, text: '' };
	}
	// The break before the line goes, so the line above keeps its own end.
	const breakStart = source[start - 2] === '\r' ? start - 2 : start - 1;
	const contentEnd = source[end - 1] === '\r' ? end - 1 : end;
	return { start: breakStart, end: contentEnd, text: '' };
}

/** Whether the box begins its line: only space comes before it. */
export function startsItsLine(source: string, box: Box): boolean {
	return box.start === startOfLine(source, box.start) + indentation(source, box.start).length;
}

/** The box a new line goes after when none is selected: the last that neither leaves nor exits, else the parameters box. */
export function defaultAnchor(boxes: readonly Box[]): Box | undefined {
	return boxes.findLast(box => !box.leaves && !box.exit);
}

/**
 * The edit that names the value of a box with no outlet (D24): `x + 0.5;` becomes `const value1 = x + 0.5;`.
 * `form` is the language's assignment with `{name}` and `{value}`; without one, the form of the first one-line
 * assignment in the source is copied. Undefined when the box holds no value, is not a whole line or no form is known.
 */
export function nameValue(source: string, root: TreeSitter.Node, table: LanguageTable, box: Box, name: string, form: string | undefined): TextEdit | undefined {
	if (box.outlets.length > 0 || box.leaves || box.noValue || !startsItsLine(source, box)) {
		return undefined;
	}
	// The box must be the whole line, up to an optional statement terminator.
	const rest = source.slice(box.end, endOfLine(source, box.end));
	if (rest.trim().length > 0 && !/^\s*;\s*$/.test(rest)) {
		return undefined;
	}
	const end = rest.includes(';') ? box.end + rest.indexOf(';') + 1 : box.end;
	const value = source.slice(box.start, end).replace(/;\s*$/, '').trim();
	const template = form ?? copiedForm(source, root, table);
	if (!template) {
		return undefined;
	}
	return { start: box.start, end, text: template.replace('{name}', () => name).replace('{value}', () => value) };
}

/** The form of an assignment already in the source, as `{name}` and `{value}` in its own line: the first that fits, by the table's order of writes. */
function copiedForm(source: string, root: TreeSitter.Node, table: LanguageTable): string | undefined {
	// Plain writes only: an update such as `x += 1` also reads its target, so it is no model for a new name.
	const plainWrites = table.writes.filter(write => write.field !== undefined && !table.readWrites?.includes(write.type));
	for (const write of plainWrites) {
		for (const node of root.descendantsOfType(write.type)) {
			const form = assignmentShape(source, node, write.field ?? '', table);
			if (form) {
				return form;
			}
		}
	}
	return undefined;
}

/** The line of one assignment with its target replaced by `{name}` and its value by `{value}`, when it assigns one name on one line. */
function assignmentShape(source: string, assignment: TreeSitter.Node | null, targetField: string, table: LanguageTable): string | undefined {
	const targetNode = assignment?.childForFieldName(targetField);
	const value = assignment ? namedChildren(assignment).at(-1) : undefined;
	if (!assignment || !targetNode || !value || value.id === targetNode.id) {
		return undefined;
	}
	// A target list of one name (Go's `x := 1`) counts as that name.
	const targetParts = namedChildren(targetNode);
	const target = targetParts.length === 1 ? targetParts[0] : targetNode;
	const isOneName = table.identifiers.includes(target.type);
	const isOneLine = target.startPosition.row === value.endPosition.row;
	if (!isOneName || !isOneLine) {
		return undefined;
	}
	const lineStart = startOfLine(source, assignment.startIndex) + indentation(source, assignment.startIndex).length;
	const lineEnd = endOfLine(source, assignment.startIndex);
	const beforeTarget = source.slice(lineStart, target.startIndex);
	const betweenTargetAndValue = source.slice(target.endIndex, value.startIndex);
	const afterValue = source.slice(value.endIndex, lineEnd);
	return (beforeTarget + '{name}' + betweenTargetAndValue + '{value}' + afterValue).trimEnd();
}

/** The first node of a call type inside the box, in document order. */
function firstCall(root: TreeSitter.Node, table: LanguageTable, box: Box): TreeSitter.Node | undefined {
	return root.descendantsOfType(table.calls)
		.find((node): node is TreeSitter.Node => node !== null && box.start <= node.startIndex && node.endIndex <= box.end);
}

/** The call's argument list: its arguments field, else its last named child that is not the callee. */
function argumentList(call: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | undefined {
	const list = call.childForFieldName('arguments');
	if (list) {
		return list;
	}
	const callee = callCallee(call, table);
	return namedChildren(call).filter(child => child.id !== callee?.id).at(-1);
}

/** The arguments of a call, including those of a curried callee that is itself a call. */
function callArguments(call: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const argumentsWithoutCallee = (node: TreeSitter.Node): TreeSitter.Node[] => {
		const list = node.childForFieldName('arguments');
		if (list) {
			return namedChildren(list);
		}
		const callee = callCallee(node, table);
		return namedChildren(node).filter(child => child.id !== callee?.id);
	};
	const args = argumentsWithoutCallee(call);
	for (let callee = callCallee(call, table); callee && table.calls.includes(callee.type); callee = callCallee(callee, table)) {
		args.push(...argumentsWithoutCallee(callee));
	}
	return args;
}

/** The removal of an argument together with one neighbouring separator, so the call stays valid. */
function removal(argument: TreeSitter.Node): TextEdit {
	const previous = argument.previousSibling;
	if (previous && (previous.text === ',' || previous.endIndex < argument.startIndex)) {
		return { start: previous.text === ',' ? previous.startIndex : previous.endIndex, end: argument.endIndex, text: '' };
	}
	const next = argument.nextSibling;
	if (next?.text === ',') {
		const following = next.nextSibling;
		return { start: argument.startIndex, end: following ? following.startIndex : next.endIndex, text: '' };
	}
	return { start: argument.startIndex, end: argument.endIndex, text: '' };
}

function isParenthesised(list: TreeSitter.Node): boolean {
	return list.firstChild?.text === '(' && list.lastChild?.text === ')';
}

function hasAnonymousComma(list: TreeSitter.Node): boolean {
	return list.children.some(child => child !== null && !child.isNamed && child.text === ',');
}

function startOfLine(source: string, offset: number): number {
	return source.lastIndexOf('\n', offset - 1) + 1;
}

function endOfLine(source: string, offset: number): number {
	const end = source.indexOf('\n', offset);
	return end < 0 ? source.length : end;
}

function indentation(source: string, offset: number): string {
	return /^[ \t]*/.exec(source.slice(startOfLine(source, offset)))?.[0] ?? '';
}
