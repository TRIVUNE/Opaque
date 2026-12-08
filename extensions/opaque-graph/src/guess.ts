/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { LanguageTable } from './languages.ts';

const functionTypes = /(^|_)(function|method|lambda|closure)(_|$)|^(method|singleton_method|func_literal|arrow_function)$/; // named node types that define a function
const notFunctionTypes = /call|invocation|parameter|type|name|static|use_clause|pointer|default|signature/; // types that look like functions but are not
const parameterListTypes = /(^|_)parameters$|^parameter_list$/; // node types that hold a parameter list
const callTypes = /(^|_)(call|invocation)(_expression)?$/; // node types that call something
const writeTypes = /assignment$|assignment_expression$|declarator$/; // node types that write a variable
const notWriteTypes = /list|pattern|function_declarator/; // declarator types that are not writes
const readWriteTypes = /augmented|operator_assignment|compound/; // write types whose target is also read
const blockTypes = /block|body|compound|statements|declaration_list/; // node types that hold statements
const bodyWrapperTypes = /^statement_list$/; // node types that only wrap the statement list
const identifierCandidates = ['identifier', 'variable_name', 'variable', 'simple_identifier', 'this', 'self', 'instance_variable']; // node types of variable names, never 'name'
const writeFields = ['left', 'name', 'pattern', 'declarator']; // fields of a write node that hold its target

/**
 * Builds a language table from the named node types of a Tree-sitter grammar.
 * The rules are name-based, so they work for any grammar without a hand-written table.
 */
export function guessTable(language: TreeSitter.Language, grammar: string): LanguageTable {
	const types = new Set<string>();
	for (let id = 0; id < language.nodeTypeCount; id++) {
		const type = language.nodeTypeIsNamed(id) ? language.nodeTypeForId(id) : null;
		if (type) {
			types.add(type);
		}
	}

	const writeNodes = [...types].filter(type => writeTypes.test(type) && !notWriteTypes.test(type));
	const writes: { type: string; field: string }[] = [];
	for (const type of writeNodes) {
		for (const field of writeFields) {
			writes.push({ type, field });
		}
	}

	return {
		grammar,
		functions: [...types].filter(type => functionTypes.test(type) && !notFunctionTypes.test(type)),
		parameterLists: [...types].filter(type => parameterListTypes.test(type)),
		calls: [...types].filter(type => callTypes.test(type)),
		callee: 'function',
		writes,
		identifiers: identifierCandidates.filter(type => types.has(type)),
		bodyWrappers: [...types].filter(type => bodyWrapperTypes.test(type)),
		blocks: [...types].filter(type => blockTypes.test(type)),
		readWrites: writeNodes.filter(type => readWriteTypes.test(type)),
	};
}
