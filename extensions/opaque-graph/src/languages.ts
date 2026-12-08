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
	blocks: string[];                // node types of statement blocks
	readWrites?: string[];           // write node types whose target is also read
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
	blocks: ['statement_block'],
	readWrites: ['augmented_assignment_expression'],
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
	],
	identifiers: ['identifier'],
	bodyWrappers: [],
	blocks: ['compound_statement'],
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
	identifiers: ['identifier'],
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
	identifiers: ['identifier'],
	bodyWrappers: [],
	blocks: ['block', 'constructor_body'],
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
};
