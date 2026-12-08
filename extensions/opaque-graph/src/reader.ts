/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Box, Branch, Cord, ExitKind, Graph } from './graph.ts';
import type { LanguageTable } from './languages.ts';

// Node type names of statements that hold branches, matched generically in every language.
const CONTROL_TYPES = /(^|_)(if|unless|for|foreach|while|until|do|loop|repeat|switch|match|case|select|try|begin)(_|$)|^conditional$/;

// Node type names of statements that leave the current place early.
const EXIT_TYPES = /^(return|throw|raise|break|continue|next)(_statement|_expression)?$/;

// Exit kind for each exit type prefix; raise and next are other languages' spellings.
const EXIT_KINDS: Record<string, ExitKind> = {
	return: 'return',
	throw: 'throw',
	raise: 'throw',
	break: 'break',
	continue: 'continue',
	next: 'continue',
};

// Fields that hold a property name on a write target, not a variable that is written.
const PROPERTY_FIELDS = ['property', 'attribute', 'field', 'name'];

// Fields of a callee that hold the receiver of a method call.
const RECEIVER_FIELDS = ['object', 'receiver', 'operand', 'value', 'argument', 'expression'];

// Fields of a branch clause that hold the branch's own variables.
const CLAUSE_VARIABLE_FIELDS = ['parameter', 'pattern', 'name'];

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
	return buildFunctionGraph(selectFunction(functions, offset), table, []);
}

/** Builds the graph of one function: box 0 holds its parameters and captured variables, then its statements. */
function buildFunctionGraph(fn: TreeSitter.Node, table: LanguageTable, captured: string[]): Graph {
	const body = functionBody(fn, table);
	const parameterList = findParameterList(fn, body, table);
	const parameter = parameterList ? undefined : fn.childForFieldName('parameter');
	const parameters = parameterList
		? collectParameterNames(parameterList, table)
		: parameter
			? parameterNames(parameter, table)
			: collectPositionalParameters(fn, body, table);
	// A method receiver written before the name (Go's (m *M)) is an input like self.
	const receiver = fn.childForFieldName('receiver');
	const outlets = receiver && receiver.id !== parameterList?.id && table.parameterLists.includes(receiver.type)
		? collectParameterNames(receiver, table).concat(parameters)
		: parameters.slice();
	captured.forEach(name => pushUnique(outlets, name));

	const boxes: Box[] = [{
		id: 0,
		label: 'in',
		start: parameterList?.startIndex ?? parameter?.startIndex ?? fn.startIndex,
		end: parameterList?.endIndex ?? parameter?.endIndex ?? fn.startIndex,
		inlets: [],
		outlets,
	}];
	const known = new Set(boxes[0].outlets);

	if (body) {
		boxes.push(...readStatements(collectStatements(body, table), table, known, false));
	}

	return {
		name: functionName(fn, table),
		boxes,
		cords: collectCords(boxes),
	};
}

