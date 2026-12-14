/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { Box, Branch, Cord, Graph } from '../graph.js';
import type { LanguageTable } from '../languages.js';
import { type PortLine, parsePortLine } from '../ports.js';
import { type BindingParts, bindingForm } from './bindings.js';
import { calleePort, callArguments, callCallee, callReceiverRoot, collectCallInlets, collectCalls, collectExpressionInlets, collectFunctionNodes, containingCall, isStatementValue, orderComponents, statementLabel } from './calls.js';
import { type BranchNode, clauseStatements, clauseVariables, collectBranchInlets, collectBranchNodes, collectExits, collectLoopVariables, controlNode, exitKind, holdsNoValue, isBranchClause } from './control.js';
import { collectLooseParameters, collectParameterNames, findParameterList, functionName, graphName, isValueDefinition, looseParameterNodes } from './names.js';
import { collectIdentifiers, collectStatements, firstLineText, formFunction, functionBody, headerlessStatements, isFunction, isKeywordLeaf, labelText, namedChildren, pushUnique } from './tree.js';
import { readDeclaredTypes } from './types.js';
import { collectOutlets, collectPropertyWriteInlets, collectReadInlets } from './writes.js';

export function buildGraph(root: TreeSitter.Node, table: LanguageTable, offset: number): Graph | undefined {
	const functions = collectFunctions(root, table);
	if (functions.length === 0) {
		return undefined;
	}
	let fn = selectFunction(functions, offset, table);
	// The graph of a curried function starts at its outermost function.
	for (let outer = curriedOuter(fn, table); outer; outer = curriedOuter(fn, table)) {
		fn = outer;
	}
	const types = readDeclaredTypes(fn, table);
	const graph: Graph = { ...buildFunctionGraph(fn, table, []), name: graphName(fn, table), ...(Object.keys(types).length > 0 && { types }) };
	if (graph.types) {
		const byName = new Map<string, TreeSitter.Node>();
		// The first function of a name wins, as in readDeclaredTypes.
		for (const candidate of functions) {
			const name = functionName(candidate, table);
			if (!byName.has(name)) {
				byName.set(name, candidate);
			}
		}
		markMismatchedCords(graph, graph.types, root, byName, new Map(), table);
	}
	return graph;
}

type ParameterTypes = { parameters: string[]; types: Record<string, string> };

/** Sets `expected` on each cord that carries a variable into a call of a function of this file whose parameter is written with another type. */
function markMismatchedCords(graph: Graph, types: Record<string, string>, root: TreeSitter.Node, byName: Map<string, TreeSitter.Node>, read: Map<TreeSitter.Node, ParameterTypes>, table: LanguageTable): void {
	for (const box of graph.boxes) {
		// A call box spans exactly its call.
		const node = box.kind ? undefined : root.descendantForIndex(box.start, box.end);
		const call = node && table.calls.includes(node.type) && node.startIndex === box.start && node.endIndex === box.end ? node : undefined;
		const callee = call && callCallee(call, table);
		const calleeFunction = callee && table.identifiers.includes(callee.type) ? byName.get(callee.text) : undefined;
		if (call && calleeFunction) {
			if (!read.has(calleeFunction)) {
				read.set(calleeFunction, { parameters: readSignature(calleeFunction, table).inputs, types: readDeclaredTypes(calleeFunction, table) });
			}
			const { parameters, types: calleeTypes } = read.get(calleeFunction)!;
			callArguments(call, table).forEach((argument, index) => {
				const name = argument.text;
				const parameter = parameters[index];
				const want = parameter !== undefined && Object.hasOwn(calleeTypes, parameter) ? calleeTypes[parameter] : undefined;
				if (table.identifiers.includes(argument.type) && Object.hasOwn(types, name) && want !== undefined && types[name] !== want) {
					graph.cords.filter(cord => cord.to === box.id && (cord.toPort ?? cord.name) === name).forEach(cord => { cord.expected = want; });
				}
			});
		}
		// A nested function has its own variables.
		if (box.kind !== 'function') {
			box.branches?.forEach(branch => markMismatchedCords(branch.graph, types, root, byName, read, table));
		}
	}
}

