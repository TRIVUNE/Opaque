/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import * as path from 'node:path';
import manifest from '../grammars.json' with { type: 'json' };
import { guessTable } from './guess.ts';

/** The language-specific node type names the generic reader needs. */
export interface LanguageTable {
	grammar: string;                 // wasm file stem: 'typescript' loads 'tree-sitter-typescript.wasm'
	functions: string[];             // node types of function definitions
	parameterLists: string[];        // node types of parameter lists
	parameterTypes?: string[];       // node types of one parameter, for functions whose parameters sit directly in them
	calls: string[];                 // node types of calls
	callee: string;                  // field of a call node that holds the called name
	writes: { type: string; field?: string }[]; // node type + field whose identifiers are written; no field: guessed (see writes.ts)
	identifiers: string[];           // node types of variable names
	bodyWrappers: string[];          // node types that only wrap the statement list (descend into them)
	blocks: string[];                // node types of statement blocks
	readWrites?: string[];           // write node types whose target is also read
	body?: string;                   // field of a function node that holds its body (default 'body')
	positionalParameters?: string;   // regex source: when set and there is no parameter list, box 0 outlets are matching identifiers in the body
	bindings?: string[];             // node types of binding forms (where, let ... in): one box defining names, then the in expression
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
	functions: ['function_definition', 'lambda'],
	parameterLists: ['parameters', 'lambda_parameters'],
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
	functions: ['function', 'lambda'],
	parameterLists: ['patterns'],
	calls: ['apply'],
	callee: 'function',
	writes: [{ type: 'bind', field: 'name' }],
	identifiers: ['variable'],
	bodyWrappers: ['do'],
	blocks: ['match'],
	bindings: ['local_binds', 'let_in'],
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

/**
 * Corrections to a guessed table, keyed by grammar, for grammars whose node type names mislead the guess.
 * Each field replaces the guessed one.
 */
const guessOverrides: Record<string, Partial<LanguageTable>> = {
	// The method is a signature and a function_body side by side; no node holds both.
	dart: { functions: ['lambda_expression', 'function_expression', 'local_function_declaration', 'function_body'] },
	// A block literal ^(double x) { ... } is Objective-C's function value.
	objc: { functions: ['function_definition', 'method_definition', 'block_literal'] },
	// function_body_declaration holds the name, ports and statements; function_statement is a statement.
	systemverilog: { functions: ['function_body_declaration', 'task_body_declaration'] },
};

/** The part of a grammars.json entry that matches a file to its grammar. */
interface GrammarEntry {
	name: string;        // wasm file stem
	languageIds: string[];
	fileTypes: string[]; // file extensions without the dot, or whole file names (as in tree-sitter.json)
}

const grammars: GrammarEntry[] = manifest.grammars;

/** The document's language id when a table or grammar knows it, else the id of the grammar its file name matches. */
function resolveLanguageId(languageId: string, fileName: string | undefined): string {
	if (languages[languageId] || !fileName || grammars.some(grammar => grammar.languageIds.includes(languageId))) {
		return languageId;
	}
	const baseName = path.basename(fileName);
	const extension = path.extname(baseName).slice(1).toLowerCase();
	const match = grammars.find(grammar => grammar.fileTypes.includes(baseName)) ?? grammars.find(grammar => grammar.fileTypes.includes(extension));
	return match?.languageIds[0] ?? languageId;
}

/** Returns the wasm grammar name for a VS Code language id, else for the file's extension or name. */
export function grammarFor(languageId: string, fileName?: string): string {
	const id = resolveLanguageId(languageId, fileName);
	return languages[id]?.grammar ?? grammars.find(grammar => grammar.languageIds.includes(id))?.name ?? id;
}

/** Returns the hand-written table for a language, or one guessed from its grammar. */
export function tableFor(languageId: string, language: TreeSitter.Language, fileName?: string): LanguageTable {
	const id = resolveLanguageId(languageId, fileName);
	return languages[id] ?? guessedTable(language, grammarFor(id));
}

/** The table guessed from a grammar's node type names, with that grammar's corrections. */
export function guessedTable(language: TreeSitter.Language, grammar: string): LanguageTable {
	return { ...guessTable(language, grammar), ...guessOverrides[grammar] };
}
