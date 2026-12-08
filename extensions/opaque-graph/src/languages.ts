/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import { guessTable } from './guess.ts';

/** The language-specific node type names the generic reader needs. */
export interface LanguageTable {
	grammar: string;                 // wasm file stem: 'typescript' loads 'tree-sitter-typescript.wasm'
	functions: string[];             // node types of function definitions
	parameterLists: string[];        // node types of parameter lists
	calls: string[];                 // node types of calls
	callee: string;                  // field of a call node that holds the called name
	writes: { type: string; field: string }[]; // node type + field whose identifiers are written
	identifiers: string[];           // node types of variable names
	bodyWrappers: string[];          // node types that only wrap the statement list (descend into them)
	blocks: string[];                // node types of statement blocks
	readWrites?: string[];           // write node types whose target is also read
	body?: string;                   // field of a function node that holds its body (default 'body')
	positionalParameters?: string;   // regex source: when set and there is no parameter list, box 0 outlets are matching identifiers in the body
}

const typescript: LanguageTable = {
	grammar: 'typescript',
	functions: ['function_declaration', 'method_definition', 'arrow_function', 'function_expression'],
	parameterLists: ['formal_parameters'],
	calls: ['call_expression'],
	callee: 'function',
	writes: [
		{ type: 'variable_declarator', field: 'name' },
		{ type: 'assignment_expression', field: 'left' },
		{ type: 'augmented_assignment_expression', field: 'left' },
		{ type: 'update_expression', field: 'argument' },
	],
	identifiers: ['identifier', 'shorthand_property_identifier_pattern', 'this'],
	bodyWrappers: [],
	blocks: ['statement_block'],
	readWrites: ['augmented_assignment_expression', 'update_expression'],
};

const javascript: LanguageTable = { ...typescript, grammar: 'javascript' };

const python: LanguageTable = {
	grammar: 'python',
	functions: ['function_definition'],
	parameterLists: ['parameters'],
	calls: ['call'],
	callee: 'function',
	writes: [
		{ type: 'assignment', field: 'left' },
		{ type: 'augmented_assignment', field: 'left' },
	],
	identifiers: ['identifier'],
	bodyWrappers: [],
	blocks: ['block'],
	readWrites: ['augmented_assignment'],
};

const cpp: LanguageTable = {
	grammar: 'cpp',
	functions: ['function_definition', 'lambda_expression'],
	parameterLists: ['parameter_list'],
	calls: ['call_expression'],
	callee: 'function',
	writes: [
		{ type: 'init_declarator', field: 'declarator' },
		{ type: 'assignment_expression', field: 'left' },
		{ type: 'update_expression', field: 'argument' },
	],
	identifiers: ['identifier', 'this'],
	bodyWrappers: [],
	blocks: ['compound_statement'],
	readWrites: ['update_expression'],
};

const rust: LanguageTable = {
	grammar: 'rust',
	functions: ['function_item', 'closure_expression'],
	parameterLists: ['parameters', 'closure_parameters'],
	calls: ['call_expression'],
	callee: 'function',
	writes: [
		{ type: 'let_declaration', field: 'pattern' },
		{ type: 'assignment_expression', field: 'left' },
		{ type: 'compound_assignment_expr', field: 'left' },
	],
	identifiers: ['identifier', 'self'],
	bodyWrappers: [],
	blocks: ['block'],
	readWrites: ['compound_assignment_expr'],
};

const go: LanguageTable = {
	grammar: 'go',
	functions: ['function_declaration', 'method_declaration', 'func_literal'],
	parameterLists: ['parameter_list'],
	calls: ['call_expression'],
	callee: 'function',
	writes: [
		{ type: 'short_var_declaration', field: 'left' },
		{ type: 'assignment_statement', field: 'left' },
		{ type: 'var_spec', field: 'name' },
	],
	identifiers: ['identifier'],
	bodyWrappers: ['statement_list'],
	blocks: ['block'],
};

const java: LanguageTable = {
	grammar: 'java',
	functions: ['method_declaration', 'constructor_declaration', 'lambda_expression'],
	parameterLists: ['formal_parameters'],
	calls: ['method_invocation'],
	callee: 'name',
	writes: [
		{ type: 'variable_declarator', field: 'name' },
		{ type: 'assignment_expression', field: 'left' },
	],
	identifiers: ['identifier', 'this'],
	bodyWrappers: [],
	blocks: ['block', 'constructor_body'],
};

const shellscript: LanguageTable = {
	grammar: 'bash',
	functions: ['function_definition'],
	parameterLists: [],
	positionalParameters: '^[1-9][0-9]*$', // $0 is the script name, not a parameter
	calls: ['command'],
	callee: 'name',
	writes: [{ type: 'variable_assignment', field: 'name' }],
	identifiers: ['variable_name'],
	bodyWrappers: [],
	blocks: ['compound_statement', 'do_group'],
};

const powershell: LanguageTable = {
	grammar: 'powershell',
	functions: ['function_statement', 'script_block_expression'],
	parameterLists: ['parameter_list'],
	calls: ['command'],
	callee: 'command_name',
	writes: [{ type: 'assignment_expression', field: 'left_assignment_expression' }], // the grammar has no field for the target
	identifiers: ['variable'],
	bodyWrappers: ['script_block_body', 'statement_list'],
	blocks: ['script_block', 'statement_block'],
};

const lua: LanguageTable = {
	grammar: 'lua',
	functions: ['function_declaration', 'function_definition'],
	parameterLists: ['parameters'],
	calls: ['function_call'],
	callee: 'name',
	writes: [{ type: 'variable_list', field: 'name' }],
	identifiers: ['identifier'],
	bodyWrappers: [],
	blocks: ['block'],
};

const haskell: LanguageTable = {
	grammar: 'haskell',
	body: 'match',
	functions: ['function'],
	parameterLists: ['patterns'],
	calls: ['apply'],
	callee: 'function',
	writes: [{ type: 'bind', field: 'name' }],
	identifiers: ['variable'],
	bodyWrappers: ['do'],
	blocks: ['match'],
};

/** Language tables keyed by VS Code language id. */
export const languages: Record<string, LanguageTable> = {
	typescript,
	typescriptreact: { ...typescript, grammar: 'tsx' },
	javascript,
	javascriptreact: javascript,
	python,
	cpp,
	c: { ...cpp },
	rust,
	go,
	java,
	shellscript,
	powershell,
	lua,
	haskell,
};

/** Language ids whose grammar name differs from the id. */
const grammarAliases: Record<string, string> = {
	csharp: 'c-sharp',
};

/** Returns the wasm grammar name for a VS Code language id. */
export function grammarFor(languageId: string): string {
	return languages[languageId]?.grammar ?? grammarAliases[languageId] ?? languageId;
}

/** Returns the hand-written table for a language, or one guessed from its grammar. */
export function tableFor(languageId: string, language: TreeSitter.Language): LanguageTable {
	return languages[languageId] ?? guessTable(language, grammarFor(languageId));
}
