/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Box, Cord, Graph } from './graph.ts';
import type { LanguageTable } from './languages.ts';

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
		for (const statement of collectStatements(body, table)) {
			const box: Box = {
				id: boxes.length,
				label: statementLabel(statement, table),
				start: statement.startIndex,
				end: statement.endIndex,
				inlets: collectInlets(statement, table, known),
				outlets: collectOutlets(statement, table),
			};
			box.outlets.forEach(name => known.add(name));
			boxes.push(box);
		}
	}

	return {
		name: functionName(fn, table),
		boxes,
		cords: collectCords(boxes),
	};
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

function statementLabel(statement: TreeSitter.Node, table: LanguageTable): string {
	const call = findCall(statement, table);
	let callee = call ? callCallee(call, table) : undefined;
	while (callee && table.calls.includes(callee.type)) {
		callee = callCallee(callee, table);
	}
	return callee ? callee.text : statement.text.split('\n')[0].slice(0, 40);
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
	forEachNode(statement, table, node => {
		for (const write of table.writes) {
			if (node.type !== write.type) {
				continue;
			}
			for (const target of node.childrenForFieldName(write.field)) {
				if (target) {
					collectIdentifierNames(target, table).forEach(name => pushUnique(outlets, name));
				}
			}
		}
	});
	return outlets;
}

function collectInlets(statement: TreeSitter.Node, table: LanguageTable, known: Set<string>): string[] {
	const written = new Set<number>();
	forEachNode(statement, table, node => {
		const writes = table.writes.filter(entry => entry.type === node.type);
		if (writes.length === 0 || table.readWrites?.includes(node.type)) {
			return;
		}
		for (const write of writes) {
			for (const target of node.childrenForFieldName(write.field)) {
				if (target) {
					collectIdentifiers(target, table).forEach(child => written.add(child.id));
				}
			}
		}
	});

	const inlets: string[] = [];
	forEachNode(statement, table, node => {
		if (table.identifiers.includes(node.type) && !written.has(node.id) && known.has(node.text)) {
			pushUnique(inlets, node.text);
		}
	});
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
