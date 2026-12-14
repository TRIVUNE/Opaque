/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { Box } from './graph.js';
import type { LanguageTable } from './languages.js';
import { formatPortLine, parsePortLine, PortLine } from './ports.js';
import { bindingForm, type BindingParts } from './reader/bindings.js';
import { callCallee } from './reader/calls.js';
import { collectIdentifiers, formRole, namedChildren } from './reader/tree.js';
import { nodeWriteTargets } from './reader/writes.js';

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
	const callee = callCallee(call, table);
	// Arguments between the call's own brackets after the callee, with no list node around them (Roc's `f(a, b)`; not a Lisp's `(f a b)`).
	const close = call.lastChild;
	const open = call.children.find(child => child !== null && !child.isNamed && child.text === '(');
	const head = call.firstNamedChild;
	if (!call.childForFieldName('arguments') && head && open && open.startIndex >= head.endIndex && close && !close.isNamed && close.text === ')') {
		const hasArguments = call.namedChildCount > 1;
		return [{ start: close.startIndex, end: close.startIndex, text: `${hasArguments ? ', ' : ''}${name}` }];
	}
	const list = argumentList(call, table);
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

/**
 * Whether `node` holds statements (a block, a body wrapper, a function or the file), so a statement stops below it.
 * A block that only holds the value of a definition (Roc's `sum = <expr_body>`) holds no statements.
 */
function isStatementHolder(node: TreeSitter.Node, table: LanguageTable): boolean {
	const isValueOfDefinition = node.namedChildCount === 1 && table.writes.some(write => write.type === node.parent?.type);
	const isBlock = table.blocks.includes(node.type) && !isValueOfDefinition;
	return node.parent === null || isBlock || table.bodyWrappers.includes(node.type) || table.functions.includes(node.type);
}

/**
 * The edit that inserts one line for a new statement: after the line where the statement of `after` ends (before
 * the closing brackets that end an enclosing form when only those follow it), or before `firstStatement`
 * when `after` is the parameters box, indented like that neighbour and with the source's own line break. `cursor` is
 * the offset in the new text at the end of the new line's indentation. With `valueName`, a binding group gets an
 * empty binding named `valueName`, and `name` is the range of that name after the edit. Undefined when there is no
 * statement to place the line next to (an empty body).
 */
export function insertLine(source: string, root: TreeSitter.Node, table: LanguageTable, after: Box, firstStatement: Box | undefined, valueName?: string): { edit: TextEdit; cursor: number; name?: { start: number; end: number } } | undefined {
	const eol = source.includes('\r\n') ? '\r\n' : '\n';
	if (after.id === 0) {
		if (!firstStatement) {
			return undefined;
		}
		const start = startOfLine(source, firstStatement.start);
		const indent = indentation(source, firstStatement.start);
		return { edit: { start, end: start, text: indent + eol }, cursor: start + indent.length };
	}
	const link = after.kind === 'binding' ? lastLinkOfChain(source, root, table, after) : undefined;
	if (link) {
		// A new link goes just before the body, shaped like the last link: its own line when the body has one.
		const bodyLineStart = startOfLine(source, link.bodyStart);
		const bodyIndent = indentation(source, link.bodyStart);
		const bodyStartsItsLine = bodyLineStart + bodyIndent.length === link.bodyStart;
		const start = bodyStartsItsLine ? bodyLineStart : link.bodyStart;
		const at = start + (bodyStartsItsLine ? bodyIndent.length : 0);
		const empty = valueName ? emptyBinding(source, root, table, link.binding, valueName) : undefined;
		const text = bodyStartsItsLine ? bodyIndent + link.prefix + (empty?.text ?? '') + link.suffix + eol : link.prefix + (empty?.text ?? '') + link.suffix + ' ';
		const cursor = empty ? at + link.prefix.length + empty.valueOffset : at + link.prefix.length;
		const name = empty && valueName ? { start: at + link.prefix.length + empty.nameOffset, end: at + link.prefix.length + empty.nameOffset + valueName.length } : undefined;
		return { edit: { start, end: start, text }, cursor, name };
	}
	const lastBinding = after.kind === 'binding' ? lastBindingOfBox(source, root, table, after) : undefined;
	if (lastBinding) {
		// A new binding goes inside the group, below its last binding and indented like it.
		const bindingIndent = indentation(source, lastBinding.startIndex);
		const bindingLineEnd = endOfLine(source, lastBinding.endIndex);
		const lineBreakAt = source[bindingLineEnd - 1] === '\r' ? bindingLineEnd - 1 : bindingLineEnd;
		// Brackets that close the group after its last binding (Clarity's `(y v)))`) stay after the new one.
		const beforeCloser = /^[ \t]*[;,]?(?=[ \t]*[)\]}])/.exec(source.slice(lastBinding.endIndex, lineBreakAt));
		const at = beforeCloser ? lastBinding.endIndex + beforeCloser[0].length : Math.max(lineBreakAt, lastBinding.endIndex);
		// The separator the group's bindings use (OpenSCAD's comma) goes after the old last binding, before its trailing comment.
		const separator = missingSeparator(source, lastBinding, bindingGroupOfBox(root, table, after)?.parts.bindings ?? []);
		const trailing = separator ? source.slice(lastBinding.endIndex, at) : '';
		const start = at - trailing.length;
		const base = separator + trailing + eol + bindingIndent;
		const empty = valueName ? emptyBinding(source, root, table, { start: lastBinding.startIndex, end: lastBinding.endIndex }, valueName) : undefined;
		// The mark that ends the last binding (Faust's `;`) ends the new one too.
		const terminator = empty ? /^[ \t]*[;.]/.exec(source.slice(lastBinding.endIndex, bindingLineEnd))?.[0].trimStart() ?? '' : '';
		const text = base + (empty ? empty.text + terminator : '');
		const cursor = empty ? start + base.length + empty.valueOffset : start + text.length;
		const name = empty && valueName ? { start: start + base.length + empty.nameOffset, end: start + base.length + empty.nameOffset + valueName.length } : undefined;
		return { edit: { start, end: at, text }, cursor, name };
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
 * The text of an empty binding shaped like `binding`: its name replaced by `valueName` and its value removed, so
 * `y = sum / 2` gives `value1 = `. `nameOffset` and `valueOffset` are offsets inside that text: where the name starts
 * and where the value was, so the cursor can go there. Undefined when the binding has no name or no value to remove.
 */
