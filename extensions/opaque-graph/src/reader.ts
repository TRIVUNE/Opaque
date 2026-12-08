/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Box, Branch, Cord, Graph } from './graph.ts';
import type { LanguageTable } from './languages.ts';

// Node type names of statements that hold branches, matched generically in every language.
const CONTROL_TYPES = /(^|_)(if|unless|for|foreach|while|until|do|loop|repeat|switch|match|case|select|try|begin)(_|$)|^conditional$/;

// Node type names of clauses that hold a branch's statements directly, without a block.
const BRANCH_CLAUSE_TYPES = /(^|_)(case|default|when|arm|catch|except|rescue|else|elif)(_|$)|_clause$/;

// Fields that hold a loop's variable names, so those identifiers are not inlets or outlets.
const LOOP_VARIABLE_FIELDS = ['left', 'pattern', 'name'];

// Fields that hold the expression a control statement tests, not a loop variable binding.
const TESTED_FIELDS = ['condition', 'value'];

// Fields on a branch clause that hold its label, not its statements.
const CLAUSE_LABEL_FIELDS = ['value', 'pattern', 'condition', 'parameter'];

let parserConstructor: typeof TreeSitter.Parser | undefined;

let parserInitialization: Promise<void> | undefined;

const loadedLanguages = new Map<string, Promise<TreeSitter.Language>>();

/**
 * Initializes the Tree-sitter parser once and loads a grammar from the first folder in `wasmDirs` that has it.
 * Parser.init and Language.load mutate process-global WASM state, so both are cached by grammar.
 */
export async function loadLanguage(wasmDirs: string[], grammar: string): Promise<TreeSitter.Language> {
	const cached = loadedLanguages.get(grammar);
	if (cached) {
		return cached;
	}
	const loading = loadGrammar(wasmDirs, grammar);
	loadedLanguages.set(grammar, loading);
	return loading;
}

async function loadGrammar(wasmDirs: string[], grammar: string): Promise<TreeSitter.Language> {
	const { default: TreeSitterRuntime } = await import('@vscode/tree-sitter-wasm');
	parserConstructor ??= TreeSitterRuntime.Parser;
	parserInitialization ??= TreeSitterRuntime.Parser.init({
		locateFile: () => path.join(wasmDirs[0], 'tree-sitter.wasm')
	});
	await parserInitialization;
	const grammarPath = await resolveGrammarPath(wasmDirs, grammar);
	const grammarWasm = await fs.promises.readFile(grammarPath);
	return TreeSitterRuntime.Language.load(new Uint8Array(grammarWasm.buffer, grammarWasm.byteOffset, grammarWasm.byteLength));
}

async function resolveGrammarPath(wasmDirs: string[], grammar: string): Promise<string> {
	for (const dir of wasmDirs) {
		const candidate = path.join(dir, `tree-sitter-${grammar}.wasm`);
		try {
			await fs.promises.access(candidate);
			return candidate;
		} catch {
			// try next folder
		}
	}
	return path.join(wasmDirs[0], `tree-sitter-${grammar}.wasm`);
}

/**
 * Reads the graph of the function containing `offset`, or of the first function in the file.
 * `offset` is not inside any function when it is before the first one or between functions.
 */
export function readGraph(source: string, language: TreeSitter.Language, table: LanguageTable, offset: number): Graph | undefined {
	if (!parserConstructor) {
		return undefined;
	}
	const parser = new parserConstructor();
	try {
		parser.setLanguage(language);
		const tree = parser.parse(source);
		if (!tree) {
			return undefined;
		}
		return buildGraph(tree.rootNode, table, offset);
	} finally {
		parser.delete();
	}
}

function buildGraph(root: TreeSitter.Node, table: LanguageTable, offset: number): Graph | undefined {
	const functions = collectFunctions(root, table);
	if (functions.length === 0) {
		return undefined;
	}
	const fn = selectFunction(functions, offset);
	const body = fn.childForFieldName(table.body ?? 'body');
	const parameterList = findParameterList(fn, body, table);

	const boxes: Box[] = [{
		id: 0,
		label: 'in',
		start: parameterList?.startIndex ?? fn.startIndex,
		end: parameterList?.endIndex ?? fn.startIndex,
		inlets: [],
		outlets: parameterList ? collectParameterNames(parameterList, table) : collectPositionalParameters(fn, body, table),
	}];
	const known = new Set(boxes[0].outlets);

	if (body) {
		boxes.push(...readStatements(collectStatements(body, table), table, known));
	}

	return {
		name: functionName(fn, table),
		boxes,
		cords: collectCords(boxes),
	};
}

