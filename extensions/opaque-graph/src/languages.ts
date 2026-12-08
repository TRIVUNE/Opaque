/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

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
	],
	identifiers: ['identifier'],
	bodyWrappers: [],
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
};

/** Language tables keyed by VS Code language id. */
export const languages: Record<string, LanguageTable> = {
	typescript,
	typescriptreact: { ...typescript, grammar: 'tsx' },
	javascript,
	javascriptreact: javascript,
	python,
};