/** Reads a statement list into boxes 1..n, adding their outlets to `known`. `inBranch` gives exits to statements. */
function readStatements(statements: TreeSitter.Node[], table: LanguageTable, known: Set<string>, inBranch: boolean): Box[] {
	const boxes: Box[] = [];
	for (const statement of statements) {
		if (table.functions.includes(statement.type)) {
			const box = readFunctionBox(boxes.length + 1, statement, table, known);
			boxes.push(box);
			box.outlets.forEach(name => known.add(name));
			continue;
		}

		const control = controlNode(statement, table);
		if (control) {
			const box = readControlBox(boxes.length + 1, control, table, known);
			boxes.push(box);
			box.outlets.forEach(name => known.add(name));
			continue;
		}

		const firstBox = boxes.length;
		const outlets = collectOutlets(statement, table);
		const calls = collectCalls(statement, table);
		const functions = collectFunctionNodes(statement, table);
		const value = calls.roots.length === 1 && isStatementValue(statement, calls.roots[0].node, table) ? calls.roots[0] : undefined;
		const propertyInlets = collectPropertyWriteInlets(statement, table);
		const functionResults = new Map<number, string[]>();
		const freeFunctionResults: string[] = [];

		for (const component of orderComponents(calls, functions)) {
			if (component.fn) {
				const box = readFunctionBox(boxes.length + 1, component.fn, table, known);
				boxes.push(box);
				const name = box.outlets[0];
				const call = containingCall(component.fn, calls);
				if (call) {
					const results = functionResults.get(call.id) ?? [];
					pushUnique(results, name);
					functionResults.set(call.id, results);
				} else {
					pushUnique(freeFunctionResults, name);
				}
				continue;
			}
			const call = component.call;
			if (!call) {
				continue;
			}
			const inlets = collectCallInlets(call, table, known, calls.boxed);
			if (call === value) {
				propertyInlets.forEach(name => pushUnique(inlets, name));
			}
			(functionResults.get(call.node.id) ?? []).forEach(name => pushUnique(inlets, name));
			const callOutlets = call === value ? outlets.slice() : [firstLineText(call.node)];
			if (call === value && outlets.length === 0) {
				const receiver = callReceiverRoot(call.node, table);
				if (receiver && known.has(receiver)) {
					pushUnique(callOutlets, receiver);
				}
			}
			boxes.push({
				id: boxes.length + 1,
				label: statementLabel(call.node, table),
				start: call.node.startIndex,
				end: call.node.endIndex,
				inlets,
				outlets: callOutlets,
			});
		}

		if (!value) {
			const inlets = collectExpressionInlets(statement, table, known, calls.roots);
			propertyInlets.forEach(name => pushUnique(inlets, name));
			freeFunctionResults.forEach(name => pushUnique(inlets, name));
			boxes.push({
				id: boxes.length + 1,
				label: firstLineText(statement),
				start: statement.startIndex,
				end: statement.endIndex,
				inlets,
				outlets,
			});
		}

		outlets.forEach(name => known.add(name));

		if (inBranch && boxes.length > firstBox) {
			const kind = exitKind(statement);
			if (kind) {
				boxes[boxes.length - 1].exit = kind;
			}
		}
	}
	return boxes;
}

