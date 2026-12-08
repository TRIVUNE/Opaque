/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { Box } from './graph.ts';
import type { LanguageTable } from './languages.ts';
import { callCallee } from './reader/calls.ts';
import { collectIdentifiers, namedChildren } from './reader/tree.ts';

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
 * Edits that insert a new statement calling `callee` with `args` on the line after `after`, or before `firstStatement`
 * when `after` is the parameters box. The call copies an existing call's shape; with `result`, the statement copies an
 * existing write's shape and the call becomes its value.
 */
export function insertCall(source: string, root: TreeSitter.Node, table: LanguageTable, after: Box, firstStatement: Box | undefined, callee: string, args: string[], result?: string): TextEdit[] {
	const call = callText(source, root, table, callee, args);
	const statement = result ? writeText(source, root, table, call, result) : call;
	if (after.id === 0) {
		if (!firstStatement) {
			return [];
		}
		const start = startOfLine(source, firstStatement.start);
		return [{ start, end: start, text: `${indentation(source, firstStatement.start)}${statement}\n` }];
	}
	const indent = indentation(source, after.start);
	const lineEnd = endOfLine(source, after.end);
	if (lineEnd < source.length) {
		return [{ start: lineEnd + 1, end: lineEnd + 1, text: `${indent}${statement}\n` }];
	}
	return [{ start: lineEnd, end: lineEnd, text: `\n${indent}${statement}` }];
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

interface CallShape {
	before: string;    // the call's text before its callee
	between: string;   // its text between the callee and the argument list
	open: string;      // the argument list's opening token
	close: string;     // its closing token
	separator: string; // between two arguments
	delimited: boolean; // whether the arguments sit between tokens, rather than one after another
}

/** The new call's text, built from the shape of the first call in the file with a plain identifier as its callee. */
function callText(source: string, root: TreeSitter.Node, table: LanguageTable, callee: string, args: string[]): string {
	const shape = findCallShape(source, root, table);
	if (!shape) {
		return `${callee}(${args.join(', ')})`;
	}
	if (shape.delimited) {
		return shape.before + callee + shape.between + shape.open + args.join(shape.separator) + shape.close;
	}
	return shape.before + callee + (args.length > 0 ? shape.between + args.join(shape.separator) : '');
}

function findCallShape(source: string, root: TreeSitter.Node, table: LanguageTable): CallShape | undefined {
	for (const call of root.descendantsOfType(table.calls)) {
		if (!call) {
			continue;
		}
		const callee = callCallee(call, table);
		if (!callee || !table.identifiers.includes(callee.type)) {
			continue;
		}
		const list = argumentList(call, table);
		if (!list) {
			continue;
		}
		const bracketed = isParenthesised(list);
		const delimited = bracketed || hasAnonymousComma(list);
		return {
			before: source.slice(call.startIndex, callee.startIndex),
			between: source.slice(callee.endIndex, list.startIndex),
			open: bracketed ? list.firstChild?.text ?? '' : '',
			close: bracketed ? list.lastChild?.text ?? '' : '',
			separator: delimited ? ', ' : ' ',
			delimited,
		};
	}
	return undefined;
}

/** The new statement's text, built from the shape of the first write in the file with one plain identifier as its target. */
function writeText(source: string, root: TreeSitter.Node, table: LanguageTable, call: string, result: string): string {
	for (const node of root.descendantsOfType(table.writes.map(write => write.type))) {
		// sum += x also reads its target, so it is no shape for a plain assignment.
		if (!node || table.readWrites?.includes(node.type)) {
			continue;
		}
		const write = table.writes.find(entry => entry.type === node.type && entry.field !== undefined);
		if (!write?.field) {
			continue;
		}
		const targets = node.childrenForFieldName(write.field).filter((child): child is TreeSitter.Node => child !== null);
		const names = targets.flatMap(target => collectIdentifiers(target, table));
		if (names.length !== 1) {
			continue;
		}
		const value = node.childForFieldName('value') ?? node.childForFieldName('right') ?? node.lastNamedChild;
		if (!value) {
			continue;
		}
		const statement = sameLineAncestor(source, node);
		return source.slice(statement.startIndex, names[0].startIndex) + result
			+ source.slice(names[0].endIndex, value.startIndex) + call
			+ source.slice(value.endIndex, statement.endIndex);
	}
	return call;
}

/** The outermost node around `node` that starts and ends on its lines, so `const`, `let` and `;` are kept. */
function sameLineAncestor(source: string, node: TreeSitter.Node): TreeSitter.Node {
	const lineStart = startOfLine(source, node.startIndex);
	const lineEnd = endOfLine(source, node.endIndex);
	let statement = node;
	for (let parent = node.parent; parent && lineStart <= parent.startIndex && parent.endIndex <= lineEnd; parent = parent.parent) {
		statement = parent;
	}
	return statement;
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
