/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import { namedChildren } from './reader/tree.js';

/** The longest purpose text, in characters, including the `…` added when the text is cut. */
const MAX_PURPOSE_LENGTH = 120;

/** Comments that describe the licence or the copyright, not the file's purpose. */
const LICENCE_TEXT = /copyright|licen[cs]e|spdx/i;

/** Comment markers removed from the start of a line, longest first. */
const LEADING_MARKER = /^(\*\/|\/\*\*?|\/\/\/?|\*|#|--|;|"""|''')/;

/** Comment markers removed from the end of a line. */
const TRAILING_MARKER = /(\*\/|"""|''')$/;

/**
 * Finds a one-line purpose in a README: the first prose line, skipping headings, badges, HTML, rules and code
 * fences. When there is no prose, the text of the first heading is used.
 */
export function readmePurpose(text: string): string | undefined {
	let firstHeading: string | undefined;
	let inCodeFence = false;
	for (const rawLine of text.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (line.startsWith('```')) {
			inCodeFence = !inCodeFence;
			continue;
		}
		if (inCodeFence || !line) {
			continue;
		}
		if (line.startsWith('#')) {
			firstHeading ??= line.replace(/^#+\s*/, '').trim();
			continue;
		}
		if (isBadgeImageOrHtml(line) || /^[=-]+$/.test(line)) {
			continue;
		}
		return limitLength(line.replace(/[*_`]/g, '').trim());
	}
	return firstHeading ? limitLength(firstHeading) : undefined;
}

/**
 * Finds a one-line purpose in the comments at the top of a source file. Licence and copyright comments are
 * skipped; in each remaining comment the first non-empty line, without comment markers, is used.
 */
export function commentPurpose(comments: string[]): string | undefined {
	for (const comment of comments) {
		if (LICENCE_TEXT.test(comment)) {
			continue;
		}
		const line = firstTextLine(comment);
		if (line !== undefined) {
			return limitLength(line);
		}
	}
	return undefined;
}

/**
 * Finds the purpose of a source file: the comments at its top, or a Python docstring after them. A shebang line
 * is skipped, and the first node that is neither a comment nor a docstring ends the search.
 */
export function filePurpose(root: TreeSitter.Node): string | undefined {
	const topComments: string[] = [];
	let lastCommentRow = -2;
	for (const child of namedChildren(root)) {
		if (child.type.includes('comment')) {
			if (child.text.startsWith('#!')) {
				continue;
			}
			// Comments on adjacent lines are one comment, so a licence written as several `//` lines is skipped whole.
			if (child.startPosition.row === lastCommentRow + 1 && topComments.length > 0) {
				topComments[topComments.length - 1] += '\n' + child.text;
			} else {
				topComments.push(child.text);
			}
			lastCommentRow = child.endPosition.row;
			continue;
		}
		if (child.text.startsWith('"""') || child.text.startsWith('\'\'\'')) {
			topComments.push(child.text);
		}
		break;
	}
	return commentPurpose(topComments);
}

/** True for lines that start with a badge, an image or HTML, which are not prose. */
function isBadgeImageOrHtml(line: string): boolean {
	return line.startsWith('[![') || line.startsWith('![') || line.startsWith('<');
}

/** The first line of a comment that has text left after its markers are removed. */
function firstTextLine(comment: string): string | undefined {
	for (const rawLine of comment.split(/\r?\n/)) {
		const text = withoutCommentMarkers(rawLine);
		if (text) {
			return text;
		}
	}
	return undefined;
}

/** Removes one comment marker from each end of a line, then trims it. */
function withoutCommentMarkers(rawLine: string): string {
	return rawLine
		.trim()
		.replace(LEADING_MARKER, '')
		.replace(TRAILING_MARKER, '')
		.trim();
}

/** Cuts text to the maximum length, ending a cut text with `…`. */
function limitLength(text: string): string {
	if (text.length <= MAX_PURPOSE_LENGTH) {
		return text;
	}
	return `${text.slice(0, MAX_PURPOSE_LENGTH - 1)}…`;
}
