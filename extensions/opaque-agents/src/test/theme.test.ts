/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildTheme, parseColor } from '../../view/theme.ts';

const fallback = { r: 1, g: 2, b: 3 };

test('parseColor reads #rgb, #rrggbb and #rrggbbaa, with or without spaces', () => {
	assert.deepEqual(parseColor('#fa0', fallback), { r: 255, g: 170, b: 0 });
	assert.deepEqual(parseColor(' #141414 ', fallback), { r: 20, g: 20, b: 20 });
	assert.deepEqual(parseColor('#E4E4E480', fallback), { r: 228, g: 228, b: 228 });
});

test('parseColor gives the fallback for junk', () => {
	for (const junk of ['', 'red', '#12', '#12345', '#gggggg', 'rgb(1, 2, 3)', '141414']) {
		assert.deepEqual(parseColor(junk, fallback), fallback, junk);
	}
});

test('buildTheme with no variables is the Classic Neovim theme', () => {
	const theme = buildTheme(() => '');
	assert.deepEqual(theme.background, { r: 20, g: 20, b: 20 });
	assert.deepEqual(theme.foreground, { r: 228, g: 228, b: 228 });
	assert.deepEqual(theme.cursor, theme.foreground);
	assert.equal(theme.palette?.length, 16);
	assert.deepEqual(theme.palette?.[8], { r: 138, g: 138, b: 138 });
	assert.deepEqual(theme.palette?.[15], { r: 245, g: 245, b: 245 });
	assert.equal(theme.selectionBackground, '#4a4a4a');
});

test('buildTheme reads the variables, and the cursor follows the foreground when it has none', () => {
	const variables: Record<string, string> = {
		'--vscode-terminal-background': '#000000',
		'--vscode-terminal-foreground': '#ffffff',
		'--vscode-terminal-ansiRed': '#ff0000',
		'--vscode-terminal-ansiBrightWhite': 'junk',
		'--vscode-terminal-selectionBackground': '#112233',
	};
	const theme = buildTheme(name => variables[name] ?? '');
	assert.deepEqual(theme.background, { r: 0, g: 0, b: 0 });
	assert.deepEqual(theme.cursor, { r: 255, g: 255, b: 255 });
	assert.deepEqual(theme.palette?.[1], { r: 255, g: 0, b: 0 });
	assert.deepEqual(theme.palette?.[15], { r: 245, g: 245, b: 245 });
	assert.equal(theme.selectionBackground, '#112233');
	const withCursor = buildTheme(name => name === '--vscode-terminalCursor-foreground' ? '#00ff00' : '');
	assert.deepEqual(withCursor.cursor, { r: 0, g: 255, b: 0 });
});
