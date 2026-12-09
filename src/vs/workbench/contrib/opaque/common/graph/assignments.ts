/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/**
 * How a language writes a new variable holding a value, by VS Code language id: `{name}` and `{value}` are filled in.
 * A language missing here copies the form of an assignment already in the function (D24).
 */
const javascriptForm = 'const {name} = {value};';

const assignmentForms: Record<string, string> = {
	typescript: javascriptForm,
	typescriptreact: javascriptForm,
	javascript: javascriptForm,
	javascriptreact: javascriptForm,
	python: '{name} = {value}',
	rust: 'let {name} = {value};',
	go: '{name} := {value}',
	cpp: 'auto {name} = {value};',
	csharp: 'var {name} = {value};',
	java: 'var {name} = {value};',
	kotlin: 'val {name} = {value}',
	swift: 'let {name} = {value}',
	ruby: '{name} = {value}',
	lua: 'local {name} = {value}',
	julia: '{name} = {value}',
	r: '{name} <- {value}',
};

export function assignmentForm(languageId: string): string | undefined {
	return assignmentForms[languageId];
}

/** The first unused name `value1`, `value2`, ...: gen's name for an unnamed result. */
export function freeValueName(used: Iterable<string>): string {
	const taken = new Set(used);
	let index = 1;
	while (taken.has(`value${index}`)) {
		index++;
	}
	return `value${index}`;
}
