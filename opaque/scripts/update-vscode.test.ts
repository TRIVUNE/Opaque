/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyProductOverlay, collectCommandIds, isKeptOurs } from './update-vscode.ts';

const vscodeProduct = '{\n\t"nameShort": "Code - OSS",\n\t"dataFolderName": ".vscode-oss",\n\t"win32MutexName": "code-oss",\n\t"serverGreeting": [],\n\t"urlProtocol": "code-oss"\n}\n';

test('the product overlay replaces values, keeps key order, appends new keys and keeps VS Code\'s format', () => {
	assert.equal(applyProductOverlay(vscodeProduct, {}), vscodeProduct);
	assert.equal(
		applyProductOverlay(vscodeProduct, { dataFolderName: '.opaque', nameShort: 'Opaque', applicationName: 'opaque' }),
		'{\n\t"nameShort": "Opaque",\n\t"dataFolderName": ".opaque",\n\t"win32MutexName": "code-oss",\n\t"serverGreeting": [],\n\t"urlProtocol": "code-oss",\n\t"applicationName": "opaque"\n}\n',
	);
});

test('command ids come from keybindings, runCommands arguments, menus and executeCommand, without Opaque\'s own', () => {
	const packageJson = {
		contributes: {
			commands: [{ command: 'opaque.mine' }],
			keybindings: [
				{ command: 'runCommands', args: { commands: ['workbench.action.focusLeftGroup', { command: 'opaque.mine', args: {} }, { command: 'workbench.action.splitEditor' }] } },
				{ command: 'opaque.mine' },
				{ command: 'workbench.action.terminal.copyLastCommandOutput' },
			],
			menus: { 'editor/title': [{ command: 'opaque.mine' }, { command: 'workbench.action.closeActiveEditor' }, { submenu: 'x' }] },
		},
	};
	const source = `await vscode.commands.executeCommand('vscode.openWith', uri);
		await vscode.commands.executeCommand<(vscode.Location | vscode.LocationLink)[]>("vscode.executeDefinitionProvider", uri);
		await vscode.commands.executeCommand('setContext', 'opaque.flag', true);
		await vscode.commands.executeCommand(dynamic);`;
	assert.deepStrictEqual(collectCommandIds([packageJson], [source]), [
		'runCommands',
		'vscode.executeDefinitionProvider',
		'vscode.openWith',
		'workbench.action.closeActiveEditor',
		'workbench.action.focusLeftGroup',
		'workbench.action.splitEditor',
		'workbench.action.terminal.copyLastCommandOutput',
	]);
});

test('a conflicted icon or logo that OPAQUE_CHANGES.md lists is kept ours, anything else is not', () => {
	const changesMd = [
		'| `resources/win32/code.ico`, `resources/linux/code.png` | icon |',
		'| `resources/win32/inno-big-*.bmp` | installer |',
		'| `src/vs/workbench/browser/media/code-icon.svg` | logo |',
		'| `src/vs/workbench/browser/parts/editor/media/letterpress-{dark,light}.svg` | faint logo |',
		'| `product.json` | name |',
	].join('\n');
	assert.deepStrictEqual(
		[
			'resources/win32/code.ico',
			'resources/win32/inno-big-125.bmp',
			'src/vs/workbench/browser/media/code-icon.svg',
			'src/vs/workbench/browser/parts/editor/media/letterpress-light.svg',
			'src/vs/workbench/browser/parts/editor/media/letterpress-hcDark.svg',
			'src/vs/base/common/strings.ts',
			'resources/win32/other.ico',
			'product.json',
		].map(file => isKeptOurs(file, changesMd)),
		[true, true, true, true, false, false, false, false],
	);
});