/** Reads a statement list into boxes 1..n, adding their outlets to `known`. */
function readStatements(statements: TreeSitter.Node[], table: LanguageTable, known: Set<string>): Box[] {
	const boxes: Box[] = [];
	for (const statement of statements) {
		const control = controlNode(statement, table);
		if (control) {
			const box = readControlBox(boxes.length + 1, control, table, known);
			boxes.push(box);
			box.outlets.forEach(name => known.add(name));
			continue;
		}

		const outlets = collectOutlets(statement, table);
		const calls = collectCalls(statement, table);
		const value = calls.roots.length === 1 && isStatementValue(statement, calls.roots[0].node, table) ? calls.roots[0] : undefined;

		for (const call of calls.order) {
			boxes.push({
				id: boxes.length + 1,
				label: statementLabel(call.node, table),
				start: call.node.startIndex,
				end: call.node.endIndex,
				inlets: collectCallInlets(call, table, known, calls.boxed),
				outlets: call === value ? outlets : [firstLineText(call.node)],
			});
		}

		if (!value) {
			boxes.push({
				id: boxes.length + 1,
				label: firstLineText(statement),
				start: statement.startIndex,
				end: statement.endIndex,
				inlets: collectExpressionInlets(statement, table, known, calls.roots),
				outlets,
			});
		}

		outlets.forEach(name => known.add(name));
	}
	return boxes;
}

