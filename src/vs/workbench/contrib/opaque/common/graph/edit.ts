/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { Box } from './graph.js';
import type { LanguageTable } from './languages.js';
import { formatPortLine, parsePortLine, PortLine } from './ports.js';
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
	const node = root.descendantForIndex(box.start, Math.max(box.start, box.end - 1));
	if (!node) {
		return undefined;
	}
	const lineStart = startOfLine(source, node.startIndex);
	const lineEnd = endOfLine(source, node.endIndex);
	let statement = node;
	for (let parent = node.parent; parent && lineStart <= parent.startIndex && parent.endIndex <= lineEnd && !isStatementHolder(parent, table); parent = parent.parent) {
		if (table.calls.includes(parent.type)) {
			return undefined;
		}
		statement = parent;
	}
	const before = source.slice(startOfLine(source, statement.startIndex), statement.startIndex);
	const after = source.slice(statement.endIndex, endOfLine(source, statement.endIndex));
	if (/^[ \t]*$/.test(before) && /^[ \t]*;?[ \t]*$/.test(after)) {
		const end = endOfLine(source, statement.endIndex);
		return [{ start: startOfLine(source, statement.startIndex), end: end < source.length ? end + 1 : end, text: '' }];
	}
	return [{ start: statement.startIndex, end: statement.endIndex, text: '' }];
}

/** Whether `node` holds statements (a block, a body wrapper, a function or the file), so a statement stops below it. */
function isStatementHolder(node: TreeSitter.Node, table: LanguageTable): boolean {
	return node.parent === null || table.blocks.includes(node.type) || table.bodyWrappers.includes(node.type) || table.functions.includes(node.type);
}

/**
 * The edit that inserts one empty line for a new statement: after the line where `after` ends, or before `firstStatement`
 * when `after` is the parameters box, indented like that neighbour and with the source's own line break. `cursor` is
 * the offset in the new text at the end of the new line's indentation. Undefined when there is no statement to place
 * the line next to (an empty body).
 */
export function insertLine(source: string, after: Box, firstStatement: Box | undefined): { edit: TextEdit; cursor: number } | undefined {
	const eol = source.includes('\r\n') ? '\r\n' : '\n';
	if (after.id === 0) {
		if (!firstStatement) {
			return undefined;
		}
		const start = startOfLine(source, firstStatement.start);
		const indent = indentation(source, firstStatement.start);
		return { edit: { start, end: start, text: indent + eol }, cursor: start + indent.length };
	}
	const indent = indentation(source, after.start);
	const lineEnd = endOfLine(source, after.end);
	if (lineEnd < source.length) {
		return { edit: { start: lineEnd + 1, end: lineEnd + 1, text: indent + eol }, cursor: lineEnd + 1 + indent.length };
	}
	return { edit: { start: lineEnd, end: lineEnd, text: eol + indent }, cursor: lineEnd + eol.length + indent.length };
}

/**
 * The edit that writes `line` as the port comment above the box: replaces the comment already there, or inserts one.
 * With no `line`, removes the comment. `commentToken` is the language's line comment mark, such as `//`.
 */
export function setPortLine(source: string, box: Box, line: PortLine | undefined, commentToken: string): TextEdit {
	const lineStart = startOfLine(source, box.start);
	const aboveStart = lineStart > 0 ? startOfLine(source, lineStart - 1) : lineStart;
	const existing = lineStart > 0 && parsePortLine(source.slice(aboveStart, endOfLine(source, aboveStart))) !== undefined;
	if (!line) {
		if (!existing) {
			return { start: box.start, end: box.start, text: '' };
		}
		const end = endOfLine(source, aboveStart);
		return { start: aboveStart, end: end < source.length ? end + 1 : end, text: '' };
	}
	const text = `${indentation(source, box.start)}${commentToken} ${formatPortLine(line)}`;
	if (!existing) {
		const eol = source.includes('\r\n') ? '\r\n' : '\n';
		return { start: lineStart, end: lineStart, text: text + eol };
	}
	const end = endOfLine(source, aboveStart);
	return { start: aboveStart, end: source[end - 1] === '\r' ? end - 1 : end, text };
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
