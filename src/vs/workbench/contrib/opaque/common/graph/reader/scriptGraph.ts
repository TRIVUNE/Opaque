/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { Box, Graph } from '../graph.js';
import { languages, type LanguageTable } from '../languages.js';
import { collectCords, collectFunctions, readStatements } from './functionGraph.js';
import { functionName } from './names.js';
import { collectStatements } from './tree.js';

/**
 * The graph of a file's top-level statements (ADR 0002), read-only. It is drawn only when `offset` is outside every
 * function and some top-level statement is more than an import or a pass; else undefined, and the function graph is
 * drawn as before.
 */
export function buildScriptGraph(root: TreeSitter.Node, table: LanguageTable, offset: number): Graph | undefined {
	// Only a hand-written table is checked against the coverage table. A guessed one may miss the functions of a file (Elixir's def), and then its whole file would be drawn as script code (ADR 0002: a wrong graph is worse than none).
	if (!Object.values(languages).includes(table)) {
		return undefined;
	}
	const functions = collectFunctions(root, table);
	if (functions.some(fn => fn.startIndex <= offset && offset <= fn.endIndex)) {
		return undefined;
	}
	// A tag that opens the file (PHP's <?php) is no statement.
	const boxes: Box[] = [{ id: 0, label: 'in', start: 0, end: 0, inlets: [], outlets: [] }];
	boxes.push(...readStatements(withoutFunctions(collectStatements(root, table).filter(statement => !statement.type.endsWith('_tag')), functions.filter(fn => functionName(fn, table) !== '(anonymous)')), table, new Set(), false));
	if (!boxes.some(box => box.id > 0 && !box.noValue)) {
		return undefined;
	}
	return { name: '(top level)', boxes, cords: collectCords(boxes), script: true };
}

/**
 * The statements that hold no named function: a definition or a class with methods. File level draws those and the
 * cursor opens them. A callback has no name and stays: app.get('/', (req, res) => ...) is script code.
 * `functions` and `statements` are both in source order, so one sweep pairs them.
 */
function withoutFunctions(statements: TreeSitter.Node[], functions: TreeSitter.Node[]): TreeSitter.Node[] {
	let next = 0;
	return statements.filter(statement => {
		while (next < functions.length && functions[next].startIndex < statement.startIndex) {
			next++;
		}
		return !(next < functions.length && functions[next].startIndex < statement.endIndex);
	});
}
