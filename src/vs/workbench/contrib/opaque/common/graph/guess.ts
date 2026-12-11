/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { LanguageTable } from './languages.js';

const functionTypes = /(^|_)(function|method|lambda|closure|defun|procedure|proc|subroutine|subprogram|routine|fn|fun|func|funcdef)(_|$)|^(method|singleton_method|func_literal|arrow_function)$/; // named node types that define a function
const notFunctionTypes = /call|invocation|param|arg|type|name|static|use_|pointer|default|signature|(function|func|fn|fun|method|lambda|closure|proc|procedure|routine)_body|modifier|left|head|specification|identifier|keyword|argument|result|return|attribute|spec|ref|locals|export|desc|op_|bind|mark|_ty$|pattern|alias|external|internal|kind|qualifier|control|flow|declarator/; // types that look like functions but are not
// Node types that hold a parameter list; a call's argument list never sits in a function's header, so 'arguments' counts too.
const parameterListTypes = /(^|_)(parameters|params|param_list|parameter_list|parameterlist|parameter_declarations|formal_part|formal_arguments|args|arguments|argument_list|lambda_list|port_list|patterns)$/;
const parameterTypes = /(^|_)(parameter|param|arg)(_decl|_declaration)?$/; // node types of one parameter, never a type parameter
const callTypes = /(^|_)(call|invocation|apply|application)(_pnc)?(_expression|_expr)?$/; // node types that call something, Nix's apply_expression and Roc's function_call_pnc_expr too
// Node types that write a variable: assignments, declarations and bindings.
const writeTypes = /assignment$|assignment_expression$|declarator$|(^|_)(assignment|assign|assign_stmt|declaration|decl|definition|binding|bind|valbind|let|var|set|local|dim|mut)(_|$)/;
// Write-like node types that define something other than a variable, or only part of a write.
const notWriteTypes = /(^|_)(list|pattern|function|method|class|struct|type|enum|interface|module|import|use|package|namespace|trait|impl|field|parameter|param|macro|extern|export|signature|template|attribute|annotation|alias|label|constructor|procedure|proc|fn|func|fun|lambda|closure|record|union|protocol|generic|spec|constraint|data|instance|ffi|exception|event|modifier|contract|library|component|subprogram)(_|$)|^object_definition$/;
// Node types of binding forms: a where, a let ... in whose bindings come before its value, or Faust's value with { definitions }.
const bindingTypes = /(^|_)(where|binds|let_in)(_|$)|^(let|local)_(expression|expr|exp|bind)$|^declarations$|^with_environment$/;
const readWriteTypes = /augmented|operator_assignment|compound/; // write types whose target is also read
const importTypes = /(^|_)(import|include|using|use|require)(_|$)/; // node types that import a module (C#'s using, Rust's use)
const notImportTypes = /(^|_)(list|clause|prefix|alias|name|path|item|specifier|specifiers|keyword|attribute|wildcard)(_|$)/; // a part of an import, or a using statement's name
// Node types that hold statements: blocks, bodies, and plural sequences (Crystal's expressions, Elvish's chunk); not block_item_declaration.
const blockTypes = /(^|_)(block|body|statements|expressions|chunk)$|^(block|body|compound|braced)_|declaration_list/;
const bodyWrapperTypes = /^statement_list$|(^|_)sequence_(expression|expr)$/; // node types that only wrap statements: OCaml's a; b too
// Node types of variable names, never 'name' (often a type or property name) nor 'word' (any shell argument).
const identifierCandidates = [
	'identifier', 'variable_name', 'variable', 'simple_identifier', 'this', 'self', 'instance_variable', 'this_expression', 'self_expression', 'instance_var',
	'ident', 'id', 'varid', 'vid', 'symbol', 'sym_name', 'value_name', 'loname', 'varname', 'local_var',
	'lower_case_identifier', 'lowercase_identifier', 'value_identifier', 'variable_identifier', 'regular_identifier', 'mutable_identifier',
];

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

	// A node type's words, so camelCase grammars match too: defProc reads as def_proc.
	const named = (pattern: RegExp, not?: RegExp) => [...types].filter(type => {
		const words = type.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
		return pattern.test(words) && !not?.test(words);
	});
	const bindings = named(bindingTypes);
	const writeNodes = named(writeTypes, notWriteTypes);

	return {
		grammar,
		functions: named(functionTypes, notFunctionTypes),
		parameterLists: named(parameterListTypes, /(^|_)(type|attribute)(_|$)/),
		parameterTypes: named(parameterTypes, /(^|_)type(_|$)/),
		calls: named(callTypes, /(^|_)type(_|$)/),
		callee: 'function',
		writes: writeNodes.map(type => ({ type })), // the reader finds each target (writes.ts)
		identifiers: identifierCandidates.filter(type => types.has(type)),
		bodyWrappers: named(bodyWrapperTypes),
		blocks: named(blockTypes, /comment/),
		readWrites: writeNodes.filter(type => readWriteTypes.test(type)),
		bindings,
		imports: named(importTypes, notImportTypes).map(type => ({ type })), // the reader finds each module (imports.ts)
	};
}