/** The statements of a function: its body's, else the children after its header. */
function functionStatements(fn: TreeSitter.Node, body: TreeSitter.Node | null, parameterList: TreeSitter.Node | undefined, table: LanguageTable): TreeSitter.Node[] {
	const form = formFunction(fn, table);
	if (form) {
		return form.statements;
	}
	// A body field that repeats holds the statements themselves (GAP).
	const bodyField = fn.childrenForFieldName(table.body ?? 'body').filter((child): child is TreeSitter.Node => child !== null);
	return bodyField.length > 1 ? bodyField.filter(statement => !isKeywordLeaf(statement, table)) : body ? collectStatements(body, table) : headerlessStatements(fn, parameterList ? [parameterList] : looseParameterNodes(fn, body, table), table);
}

/**
 * The function that is the whole body of `fn`, when that body is an expression and not a block: a curried function
 * (Nix's m: input: gain: ..., Dhall's \(input) -> \(gain) -> ...) is one graph with the parameters of all of them.
 */
function curriedInner(fn: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | undefined {
	const body = functionBody(fn, table);
	if (body && table.blocks.includes(body.type)) {
		return undefined;
	}
	const statements = functionStatements(fn, body, findParameterList(fn, body, table), table);
	let inner: TreeSitter.Node | undefined = statements.length === 1 ? statements[0] : undefined;
	while (inner && !isFunction(inner, table)) {
		inner = inner.namedChildCount === 1 ? namedChildren(inner)[0] : undefined;
	}
	return inner && functionName(inner, table) === '(anonymous)' ? inner : undefined;
}

/** The function whose whole body is `fn`, when `fn` is the inner part of a curried function. */
function curriedOuter(fn: TreeSitter.Node, table: LanguageTable): TreeSitter.Node | undefined {
	let parent = fn.parent;
	while (parent && !isFunction(parent, table) && parent.namedChildCount === 1) {
		parent = parent.parent;
	}
	return parent && isFunction(parent, table) && curriedInner(parent, table)?.id === fn.id ? parent : undefined;
}

/** A function's inputs in order (a receiver first, then its parameters), where they are written, and its statements. */
export function readSignature(fn: TreeSitter.Node, table: LanguageTable) {
	const body = functionBody(fn, table);
	const parameterList = findParameterList(fn, body, table);
	const parameter = parameterList ? undefined : fn.childForFieldName('parameter');
	const parameters = parameterList ? collectParameterNames(parameterList, table) : collectLooseParameters(fn, body, table);
	let statements = functionStatements(fn, body, parameterList, table);
	for (let inner = curriedInner(fn, table); inner; inner = curriedInner(inner, table)) {
		const innerBody = functionBody(inner, table);
		const innerList = findParameterList(inner, innerBody, table);
		parameters.push(...(innerList ? collectParameterNames(innerList, table) : collectLooseParameters(inner, innerBody, table)));
		statements = functionStatements(inner, innerBody, innerList, table);
	}
	// A first statement that unpacks the argument array is the parameter list (Perl's my ($input, $gain) = @_).
	const unpacking = !parameterList && parameters.length === 0 && statements[0] && collectIdentifiers(statements[0], table).some(identifier => identifier.text === table.parameterArray);
	if (unpacking) {
		parameters.push(...collectOutlets(statements[0], table));
		statements = statements.slice(1);
	}
	// A method receiver written before the name (Go's (m *M)) is an input like self.
	const receiver = fn.childForFieldName('receiver');
	const outlets = receiver && receiver.id !== parameterList?.id && table.parameterLists.includes(receiver.type)
		? collectParameterNames(receiver, table).concat(parameters)
		: parameters.slice();
	return { inputs: outlets, statements, parameterList, parameter };
}

/** Builds the graph of one function: box 0 holds its parameters and captured variables, then its statements. */
function buildFunctionGraph(fn: TreeSitter.Node, table: LanguageTable, captured: string[]): Graph {
	const { inputs: outlets, statements, parameterList, parameter } = readSignature(fn, table);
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

	// A where beside the body (Haskell) defines names the body reads, so its box comes first.
	const wheres = namedChildren(fn).filter(child => table.bindings?.includes(child.type));
	boxes.push(...readStatements(wheres.concat(statements.filter(statement => !wheres.includes(statement))), table, known, false));

	return {
		name: functionName(fn, table),
		boxes,
		cords: collectCords(boxes),
	};
}

/** Reads a statement list into boxes 1..n, adding their outlets to `known`. `inBranch` gives exits to statements. */
function readStatements(statements: TreeSitter.Node[], table: LanguageTable, known: Set<string>, inBranch: boolean): Box[] {
	const boxes: Box[] = [];
	const queue = statements.slice();
	for (let statement = queue.shift(); statement; statement = queue.shift()) {
		const comment = portLineComment(statement);
		const portLine = comment && parsePortLine(comment.text);

		const binding = bindingForm(statement, table);
		if (binding) {
			const { form, parts } = binding;
			const box = withPortLine(readBindingBox(boxes.length + 1, form, parts, table, known), portLine);
			boxes.push(box);
			box.outlets.forEach(name => known.add(name));
			// The value of a let ... in follows its bindings, as the next statement.
			queue.unshift(...(parts.body ?? []).flatMap(body => collectStatements(body, table)));
			continue;
		}

		const valueDefinition = isValueDefinition(statement, table);
		if (isFunction(statement, table) && !valueDefinition) {
			const box = withPortLine(readFunctionBox(boxes.length + 1, statement, table, known), portLine);
			boxes.push(box);
			box.outlets.forEach(name => known.add(name));
			continue;
		}

		const control = controlNode(statement, table);
		if (control) {
			const box = withPortLine(readControlBox(boxes.length + 1, control, table, known), portLine);
			boxes.push(box);
			box.outlets.forEach(name => known.add(name));
			continue;
		}

		const firstBox = boxes.length;
		let outlets: string[];
		if (portLine) {
			outlets = portNames(portLine.outlets);
		} else if (valueDefinition) {
			outlets = [functionName(statement, table)];
		} else {
			outlets = collectOutlets(statement, table);
		}
		const calls = collectCalls(statement, table);
		const functions = collectFunctionNodes(statement, table);
		// A port line makes the whole statement one box, so no call or function inside it gets a box of its own.
		const value = !portLine && calls.roots.length === 1 && isStatementValue(statement, calls.roots[0].node, table) ? calls.roots[0] : undefined;
		const propertyInlets = portLine ? [] : collectPropertyWriteInlets(statement, table);
		const functionResults = new Map<number, string[]>();
		const freeFunctionResults: string[] = [];

		const components = portLine ? [] : orderComponents(calls, functions);
		for (const component of components) {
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
			const callee = calleePort(call.node, table);
			boxes.push({
				id: boxes.length + 1,
				label: statementLabel(call.node, table),
				start: call.node.startIndex,
				end: call.node.endIndex,
				inlets,
				outlets: callOutlets,
				...(callee && inlets.includes(callee) ? { callee } : {}),
			});
		}

		if (!value) {
			const inlets = portLine ? portNames(portLine.inlets) : collectExpressionInlets(statement, table, known, calls);
			propertyInlets.forEach(name => pushUnique(inlets, name));
			freeFunctionResults.forEach(name => pushUnique(inlets, name));
			boxes.push({
				id: boxes.length + 1,
				label: labelText(statement),
				start: statement.startIndex,
				end: statement.endIndex,
				inlets,
				outlets,
			});
		}

		outlets.forEach(name => known.add(name));

		if (boxes.length > firstBox && holdsNoValue(statement)) {
			boxes[boxes.length - 1].noValue = true;
		}

		const kind = boxes.length > firstBox ? exitKind(statement, table) : undefined;
		if (kind) {
			const lastBox = boxes[boxes.length - 1];
			lastBox.leaves = true;
			if (inBranch) {
				lastBox.exit = kind;
			}
		}
	}
	return boxes;
}

function portNames(ports: PortLine['inlets']): string[] {
	return ports.map(port => port.name);
}

/** The box with the names of its port line instead of the names read from its code; unchanged without a port line. */
function withPortLine(box: Box, portLine: PortLine | undefined): Box {
	if (portLine) {
		box.inlets = portNames(portLine.inlets);
		box.outlets = portNames(portLine.outlets);
	}
	return box;
}

/** The box of a binding form (D20): its definitions are its inner graph, the names they define are its outlets, what they read from outside its inlets. */
function readBindingBox(id: number, form: TreeSitter.Node, { bindings, outputs }: BindingParts, table: LanguageTable, known: Set<string>): Box {
	const branch = readBranch({ name: form.type, node: form, statements: bindings }, table, known, []);
	const outlets: string[] = [];
	// The last box of each value gives the names it is bound to.
	const valueBoxes = branch.graph.boxes;
	for (const { value, names } of outputs ?? []) {
		const last = valueBoxes.findLast(box => box.id > 0 && value.startIndex <= box.start && box.end <= value.endIndex) ?? valueBoxes[0];
		names.forEach(name => {
			pushUnique(last.outlets, name);
			pushUnique(outlets, name);
		});
	}
	branch.graph.cords = collectCords(valueBoxes);
	for (const binding of outputs ? [] : bindings) {
		const names = isFunction(binding, table) ? [functionName(binding, table)] : collectOutlets(binding, table);
		names.forEach(name => pushUnique(outlets, name));
	}
	return {
		id,
		label: labelText(form),
		start: form.startIndex,
		end: form.endIndex,
		inlets: branch.graph.boxes[0].outlets,
		outlets,
		kind: 'binding',
		branches: [branch],
	};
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
		label: labelText(control),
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

function collectFunctions(root: TreeSitter.Node, table: LanguageTable): TreeSitter.Node[] {
	const functions: TreeSitter.Node[] = [];
	const visit = (node: TreeSitter.Node): void => {
		if (isFunction(node, table)) {
			functions.push(node);
		}
		namedChildren(node).forEach(visit);
	};
	visit(root);
	return functions;
}

/** The innermost function around `offset`; a value definition (sum = ... in a where) shows the function that holds it. */
function selectFunction(functions: TreeSitter.Node[], offset: number, table: LanguageTable): TreeSitter.Node {
	let innermost: TreeSitter.Node | undefined;
	for (const fn of functions) {
		if (fn.startIndex <= offset && offset <= fn.endIndex && (!innermost || fn.endIndex - fn.startIndex < innermost.endIndex - innermost.startIndex)) {
			innermost = fn;
		}
	}
	const holder = functions.filter(fn => fn.startIndex <= offset && offset <= fn.endIndex && !isValueDefinition(fn, table))
		// On a tie the inner node wins: Clarity's function_definition only wraps its private_function.
		.reduce<TreeSitter.Node | undefined>((best, fn) => !best || fn.endIndex - fn.startIndex <= best.endIndex - best.startIndex ? fn : best, undefined);
	return holder ?? innermost ?? functions[0];
}

/** Builds the box of a function used as a value; its body is the inner graph and its captured variables are the inlets. */
function readFunctionBox(id: number, fn: TreeSitter.Node, table: LanguageTable, known: Set<string>): Box {
	const body = functionBody(fn, table);
	const parameterList = findParameterList(fn, body, table);
	const parameter = parameterList ? undefined : fn.childForFieldName('parameter') ?? undefined;
	const captured = collectCapturedInlets(fn, table, known, parameterList ?? parameter);
	const label = labelText(fn);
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
	// What a function inside it captures, it captures too (Nix's acc: s: acc + s * gain).
	return collectReadInlets(fn, table, known, node => node.id === parameters?.id, true);
}

/** The comment on the line directly above `statement`, which may hold its port line. */
function portLineComment(statement: TreeSitter.Node): TreeSitter.Node | undefined {
	const direct = commentBefore(statement, statement.startPosition.row);
	if (direct) {
		return direct;
	}
	// A comment before the block that holds the first statement (Python puts the comment between ':' and the block).
	const parent = statement.parent;
	if (parent && !statement.previousNamedSibling) {
		return commentBefore(parent, statement.startPosition.row);
	}
	return undefined;
}

/** The comment ending on the row above `statementRow`, when nothing but space comes before it on its own row: after code it is ordinary text. */
function commentBefore(node: TreeSitter.Node, statementRow: number): TreeSitter.Node | undefined {
	for (let previous = node.previousSibling; previous; previous = previous.previousSibling) {
		if (previous.type.includes('comment')) {
			const startsItsRow = !previous.previousSibling || previous.previousSibling.endPosition.row < previous.startPosition.row;
			return previous.endPosition.row === statementRow - 1 && startsItsRow ? previous : undefined;
		}
		if (previous.isNamed) {
			return undefined;
		}
	}
	return undefined;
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