function controlNode(statement: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | undefined {
	const children = namedChildren(statement);
	const candidates = children.length === 1 ? [statement, children[0]] : [statement];
	for (const candidate of candidates) {
		if (CONTROL_TYPES.test(candidate.type) && containsBranch(candidate, table)) {
			return candidate;
		}
	}
	return undefined;
}

function containsBranch(node: TreeSitter.Node, table: LanguageTable): boolean {
	return namedChildren(node).some(child =>
		!table.functions.includes(child.type)
		&& (table.blocks.includes(child.type) || isBranchClause(child, table) || containsBranch(child, table))
	);
}

function isBranchClause(node: TreeSitter.Node, table: LanguageTable): boolean {
	return BRANCH_CLAUSE_TYPES.test(node.type) && clauseStatements(node).some(statement => !table.blocks.includes(statement.type));
}

function clauseStatements(clause: TreeSitter.Node): TreeSitter.Node[] {
	return namedChildren(clause).filter((_child, index) => {
		const field = clause.fieldNameForNamedChild(index);
		return field === null || !CLAUSE_LABEL_FIELDS.includes(field);
	});
}

interface BranchNode {
	name: string;
	node: TreeSitter.Node;
}

function collectBranchNodes(control: TreeSitter.Node, table: LanguageTable): BranchNode[] {
	const branches: BranchNode[] = [];
	const walk = (parent: TreeSitter.Node, name?: string): void => {
		const children = namedChildren(parent);
		// A control node with a block branch has blocks, not clauses: its other children are its header.
		const hasBlockChild = children.some(child => table.blocks.includes(child.type));
		children.forEach((child, index) => {
			const outerName = name ?? parent.fieldNameForNamedChild(index) ?? undefined;
			if (!hasBlockChild && isBranchClause(child, table)) {
				// A clause names itself: its statements sit directly inside it.
				branches.push({ name: child.type, node: child });
			} else if (table.blocks.includes(child.type)) {
				branches.push({ name: outerName ?? child.type, node: child });
			} else {
				const nested = controlNode(child, table);
				if (nested && containsBlock(nested, table)) {
					branches.push({ name: outerName ?? nested.type, node: nested });
				} else {
					walk(child, outerName);
				}
			}
		});
	};
	walk(control);
	return branches;
}

function containsBlock(node: TreeSitter.Node, table: LanguageTable): boolean {
	return namedChildren(node).some(child =>
		!table.functions.includes(child.type) && (table.blocks.includes(child.type) || containsBlock(child, table))
	);
}

function collectLoopVariables(control: TreeSitter.Node, table: LanguageTable, excluded: Set<number>): TreeSitter.Node[] {
	const variables: TreeSitter.Node[] = [];
	const visit = (node: TreeSitter.Node, underLoopField: boolean): void => {
		if (excluded.has(node.id)) {
			return;
		}
		if (underLoopField && table.identifiers.includes(node.type)) {
			variables.push(node);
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

function readControlBox(id: number, control: TreeSitter.Node, table: LanguageTable, known: Set<string>): Box {
	const branchNodes = collectBranchNodes(control, table);
	const loopVariables = collectLoopVariables(control, table, new Set(branchNodes.map(branch => branch.node.id)));
	const loopVariableNames = loopVariables.map(variable => variable.text);
	const loopVariableIds = new Set(loopVariables.map(variable => variable.id));
	return {
		id,
		label: firstLineText(control),
		start: control.startIndex,
		end: control.endIndex,
		inlets: collectReadInlets(control, table, known, node => loopVariableIds.has(node.id)),
		outlets: collectOutlets(control, table).filter(name => !loopVariableNames.includes(name)),
		kind: 'control',
		branches: branchNodes.map(branch => readBranch(branch, table, known, loopVariableNames)),
	};
}

function readBranch(branch: BranchNode, table: LanguageTable, known: Set<string>, loopVariables: string[]): Branch {
	const statements = table.blocks.includes(branch.node.type)
		? collectStatements(branch.node, table)
		: isBranchClause(branch.node, table)
			? clauseStatements(branch.node)
			: [branch.node];
	const outlets = collectBranchInlets(statements, table, loopVariables, known);
	const boxes: Box[] = [{ id: 0, label: 'in', start: branch.node.startIndex, end: branch.node.startIndex, inlets: [], outlets }];
	boxes.push(...readStatements(statements, table, new Set(outlets)));
	return { name: branch.name, graph: { name: branch.name, boxes, cords: collectCords(boxes) } };
}

function collectBranchInlets(statements: TreeSitter.Node[], table: LanguageTable, loopVariables: string[], known: Set<string>): string[] {
	const loopNames = new Set(loopVariables);
	const loopInlets: string[] = [];
	const outerInlets: string[] = [];
	for (const statement of statements) {
		collectReadInlets(statement, table, loopNames, () => false).forEach(name => pushUnique(loopInlets, name));
		for (const name of collectReadInlets(statement, table, known, () => false)) {
			if (!loopNames.has(name)) {
				pushUnique(outerInlets, name);
			}
		}
	}
	return loopInlets.concat(outerInlets);
}

function collectFunctions(root: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const functions: TreeSitter.Node[] = [];
	const visit = (node: TreeSitter.Node): void => {
		if (table.functions.includes(node.type)) {
			functions.push(node);
		}
		namedChildren(node).forEach(visit);
	};
	visit(root);
	return functions;
}

function selectFunction(functions: TreeSitter.Node[], offset: number): TreeSitter.Node {
	let innermost: TreeSitter.Node | undefined;
	for (const fn of functions) {
		if (fn.startIndex <= offset && offset <= fn.endIndex && (!innermost || fn.endIndex - fn.startIndex < innermost.endIndex - innermost.startIndex)) {
			innermost = fn;
		}
	}
	return innermost ?? functions[0];
}

function findParameterList(fn: TreeSitter.Node, body: TreeSitter.Node | null, table: LanguageTable): TreeSitter.Node | undefined {
	let result: TreeSitter.Node | undefined;
	const visit = (node: TreeSitter.Node): void => {
		for (const child of namedChildren(node)) {
			if (result || child.id === body?.id) {
				continue;
			}
			if (table.parameterLists.includes(child.type)) {
				result = child;
				return;
			}
			visit(child);
		}
	};
	visit(fn);
	return result;
}

function collectParameterNames(parameterList: TreeSitter.Node, table: LanguageTable): string[] {
	const names: string[] = [];
	for (const parameter of namedChildren(parameterList)) {
		for (const name of parameterNames(parameter, table)) {
			names.push(name);
		}
	}
	return names;
}

function collectPositionalParameters(fn: TreeSitter.Node, body: TreeSitter.Node | null, table: LanguageTable): string[] {
	if (!table.positionalParameters || !body) {
		return [];
	}
	const pattern = new RegExp(table.positionalParameters);
	const names: string[] = [];
	const visit = (node: TreeSitter.Node): void => {
		if (node.id !== fn.id && table.functions.includes(node.type)) {
			return;
		}
		if (table.identifiers.includes(node.type) && pattern.test(node.text)) {
			pushUnique(names, node.text);
		}
		for (const child of namedChildren(node)) {
			visit(child);
		}
	};
	visit(body);
	return names;
}

function parameterNames(parameter: TreeSitter.Node, table: LanguageTable): string[] {
	if (table.identifiers.includes(parameter.type)) {
		return [parameter.text];
	}
	for (const field of ['pattern', 'name', 'declarator']) {
		const candidates = parameter.childrenForFieldName(field).filter((child): child is TreeSitter.Node => child !== null);
		if (candidates.length === 0) {
			continue;
		}
		const names: string[] = [];
		for (const candidate of candidates) {
			const name = declaratorName(candidate, table);
			if (name) {
				names.push(name);
			}
		}
		if (names.length > 0) {
			return names;
		}
	}
	return [];
}

function functionName(fn: TreeSitter.Node, table: LanguageTable): string {
	const name = fn.childForFieldName('name');
	if (name) {
		return declaratorName(name, table) ?? name.text;
	}
	const declarator = fn.childForFieldName('declarator');
	if (declarator) {
		const resolved = declaratorName(declarator, table);
		if (resolved) {
			return resolved;
		}
	}
	return '(anonymous)';
}

function declaratorName(node: TreeSitter.Node, table: LanguageTable): string | undefined {
	let candidate: TreeSitter.Node | null = node;
	while (candidate) {
		if (table.identifiers.includes(candidate.type)) {
			return candidate.text;
		}
		candidate = candidate.childForFieldName('declarator');
	}
	return undefined;
}

function collectStatements(body: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	let statements = table.blocks.includes(body.type) ? namedChildren(body) : [body];
	while (statements.length === 1 && table.bodyWrappers.includes(statements[0].type)) {
		statements = namedChildren(statements[0]);
	}
	return statements.filter(statement => !statement.type.includes('comment'));
}

interface CallTree {
	node: TreeSitter.Node;
	children: CallTree[];
}

interface CallTrees {
	order: CallTree[];
	roots: CallTree[];
	boxed: Set<number>;
}

function collectCalls(statement: TreeSitter.Node, table: LanguageTable): CallTrees {
	const calls: TreeSitter.Node[] = [];
	forEachNode(statement, table, node => {
		if (table.calls.includes(node.type)) {
			calls.push(node);
		}
	});

	// A callee that is itself a call is a curried call: only its outermost call gets a box.
	const merged = new Set<number>();
	for (const call of calls) {
		let callee = callCallee(call, table);
		while (callee && table.calls.includes(callee.type)) {
			merged.add(callee.id);
			callee = callCallee(callee, table);
		}
	}

	const boxed = calls.filter(call => !merged.has(call.id)).sort((first, second) => first.startIndex - second.startIndex || second.endIndex - first.endIndex);
	const trees = new Map<number, CallTree>();
	for (const call of boxed) {
		trees.set(call.id, { node: call, children: [] });
	}

	const roots: CallTree[] = [];
	for (const call of boxed) {
		const tree = trees.get(call.id);
		if (!tree) {
			continue;
		}
		let parent: CallTree | undefined;
		for (const candidate of boxed) {
			if (candidate.id !== call.id && candidate.startIndex <= call.startIndex && call.endIndex <= candidate.endIndex) {
				const candidateTree = trees.get(candidate.id);
				if (candidateTree && (!parent || candidate.endIndex - candidate.startIndex < parent.node.endIndex - parent.node.startIndex)) {
					parent = candidateTree;
				}
			}
		}
		if (parent) {
			parent.children.push(tree);
		} else {
			roots.push(tree);
		}
	}

	const order: CallTree[] = [];
	const flatten = (tree: CallTree): void => {
		tree.children.forEach(flatten);
		order.push(tree);
	};
	roots.forEach(flatten);
	return { order, roots, boxed: new Set(boxed.map(call => call.id)) };
}

function isStatementValue(statement: TreeSitter.Node, call: TreeSitter.Node, table: LanguageTable): boolean {
	const excluded = new Set<number>();
	forEachNode(call, table, node => excluded.add(node.id));
	for (const target of collectWriteTargets(statement, table)) {
		forEachNode(target, table, node => excluded.add(node.id));
	}
	return !hasNamedLeafOutside(statement, excluded, table);
}

function hasNamedLeafOutside(node: TreeSitter.Node, excluded: Set<number>, table: LanguageTable): boolean {
	if (excluded.has(node.id)) {
		return false;
	}
	const children = namedChildren(node);
	if (children.length === 0) {
		return true;
	}
	for (const child of children) {
		if (table.functions.includes(child.type)) {
			continue;
		}
		if (node.childrenForFieldName('type').some(typeChild => typeChild?.id === child.id)) {
			continue;
		}
		if (hasNamedLeafOutside(child, excluded, table)) {
			return true;
		}
	}
	return false;
}

function statementLabel(statement: TreeSitter.Node, table: LanguageTable): string {
	const call = findCall(statement, table);
	let callee = call ? callCallee(call, table) : undefined;
	while (callee && table.calls.includes(callee.type)) {
		callee = callCallee(callee, table);
	}
	return callee ? callee.text : firstLineText(statement);
}

function firstLineText(node: TreeSitter.Node): string {
	return node.text.split('\n')[0].slice(0, 40);
}

function callCallee(call: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | undefined {
	const named = call.childForFieldName(table.callee);
	if (named) {
		return named;
	}
	for (const field of ['function', 'method', 'name']) {
		const fallback = call.childForFieldName(field);
		if (fallback) {
			return fallback;
		}
	}
	return undefined;
}

function findCall(node: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | undefined {
	if (table.calls.includes(node.type)) {
		return node;
	}
	for (const child of namedChildren(node)) {
		const call = findCall(child, table);
		if (call) {
			return call;
		}
	}
	return undefined;
}

function collectOutlets(statement: TreeSitter.Node, table: LanguageTable): string[] {
	const outlets: string[] = [];
	for (const target of collectWriteTargets(statement, table)) {
		collectIdentifierNames(target, table).forEach(name => pushUnique(outlets, name));
	}
	return outlets;
}

function collectWriteTargets(statement: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const targets: TreeSitter.Node[] = [];
	forEachNode(statement, table, node => {
		for (const write of table.writes) {
			if (node.type !== write.type) {
				continue;
			}
			for (const target of node.childrenForFieldName(write.field)) {
				if (target) {
					targets.push(target);
				}
			}
		}
	});
	return targets;
}

function collectWrittenIdentifiers(node: TreeSitter.Node, table: LanguageTable): Set<number> {
	const written = new Set<number>();
	forEachNode(node, table, current => {
		const writes = table.writes.filter(entry => entry.type === current.type);
		if (writes.length === 0 || table.readWrites?.includes(current.type)) {
			return;
		}
		for (const write of writes) {
			for (const target of current.childrenForFieldName(write.field)) {
				if (target) {
					collectIdentifiers(target, table).forEach(child => written.add(child.id));
				}
			}
		}
	});
	return written;
}

function collectCallInlets(call: CallTree, table: LanguageTable, known: Set<string>, boxed: Set<number>): string[] {
	const inlets = collectReadInlets(call.node, table, known, node => node.id !== call.node.id && boxed.has(node.id));
	for (const child of call.children) {
		pushUnique(inlets, firstLineText(child.node));
	}
	return inlets;
}

function collectExpressionInlets(statement: TreeSitter.Node, table: LanguageTable, known: Set<string>, roots: CallTree[]): string[] {
	const inlets = collectReadInlets(statement, table, known, node => table.calls.includes(node.type));
	for (const root of roots) {
		pushUnique(inlets, firstLineText(root.node));
	}
	return inlets;
}

function collectReadInlets(node: TreeSitter.Node, table: LanguageTable, known: Set<string>, skip: (node: TreeSitter.Node) => boolean): string[] {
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

function collectIdentifierNames(node: TreeSitter.Node, table: LanguageTable): string[] {
	return collectIdentifiers(node, table).map(identifier => identifier.text);
}

function collectIdentifiers(node: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const identifiers: TreeSitter.Node[] = [];
	if (table.identifiers.includes(node.type)) {
		identifiers.push(node);
	}
	for (const child of namedChildren(node)) {
		identifiers.push(...collectIdentifiers(child, table));
	}
	return identifiers;
}

function collectCords(boxes: Box[]): Cord[] {
	const cords: Cord[] = [];
	for (const box of boxes.slice(1)) {
		for (const name of box.inlets) {
			for (let from = box.id - 1; from >= 0; from--) {
				if (boxes[from].outlets.includes(name)) {
					cords.push({ from, to: box.id, name });
					break;
				}
			}
		}
	}
	return cords;
}

function forEachNode(node: TreeSitter.Node, table: LanguageTable, visit: (node: TreeSitter.Node) => void): void {
	visit(node);
	for (const child of namedChildren(node)) {
		if (table.functions.includes(child.type)) {
			continue;
		}
		forEachNode(child, table, visit);
	}
}

function pushUnique(names: string[], name: string): void {
	if (!names.includes(name)) {
		names.push(name);
	}
}

function namedChildren(node: TreeSitter.Node): TreeSitter.Node[] {
	return node.namedChildren.filter((child): child is TreeSitter.Node => child !== null);
}