function controlNode(statement: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | undefined {
	const children = namedChildren(statement);
	const candidates = children.length === 1 ? [statement, children[0]] : [statement];
	for (const candidate of candidates) {
		if (CONTROL_TYPES.test(candidate.type) && (containsBranch(candidate, table) || looseStatements(candidate, table).length > 0)) {
			return candidate;
		}
	}
	return undefined;
}

function containsBranch(node: TreeSitter.Node, table: LanguageTable): boolean {
	return namedChildren(node).some((child, index) =>
		!table.functions.includes(child.type)
		&& (table.blocks.includes(child.type) || isBranchClause(child, table) || isStatementBranch(node, index, table) || containsBranch(child, table))
	);
}

/** Statements sitting directly in a control node, with no block and no field (Bash's if ...; then a; b; fi). */
function looseStatements(control: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const children = namedChildren(control);
	if (children.some(child => table.blocks.includes(child.type))) {
		return [];
	}
	return children.filter((child, index) => control.fieldNameForNamedChild(index) === null
		&& !BRANCH_CLAUSE_TYPES.test(child.type) && !table.functions.includes(child.type));
}

// Fields of a control node that hold what runs, as opposed to its condition or header.
const BRANCH_FIELDS = ['consequence', 'alternative', 'body'];

/** A single statement without braces in a branch field: if (x) return; or Ruby's return x if y. */
function isStatementBranch(parent: TreeSitter.Node, index: number, table: LanguageTable): boolean {
	const child = parent.namedChild(index);
	const field = parent.fieldNameForNamedChild(index);
	return child !== null && field !== null && BRANCH_FIELDS.includes(field)
		&& !table.blocks.includes(child.type) && !BRANCH_CLAUSE_TYPES.test(child.type) && !containsBlock(child, table);
}

function isBranchClause(node: TreeSitter.Node, table: LanguageTable): boolean {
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
function clauseStatements(clause: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const body = labelBody(clause);
	if (!body) {
		return directStatements(clause);
	}
	return table.blocks.includes(body.type) ? collectStatements(body, table) : [body];
}

interface BranchNode {
	name: string;
	node: TreeSitter.Node;
	clause?: TreeSitter.Node;
	statements?: TreeSitter.Node[];
}

function collectBranchNodes(control: TreeSitter.Node, table: LanguageTable): BranchNode[] {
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
			if (table.functions.includes(child.type) || looseIds.has(child.id)) {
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
	const branches = branchNodes.map(branch => readBranch(branch, table, known, loopVariableNames));
	const exits = collectExits(branches.flatMap(branch => branch.graph.boxes));
	const box: Box = {
		id,
		label: firstLineText(control),
		start: control.startIndex,
		end: control.endIndex,
		inlets: collectReadInlets(control, table, known, node => loopVariableIds.has(node.id)),
		outlets: collectOutlets(control, table).filter(name => !loopVariableNames.includes(name)),
		kind: 'control',
		branches,
	};
	if (exits.length > 0) {
		box.exits = exits;
	}
	return box;
}

function collectExits(boxes: Box[]): ExitKind[] {
	const exits: ExitKind[] = [];
	for (const box of boxes) {
		if (box.exit) {
			pushUnique(exits, box.exit);
		}
		box.exits?.forEach(kind => pushUnique(exits, kind));
	}
	return exits;
}

function readBranch(branch: BranchNode, table: LanguageTable, known: Set<string>, loopVariables: string[]): Branch {
	const statements = branch.statements ?? (table.blocks.includes(branch.node.type)
		? collectStatements(branch.node, table)
		: isBranchClause(branch.node, table)
			? clauseStatements(branch.node, table)
			: [branch.node]);
	const ownVariables = branch.clause ? clauseVariables(branch.clause, table) : [];
	const outlets = ownVariables.concat(collectBranchInlets(statements, table, loopVariables, known));
	const boxes: Box[] = [{ id: 0, label: 'in', start: branch.node.startIndex, end: branch.node.startIndex, inlets: [], outlets }];
	boxes.push(...readStatements(statements, table, new Set(outlets), true));
	return { name: branch.name, graph: { name: branch.name, boxes, cords: collectCords(boxes) } };
}

function clauseVariables(clause: TreeSitter.Node, table: LanguageTable): string[] {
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

function exitKind(statement: TreeSitter.Node): ExitKind | undefined {
	const children = namedChildren(statement);
	const candidates = children.length === 1 ? [statement, children[0]] : [statement];
	for (const candidate of candidates) {
		const match = EXIT_TYPES.exec(candidate.type);
		if (match) {
			return EXIT_KINDS[match[1]];
		}
	}
	// Some grammars wrap every exit in one node type and tell them apart by the keyword (PowerShell's flow_control_statement).
	const keyword = statement.child(0);
	return keyword && !keyword.isNamed && Object.hasOwn(EXIT_KINDS, keyword.text) ? EXIT_KINDS[keyword.text] : undefined;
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
	const named = fn.childForFieldName('parameters');
	if (named && table.parameterLists.includes(named.type)) {
		return named;
	}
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
	let hasField = false;
	for (const field of ['pattern', 'name', 'declarator']) {
		const candidates = parameter.childrenForFieldName(field).filter((child): child is TreeSitter.Node => child !== null);
		if (candidates.length === 0) {
			continue;
		}
		hasField = true;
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
	if (!hasField) {
		const children = namedChildren(parameter);
		const last = children[children.length - 1];
		if (last) {
			const name = declaratorName(last, table);
			if (name) {
				return [name];
			}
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
	// Grammars without a name field keep the name in a node of its own (PowerShell's function_name).
	const nameNode = namedChildren(fn).find(child => child.type.endsWith('_name'));
	return nameNode?.text ?? '(anonymous)';
}

/**
 * Resolves the variable or function name held by a declarator node by following `declarator` fields.
 * When a node has no `declarator` field, continues with its only named child, unless that child is a parameter list.
 * When no identifier type is found, returns the text of the innermost node reached, unless that node is the starting node.
 */
function declaratorName(node: TreeSitter.Node, table: LanguageTable): string | undefined {
	let candidate: TreeSitter.Node | null = node;
	let innermost = node;
	while (candidate) {
		if (table.identifiers.includes(candidate.type)) {
			return candidate.text;
		}
		innermost = candidate;
		const next = candidate.childForFieldName('declarator');
		if (next) {
			candidate = next;
			continue;
		}
		const children = namedChildren(candidate);
		// A lambda's declarator holds only its parameter list: a parameter is not the lambda's name.
		candidate = children.length === 1 && !table.parameterLists.includes(children[0].type) ? children[0] : null;
	}
	if (innermost !== node) {
		return innermost.text;
	}
	return undefined;
}

function collectStatements(body: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	let statements = table.blocks.includes(body.type) ? namedChildren(body) : [body];
	while (statements.length === 1 && table.bodyWrappers.includes(statements[0].type)) {
		statements = namedChildren(statements[0]);
	}
	return statements.filter(statement => !statement.type.includes('comment') && statement.type !== 'empty_statement');
}

/** The body of a function: its body field, or else its last block child (grammars without a body field). */
function functionBody(fn: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | null {
	return fn.childForFieldName(table.body ?? 'body') ?? namedChildren(fn).reverse().find(child => table.blocks.includes(child.type)) ?? null;
}

/** The targets of a write: the children in the table's field, or else its children of that node type (grammars without fields). */
function writeTargetNodes(node: TreeSitter.Node, field: string): TreeSitter.Node[] {
	const targets = node.childrenForFieldName(field).filter((child): child is TreeSitter.Node => child !== null);
	return targets.length > 0 ? targets : namedChildren(node).filter(child => child.type === field);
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

interface Component {
	node: TreeSitter.Node;
	call?: CallTree;
	fn?: TreeSitter.Node;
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

/** Collects the function nodes a statement holds, without descending into each function's own body. */
function collectFunctionNodes(statement: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const functions: TreeSitter.Node[] = [];
	const visit = (node: TreeSitter.Node): void => {
		if (table.functions.includes(node.type)) {
			functions.push(node);
			return;
		}
		namedChildren(node).forEach(visit);
	};
	visit(statement);
	return functions;
}

/** Puts call and function boxes in post-order: a nested box comes before the box that contains it. */
function orderComponents(calls: CallTrees, functions: TreeSitter.Node[]): Component[] {
	const order: Component[] = calls.order.map(call => ({ node: call.node, call }));
	const sorted = functions.slice().sort((first, second) => first.startIndex - second.startIndex || second.endIndex - first.endIndex);
	for (const fn of sorted) {
		const call = containingCall(fn, calls);
		const index = call ? order.findIndex(component => component.node.id === call.id) : -1;
		order.splice(index < 0 ? order.length : index, 0, { node: fn, fn });
	}
	return order;
}

function containingCall(fn: TreeSitter.Node, calls: CallTrees): TreeSitter.Node | undefined {
	let innermost: TreeSitter.Node | undefined;
	for (const call of calls.order) {
		if (call.node.startIndex <= fn.startIndex && fn.endIndex <= call.node.endIndex) {
			if (!innermost || call.node.endIndex - call.node.startIndex < innermost.endIndex - innermost.startIndex) {
				innermost = call.node;
			}
		}
	}
	return innermost;
}

/** Builds the box of a function used as a value; its body is the inner graph and its captured variables are the inlets. */
function readFunctionBox(id: number, fn: TreeSitter.Node, table: LanguageTable, known: Set<string>): Box {
	const body = functionBody(fn, table);
	const parameterList = findParameterList(fn, body, table);
	const parameter = parameterList ? undefined : fn.childForFieldName('parameter') ?? undefined;
	const captured = collectCapturedInlets(fn, table, known, parameterList ?? parameter);
	const label = firstLineText(fn);
	const name = functionName(fn, table);
	return {
		id,
		label,
		start: fn.startIndex,
		end: fn.endIndex,
		inlets: captured,
		outlets: [name === '(anonymous)' ? `fn${id}` : name],
		kind: 'function',
		branches: [{ name: 'body', graph: buildFunctionGraph(fn, table, captured) }],
	};
}

function collectCapturedInlets(fn: TreeSitter.Node, table: LanguageTable, known: Set<string>, parameters: TreeSitter.Node | undefined): string[] {
	return collectReadInlets(fn, table, known, node => node.id === parameters?.id);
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

/** The variable at the root of a callee's receiver chain, e.g. cart for cart.items.push. */
function callReceiverRoot(call: TreeSitter.Node, table: LanguageTable): string | undefined {
	const callee = callCallee(call, table);
	let receiver = callee ? receiverField(callee) : undefined;
	while (receiver) {
		if (table.identifiers.includes(receiver.type)) {
			return receiver.text;
		}
		receiver = receiverField(receiver);
	}
	return undefined;
}

function receiverField(node: TreeSitter.Node): TreeSitter.Node | undefined {
	for (const field of RECEIVER_FIELDS) {
		const child = node.childForFieldName(field);
		if (child) {
			return child;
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
		writeTargetIdentifiers(target, table).forEach(identifier => pushUnique(outlets, identifier.text));
	}
	return outlets;
}

function collectPropertyWriteInlets(statement: TreeSitter.Node, table: LanguageTable): string[] {
	const inlets: string[] = [];
	for (const target of collectWriteTargets(statement, table)) {
		if (!isPropertyTarget(target, table)) {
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
	const identifiers = collectTargetIdentifiers(target, table);
	if (!isPropertyTarget(target, table)) {
		return identifiers;
	}
	// A property target writes only the object at the root of the chain; a keyword object (C#'s this) is a bare token.
	const root = target.child(0);
	return identifiers.length === 0 && root && root.childCount === 0 && /^\w+$/.test(root.text) ? [root] : identifiers.slice(0, 1);
}

/** A write target that changes a property of an object rather than a set of variables. */
function isPropertyTarget(target: TreeSitter.Node, table: LanguageTable): boolean {
	if (table.identifiers.includes(target.type) || target.type.includes('pattern')) {
		return false;
	}
	return namedChildren(target).some((_child, index) => {
		const field = target.fieldNameForNamedChild(index);
		return field !== null && PROPERTY_FIELDS.includes(field);
	});
}

/** Notably identifiers of a write target, skipping property names under a property field. */
function collectTargetIdentifiers(node: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const identifiers: TreeSitter.Node[] = [];
	if (table.identifiers.includes(node.type)) {
		identifiers.push(node);
	}
	namedChildren(node).forEach((child, index) => {
		const field = node.fieldNameForNamedChild(index);
		if (field !== null && PROPERTY_FIELDS.includes(field)) {
			return;
		}
		identifiers.push(...collectTargetIdentifiers(child, table));
	});
	return identifiers;
}

function collectWriteTargets(statement: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const targets: TreeSitter.Node[] = [];
	forEachNode(statement, table, node => {
		for (const write of table.writes) {
			if (node.type !== write.type) {
				continue;
			}
			targets.push(...writeTargetNodes(node, write.field));
		}
	});
	return targets;
}

function collectWrittenIdentifiers(node: TreeSitter.Node, table: LanguageTable): Set<number> {
	const written = new Set<number>();
	forEachNode(node, table, current => {
		const writes = table.writes.filter(entry => entry.type === current.type);
		if (writes.length === 0) {
			return;
		}
		if (table.readWrites?.includes(current.type) || hasCompoundOperator(current)) {
			return;
		}
		for (const write of writes) {
			for (const target of writeTargetNodes(current, write.field)) {
				writeTargetIdentifiers(target, table).forEach(child => written.add(child.id));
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

// An assignment operator that also reads its target: +=, -=, ??=, <<=; not =, := or a comparison.
const COMPOUND_OPERATOR = /^[^=:<>!]+=$|^(<<|>>|>>>)=$/;

/** Whether a write node's own operator token (named or not, with or without a field) is a compound one like +=. */
function hasCompoundOperator(node: TreeSitter.Node): boolean {
	return node.children.some(child => child !== null && (child.childCount === 0 || /operator/.test(child.type)) && COMPOUND_OPERATOR.test(child.text));
}

function namedChildren(node: TreeSitter.Node): TreeSitter.Node[] {
	return node.namedChildren.filter((child): child is TreeSitter.Node => child !== null);
}
