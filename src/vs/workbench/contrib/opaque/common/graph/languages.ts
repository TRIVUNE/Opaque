/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import { basename, extname } from '../../../../../base/common/path.js';
import { guessTable } from './guess.js';

/** How a language's import modules name files: the rules that find the workspace file a module names. */
export interface ModulePaths {
	separator: string;     // what joins the parts of a module: '.' for Python's pkg.mod, '::' for Rust's crate::graph
	endings: string[];     // file endings tried after a module's path, with the dot: '.ts', '.py', '' for a header named in full
	indexNames: string[];  // file names that stand for their folder: 'index' for index.ts, '__init__' for Python packages
	dropFirst?: string[];  // first parts that mean the root of the workspace: Rust's 'crate' and 'self'
}

/** The language-specific node type names the generic reader needs. */
export interface LanguageTable {
	grammar: string;                 // wasm file stem: 'typescript' loads 'tree-sitter-typescript.wasm'
	functions: string[];             // node types of function definitions
	parameterLists: string[];        // node types of parameter lists
	parameterTypes?: string[];       // node types of one parameter, for functions whose parameters sit directly in them
	calls: string[];                 // node types of calls
	callee: string;                  // field of a call node that holds the called name
	writes: { type: string; field?: string; last?: boolean }[]; // node type + field whose identifiers are written; no field: guessed (see writes.ts); last: the node's last operand is written (ChucK's value => target)
	identifiers: string[];           // node types of variable names
	bodyWrappers: string[];          // node types that only wrap the statement list (descend into them)
	blocks: string[];                // node types of statement blocks
	readWrites?: string[];           // write node types whose target is also read
	body?: string;                   // field of a function node that holds its body (default 'body')
	positionalParameters?: string;   // regex source: when set and there is no parameter list, box 0 outlets are matching identifiers in the body
	bindings?: string[];             // node types of binding forms (where, let ... in): one box defining names, then the in expression
	forms?: Forms;                   // Lisp-like languages: what a parenthesized form is, by its first symbol
	parameterFlags?: string[];       // options of a function header that the parameter names follow (Fish's --argument-names)
	parameterArray?: string;         // the variable that holds a function's arguments, unpacked by its first statement (Perl's @_)
	imports?: { type: string; field?: string }[]; // node types of imports, and the field that holds the module (no field: guessed, see imports.ts)
	modulePaths?: ModulePaths;       // how the modules find workspace files (no value: the imports draw no cords)
}

/**
 * What a form (head ...) is, by its head: a function (head name params body..., or head (name params...) body...;
 * without params it is a write), a lambda (head [name] params body...),
 * a write or an update (head target value...; an update also reads the target), a binding (head bindings body...),
 * a loop (head header body...), a when (head condition body...), an if (head condition branch...), or an exit.
 */
export type FormRole = 'function' | 'lambda' | 'write' | 'update' | 'binding' | 'loop' | 'when' | 'if' | 'exit';

