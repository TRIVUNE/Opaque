/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { numberDuplicates, paneName, renamedTo, withoutNumber } from '../../view/names.ts';

test('user name wins', () => {
	assert.equal(paneName({ userName: 'build', title: 'vim', folder: 'app', number: 1 }), 'build');
});

test('empty user name falls back to the title', () => {
	assert.equal(paneName({ userName: '  ', title: 'vim', folder: 'app', number: 1 }), 'vim');
});

test('folder when there is no title', () => {
	assert.equal(paneName({ title: '', folder: 'app', number: 1 }), 'app');
});

test('a title that is only a program path is no name', () => {
	assert.equal(paneName({ title: 'C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', folder: 'Opaque', number: 1 }), 'Opaque');
	assert.equal(paneName({ title: 'build app.exe', folder: 'Opaque', number: 1 }), 'build app.exe');
	assert.equal(paneName({ userName: 'C:\\tools\\a.exe', folder: 'Opaque', number: 1 }), 'C:\\tools\\a.exe');
});

test('Terminal 3 when nothing else', () => {
	assert.equal(paneName({ number: 3 }), 'Terminal 3');
	assert.equal(paneName({ userName: '', title: ' ', folder: '', number: 3 }), 'Terminal 3');
});

test('repeated automatic names get a number from the second on, in order', () => {
	const auto = (name: string) => ({ name, automatic: true });
	assert.deepEqual(numberDuplicates([auto('Opaque'), auto('vim'), auto('Opaque'), auto('Opaque')]), ['Opaque', 'vim', 'Opaque 2', 'Opaque 3']);
});

test('names typed by the user are never changed and do not count', () => {
	const entries = [{ name: 'Opaque', automatic: false }, { name: 'Opaque', automatic: true }, { name: 'Opaque', automatic: false }, { name: 'Opaque', automatic: true }];
	assert.deepEqual(numberDuplicates(entries), ['Opaque', 'Opaque', 'Opaque', 'Opaque 2']);
});

test('rename: Enter without a change saves nothing, a change or a clear does', () => {
	assert.equal(renamedTo('Opaque', 'Opaque'), undefined);
	assert.equal(renamedTo('Opaque', '  Opaque  '), undefined);
	assert.equal(renamedTo('Opaque', 'Build'), 'Build');
	assert.equal(renamedTo('Opaque', '   '), '');
	assert.equal(renamedTo('', ''), undefined);
});

test('withoutNumber takes the number off a numbered name', () => {
	assert.equal(withoutNumber('b2-harness 2'), 'b2-harness');
	assert.equal(withoutNumber('Terminal 3'), 'Terminal');
	assert.equal(withoutNumber('opaque'), 'opaque');
	assert.equal(withoutNumber('7'), '7');
});