export function emptyBinding(source: string, root: TreeSitter.Node, table: LanguageTable, binding: { start: number; end: number }, valueName: string): { text: string; nameOffset: number; valueOffset: number } | undefined {
	const node = nodeInRange(root, binding);
	if (!node) {
		return undefined;
	}
	const name = collectIdentifiers(node, table)[0];
	let value = node.lastNamedChild;
	// A node that starts with other syntax (Haskell's match holds `= expr`) keeps that syntax before the value.
	while (value) {
		const children = namedChildren(value);
		if (children.length !== 1 || children[0].startIndex === value.startIndex) {
			break;
		}
		value = children[0];
	}
	if (!name || !value || value.id === name.id) {
		return undefined;
	}
	const before = source.slice(binding.start, name.startIndex);
	const between = source.slice(name.endIndex, value.startIndex);
	const after = source.slice(value.endIndex, binding.end);
	const text = before + valueName + between + after;
	return { text, nameOffset: before.length, valueOffset: before.length + valueName.length + between.length };
}

/** The largest node that lies inside the binding's range; undefined when the range holds no such node. */
function nodeInRange(root: TreeSitter.Node, binding: { start: number; end: number }): TreeSitter.Node | undefined {
	let node = root.descendantForIndex(binding.start, Math.max(binding.start, binding.end - 1));
	if (!node || node.startIndex < binding.start || node.endIndex > binding.end) {
		return undefined;
	}
	while (node.parent && binding.start <= node.parent.startIndex && node.parent.endIndex <= binding.end) {
		node = node.parent;
	}
	return node;
}

/**
 * The last definition of a binding box's group (a Haskell where, a Nix let), found in the tree; undefined when the
 * group's names come from values only (Lisp's let pairs) or when the last binding shares its line with other code than
 * closing brackets (Fennel's `[f v] (body)`), where a new line inside the group would not parse.
 */
export function lastBindingOfBox(source: string, root: TreeSitter.Node, table: LanguageTable, box: Box): TreeSitter.Node | undefined {
	const parts = bindingGroupOfBox(root, table, box)?.parts;
	const last = parts?.outputs ? undefined : parts?.bindings.at(-1);
	const restOfLine = last ? source.slice(last.endIndex, endOfLine(source, last.endIndex)) : '';
	return /^[ \t]*[;,]?[ \t]*[)\]}]*[ \t\r]*$/.test(restOfLine) ? last : undefined;
}

/** The binding form a binding box is drawn from: the largest node inside the box that is one. */
function bindingGroupOfBox(root: TreeSitter.Node, table: LanguageTable, box: Box): { form: TreeSitter.Node; parts: BindingParts } | undefined {
	let group = root.descendantForIndex(box.start, Math.max(box.start, box.end - 1));
	while (group?.parent && group.parent.startIndex >= box.start && group.parent.endIndex <= box.end) {
		group = group.parent;
	}
	return group ? bindingForm(group, table) : undefined;
}

/**
 * The mark (`,` or `;`) that separates the group's bindings and does not yet follow its last one, so a binding added
 * after it needs the mark first. Empty when the bindings are not separated by a mark, when there are fewer than two
 * (the mark is then unknown) or when the mark is already there.
 */