/** The forms of a Lisp-like language: the node types of a list, and the role of each head symbol. */
export interface Forms {
	lists: string[];
	heads: Record<string, FormRole>;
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
	imports: [
		{ type: 'import_statement', field: 'source' },
		{ type: 'export_statement', field: 'source' }, // a re-export; an export without a source has no field
	],
	modulePaths: { separator: '/', endings: ['.ts', '.tsx', '.d.ts', '.js', '.jsx', '.mjs'], indexNames: ['index'] },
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
	imports: [
		{ type: 'import_statement', field: 'name' },
		{ type: 'import_from_statement', field: 'module_name' },
	],
	modulePaths: { separator: '.', endings: ['.py'], indexNames: ['__init__'] },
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
	imports: [{ type: 'preproc_include', field: 'path' }],
	modulePaths: { separator: '/', endings: [''], indexNames: [] },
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
	imports: [{ type: 'use_declaration', field: 'argument' }],
	modulePaths: { separator: '::', endings: ['.rs'], indexNames: ['mod'], dropFirst: ['crate', 'self'] },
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
	imports: [{ type: 'import_spec', field: 'path' }],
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
	imports: [{ type: 'import_declaration' }],
	modulePaths: { separator: '.', endings: ['.java'], indexNames: [] },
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
	imports: [{ type: 'import', field: 'module' }],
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

/** The heads of Lisp-like forms, shared by the Lisp dialects whose grammars parse every form as a plain list. */
const lispHeads: Record<string, FormRole> = {
	'defn': 'function', 'defn-': 'function', 'defun': 'function', 'defmacro': 'function', 'define': 'function',
	'fn': 'lambda', 'lambda': 'lambda', 'λ': 'lambda',
	'def': 'write', 'defvar': 'write', 'defparameter': 'write', 'var': 'write', 'set': 'write', 'set!': 'write', 'setq': 'write', 'setf': 'write', 'reset!': 'write',
	'incf': 'update', 'decf': 'update', '+=': 'update', '-=': 'update', '*=': 'update', '++': 'update', '--': 'update', 'swap!': 'update', 'put': 'update', 'push': 'update',
	'let': 'binding', 'let*': 'binding', 'letrec': 'binding', 'letrec*': 'binding', 'let-values': 'binding', 'flet': 'binding', 'labels': 'binding',
	'dolist': 'loop', 'dotimes': 'loop', 'doseq': 'loop', 'each': 'loop', 'for': 'loop', 'for/fold': 'loop', 'for/list': 'loop', 'for-each': 'loop', 'loop': 'loop', 'while': 'when',
	'when': 'when', 'unless': 'when', 'if': 'if',
	'return': 'exit', 'return-from': 'exit',
};

/** A table correction for a Lisp-like grammar: its list node types are forms, and calls. */
function lisp(lists: string[], identifiers: string[]): Partial<LanguageTable> {
	return { forms: { lists, heads: lispHeads }, calls: lists, identifiers };
}

/**
 * Corrections to a guessed table, keyed by grammar, for grammars whose node type names mislead the guess.
 * Each field replaces the guessed one.
 */
const guessOverrides: Record<string, Partial<LanguageTable>> = {
	// Lisp dialects whose grammars parse every form as a list: what a form is comes from its head (see lispHeads).
	clojure: lisp(['list_lit'], ['sym_name']),
	scheme: lisp(['list'], ['symbol']),
	// A [ ... ] is a cons, not a list: it holds the parameters and the bindings, so it is no form.
	bass: lisp(['list'], ['symbol']),
	racket: lisp(['list'], ['symbol']),
	'janet-simple': lisp(['par_tup_lit'], ['sym_lit']),
	commonlisp: lisp(['list_lit'], ['sym_lit']),
	// A special_form (let ...) has a keyword head; defun's parameters are a list.
	elisp: { ...lisp(['list', 'special_form'], ['symbol']), parameterLists: ['list'] },
	// Fennel's forms have node types of their own; a bound name is a symbol_binding, a.b is a multi_symbol of fragments.
	fennel: {
		identifiers: ['symbol', 'symbol_binding', 'symbol_fragment'],
		writes: [{ type: 'var_form' }, { type: 'set_form' }, { type: 'local_form' }, { type: 'binding_pair' }],
		bindings: ['let_form'],
		blocks: ['for_iter_body'],
		calls: ['list'],
		callee: 'call',
	},
	// A sub takes its parameters by unpacking @_, whose name is _.
	perl: { parameterArray: '_' },
	// set [options] name value... is Fish's write.
	fish: { forms: { lists: ['command'], heads: { set: 'write' } }, parameterFlags: ['--argument-names', '-a'] },
	// Zsh's grammar is Bash's with other name types; a name inside (( )) is a word.
	zsh: { ...shellscript, grammar: 'zsh', identifiers: ['variable_name', 'simple_variable_name', 'special_variable_name', 'word'] },
	// Every name is a qid; the guess knows none of Agda's node types as a variable name.
	agda: { identifiers: ['qid'] },
	// A body is the rhs expr { ... }; each local definition holds the expression after it, as let ... in does; a call is an operator_application.
	quint: { body: 'rhs', blocks: ['braced_and', 'braced_or', 'braced_all', 'braced_any', 'expr'], calls: ['operator_application'], callee: 'operator', bindings: ['local_operator_definition'] },
	// A name is a label, also a lambda's parameter (\(input : T) -> body); the \ and builtins are not functions.
	dhall: { functions: ['lambda_expression'], identifiers: ['label'], parameterTypes: ['label'], body: 'expression' },
	// A call is an applicative, curried through its t1 field.
	nickel: { calls: ['applicative'], callee: 't1' },
	// The routine's statements sit in attribute_or_routine > feature_body > effective_routine > internal.
	eiffel: { functions: ['conversion_procedure'], identifiers: ['identifier', 'result'], blocks: ['attribute_or_routine', 'feature_body', 'quantifier_loop_body', 'loop_body'], bodyWrappers: ['effective_routine', 'internal', 'feature_body'] },
	// A closure { ... } is also every body: of a method, a loop, an if.
	groovy: { blocks: ['switch_block', 'closure'] },
	// A function is a function_clause whose name and args are fields; a match is match_expr; a name is a var; a call names its function in expr.
	erlang: { functions: ['function_clause', 'anonymous_fun', 'fun_clause'], identifiers: ['var'], writes: [{ type: 'match_expr', field: 'lhs' }], calls: ['call'], callee: 'expr', parameterLists: ['expr_args'] },
	// A funbody holds the parameters and the body of a declared function and of a fn; a decl is a val.
	koka: { functions: ['funbody'], parameterLists: ['pparameters'], identifiers: ['id'] },
	// A method has its parameters in a repeat_pattern; a let ... in is a declaration_expression whose in: holds the rest, as a sequential_expression.
	fsharp: {
		functions: ['method_or_prop_defn', 'fun_expression'],
		parameterLists: ['repeat_pattern', 'argument_patterns'],
		writes: [{ type: 'mutate_expression', field: 'assignee' }, { type: 'function_or_value_defn' }],
		bindings: ['declaration_expression'],
		bodyWrappers: ['sequential_expression'],
	},
	// A name used is an identifier_ref; an operator applied to arguments is a bound_op.
	tlaplus: { body: 'definition', parameterTypes: ['identifier'], identifiers: ['identifier', 'identifier_ref'], calls: ['bound_op'], callee: 'name' },
	// The goals are joined as nested conjunctive_goals; the function_rule holds them in its goal field.
	picat: { body: 'goal', blocks: ['conjunctive_goal'], bodyWrappers: ['conjunctive_goal'] },
	// The parameters are a funcdefargs list.
	jq: { parameterLists: ['funcdefargs'] },
	// The method is a signature and a function_body side by side; no node holds both.
	dart: { functions: ['lambda_expression', 'function_expression', 'local_function_declaration', 'function_body'] },
	// A block literal ^(double x) { ... } is Objective-C's function value.
	objc: { functions: ['function_definition', 'method_definition', 'block_literal'] },
	// function_body_declaration holds the name, ports and statements; function_statement is a statement.
	systemverilog: { functions: ['function_body_declaration', 'task_body_declaration'], identifiers: ['simple_identifier', 'implicit_class_handle'], blocks: ['seq_block'], bodyWrappers: ['function_statement_or_null', 'function_statement', 'statement_or_null', 'statement', 'statement_item'] },
	// The parameters sit in an interface_list inside parameter_list_specification.
	vhdl: { parameterLists: ['interface_list'], identifiers: ['identifier', 'library_constant'] },
	// A var statement writes the name node in its name field.
	gdscript: {
		identifiers: ['identifier', 'name'],
		writes: [{ type: 'set_body' }, { type: 'assignment' }, { type: 'augmented_assignment' }, { type: 'variable_statement', field: 'name' }],
	},
	// The parameters are one variable_declaration beside the name: float input[], float gain. A value => target writes its last operand.
	chuck: { parameterLists: ['variable_declaration'], writes: [{ type: 'overload_definition' }, { type: 'reference_declaration' }, { type: 'variable_declaration' }, { type: 'chuck_operation', last: true }] },
	// A call names its function in the entity field, which Exit(x) needs to read as a return.
	pascal: { callee: 'entity' },
	// A def is a decl_def and a closure a val_closure; each holds its parameters in a list of its own.
	nu: { functions: ['decl_def', 'val_closure'], parameterLists: ['parameter_bracks', 'parameter_pipes'] },
};

/** The part of a grammars.json entry that matches a file to its grammar. */
export interface GrammarEntry {
	name: string;        // wasm file stem
	languageIds: string[];
	fileTypes: string[]; // file extensions without the dot, or whole file names (as in tree-sitter.json)
}

/** The part of grammars.json that the reader needs. */
export interface GrammarManifest {
	grammars: GrammarEntry[];
}

/** The document's language id when a table or grammar knows it, else the id of the grammar its file name matches. */
function resolveLanguageId(grammars: GrammarEntry[], languageId: string, fileName: string | undefined): string {
	if (languages[languageId] || !fileName || grammars.some(grammar => grammar.languageIds.includes(languageId))) {
		return languageId;
	}
	const baseName = basename(fileName);
	const extension = extname(baseName).slice(1).toLowerCase();
	const match = grammars.find(grammar => grammar.fileTypes.includes(baseName)) ?? grammars.find(grammar => grammar.fileTypes.includes(extension));
	return match?.languageIds[0] ?? languageId;
}

/** Returns the wasm grammar name for a VS Code language id, else for the file's extension or name. */
export function grammarFor(grammars: GrammarEntry[], languageId: string, fileName?: string): string {
	const id = resolveLanguageId(grammars, languageId, fileName);
	return languages[id]?.grammar ?? grammars.find(grammar => grammar.languageIds.includes(id))?.name ?? id;
}

/** Returns the hand-written table for a language, or one guessed from its grammar. */
export function tableFor(grammars: GrammarEntry[], languageId: string, language: TreeSitter.Language, fileName?: string): LanguageTable {
	const id = resolveLanguageId(grammars, languageId, fileName);
	return languages[id] ?? guessedTable(language, grammarFor(grammars, id));
}

/** The table guessed from a grammar's node type names, with that grammar's corrections. */
export function guessedTable(language: TreeSitter.Language, grammar: string): LanguageTable {
	return { ...guessTable(language, grammar), ...guessOverrides[grammar] };
}
