/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { programIcon, type ProgramIcon } from '../../view/programIcons.ts';

/** Where an icon comes from, without its drawing. */
function source(icon: ProgramIcon): string {
	return icon.kind === 'svg' ? `svg ${icon.viewBox}` : `${icon.font} ${icon.code.codePointAt(0)?.toString(16)}`;
}

test('the agents have their own mark, and aliases, case and .exe do not matter', () => {
	const claude = programIcon('claude', undefined);
	assert.equal(claude.kind === 'svg' && claude.color, '#d97757');
	for (const alias of ['Claude', 'claude-code', 'CLAUDE.EXE', 'claude.exe']) {
		assert.deepEqual(programIcon(alias, undefined), claude, alias);
	}
	assert.deepEqual(programIcon('openai', undefined), programIcon('codex', undefined));
	assert.deepEqual(programIcon('cursor-agent', undefined), programIcon('cursor', undefined));
	assert.notDeepEqual(programIcon('codex', undefined), claude);
	assert.equal(programIcon('devin', undefined).kind, 'svg');
	assert.equal(programIcon('ollama', undefined).kind, 'svg');
});

test('the app of a status wins over the program name; an app we do not know leaves the program', () => {
	assert.deepEqual(programIcon('node', 'claude-code'), programIcon('claude', undefined));
	assert.deepEqual(programIcon('node.exe', 'Codex'), programIcon('codex', undefined));
	assert.deepEqual(programIcon('pwsh', 'some-new-agent'), programIcon('pwsh', undefined));
});

test('shells and tools have a font glyph', () => {
	const table: Array<[string, string]> = [
		['powershell', 'codicon ebc7'], ['pwsh.exe', 'codicon ebc7'], ['cmd', 'codicon ebc4'], ['bash', 'codicon ebca'],
		['git', 'codicon ea68'], ['python', 'codicon ec39'], ['python3.exe', 'codicon ec39'], ['ruby', 'codicon eb48'],
		['copilot', 'codicon ec1e'], ['vim', 'nerd e62b'], ['nvim', 'nerd e6ae'], ['docker', 'nerd f308'],
		['npm', 'nerd e71e'], ['pnpm', 'nerd e71e'], ['yarn', 'nerd e71e'], ['node', 'nerd e718'], ['cargo', 'nerd e7a8'], ['rustc', 'nerd e7a8'], ['go', 'nerd e627'],
	];
	assert.deepEqual(table.map(([name]) => [name, source(programIcon(name, undefined))]), table);
});

test('anything else, and nothing, is a plain terminal', () => {
	assert.equal(source(programIcon('some-tool', undefined)), 'codicon ea85');
	assert.equal(source(programIcon(undefined, undefined)), 'codicon ea85');
	assert.equal(source(programIcon('', '')), 'codicon ea85');
});