function missingSeparator(source: string, last: TreeSitter.Node, bindings: TreeSitter.Node[]): string {
	const previous = bindings.at(-2);
	const mark = previous ? source.slice(previous.endIndex, last.startIndex).trim() : '';
	const isMark = mark === ',' || mark === ';';
	return isMark && !source.slice(last.endIndex).trimStart().startsWith(mark) ? mark : '';
}

/**
 * The last link of a chain of single bindings, each with the rest of the chain as its body (OCaml's `let y = v in body`,
 * Jsonnet's `local y = v; body`, Pkl's `let (y = v) body`): the binding's own range, the text before it in its link
 * (`prefix`), the text from it to the body (`suffix`, without its trailing space) and where the body starts. A new link
 * is `prefix`, a binding, `suffix`, placed at `bodyStart`. Undefined when the box is no chain: its last link has no body,
 * several bindings, or its binding is not on the line where the link starts (Nix's let and Haskell's where list their bindings below).
 */
export function lastLinkOfChain(source: string, root: TreeSitter.Node, table: LanguageTable, box: Box): { binding: { start: number; end: number }; prefix: string; suffix: string; bodyStart: number } | undefined {
	let link = bindingGroupOfBox(root, table, box);
	// Follow the bodies (through a sequence of statements) down to the last link.
	for (let body = link?.parts.body?.[0]; body;) {
		const next = bindingForm(body, table);
		if (next?.parts.body) {
			link = next;
			body = next.parts.body[0];
		} else {
			body = table.bodyWrappers.includes(body.type) || table.blocks.includes(body.type) ? body.lastNamedChild ?? undefined : undefined;
		}
	}
	const body = link?.parts.body?.[0];
	const binding = link && bindingRange(link.form, link.parts, table);
	// Some grammars list the form's keyword (Jsonnet's `local`) among its bindings.
	const isKeyword = (node: TreeSitter.Node) => node.startIndex === link?.form.startIndex && node.childCount === 0;
	if (!link || !body || !binding || link.parts.bindings.filter(candidate => !isKeyword(candidate)).length !== 1 || binding.end > body.startIndex) {
		return undefined;
	}
	const prefix = source.slice(link.form.startIndex, binding.start);
	// A link has a keyword before its binding: a binding that starts the form is a statement (Quint's `pure val y = v`).
	return prefix.trim() === '' || prefix.includes('\n') ? undefined : { binding, prefix, suffix: source.slice(binding.end, body.startIndex).trimEnd(), bodyStart: body.startIndex };
}

/** The range of the last binding of a form: its node, or, when the form is the write itself (Pkl's let), from its target to its value. Undefined for Lisp's pairs. */
function bindingRange(form: TreeSitter.Node, parts: BindingParts, table: LanguageTable): { start: number; end: number } | undefined {
	if (!parts.outputs) {
		const last = parts.bindings.at(-1);
		return last && { start: last.startIndex, end: last.endIndex };
	}
	const target = nodeWriteTargets(form, table).at(-1);
	const value = parts.outputs.at(-1)?.value;
	return formRole(form, table) === 'binding' || !target || !value ? undefined : { start: target.startIndex, end: value.endIndex };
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

/**
 * Whether a port line can go above the box: its statement begins its line and holds no other box of `boxes`, since a
 * port line makes the whole statement one box.
 */
export function canHavePortLine(source: string, root: TreeSitter.Node, table: LanguageTable, box: Box, boxes: readonly Box[]): boolean {
	const statement = statementOfBox(source, root, table, box)?.node;
	if (!statement || source.slice(startOfLine(source, statement.startIndex), statement.startIndex).trim().length > 0) {
		return false;
	}
	return boxes.every(other => other === box || other.start < statement.startIndex || other.start >= statement.endIndex);
}

/** Whether the box begins its line: only space comes before it. */
export function startsItsLine(source: string, box: Box): boolean {
	return box.start === startOfLine(source, box.start) + indentation(source, box.start).length;
}

/** The box a new line goes after when none is selected: the last that neither leaves nor exits, else the parameters box. */
export function defaultAnchor(boxes: readonly Box[]): Box | undefined {
	return boxes.findLast(box => !box.leaves && !box.exit);
}

/** The box a line that uses the value of box `sourceId` goes after: `anchor`, but never above the box that makes the value. */
export function notAboveSource(boxes: readonly Box[], anchor: Box, sourceId: number): Box {
	const source = boxes.find(box => box.id === sourceId);
	return source && boxes.indexOf(anchor) < boxes.indexOf(source) ? source : anchor;
}

/** A line that feeds an inlet goes before the box that reads it: if the anchor is that box or below it, take the box above it. */
export function notBelowTarget(boxes: readonly Box[], anchor: Box, targetId: number): Box {
	const target = boxes.findIndex(box => box.id === targetId);
	return target > 0 && boxes.indexOf(anchor) >= target ? boxes[target - 1] : anchor;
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
