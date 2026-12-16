/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultBindings, isModifierKey, PrefixKeys, type KeyLike } from '../../view/keys.ts';

function press(key: string, modifiers: { altKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; code?: string } = {}): KeyLike {
	return { key, code: modifiers.code ?? '', altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, isComposing: false, ...modifiers } as KeyLike;
}

const altW = () => press('w', { altKey: true });

test('Alt+W then v splits right', () => {
	const keys = new PrefixKeys(defaultBindings);
	assert.equal(keys.handle(altW()), 'swallow');
	assert.equal(keys.handle(press('v')), 'splitRight');
});

test('Alt+W then x passes x on', () => {
	const keys = new PrefixKeys(defaultBindings);
	assert.equal(keys.handle(altW()), 'swallow');
	assert.equal(keys.handle(press('x')), 'pass');
	// The prefix is gone: v is plain input now.
	assert.equal(keys.handle(press('v')), 'pass');
});

test('a key without the prefix passes', () => {
	const keys = new PrefixKeys(defaultBindings);
	assert.equal(keys.handle(press('v')), 'pass');
	assert.equal(keys.handle(press('w')), 'pass');
});

test('Alt may still be held after the prefix, and Shift alone keeps the prefix', () => {
	const keys = new PrefixKeys(defaultBindings);
	keys.handle(altW());
	assert.equal(keys.handle(press('Shift', { shiftKey: true })), 'swallow');
	assert.equal(keys.handle(press('z', { altKey: true })), 'zoom');
});

test('digits go to tabs, = equalizes, arrows move focus, and a Ctrl key after the prefix passes', () => {
	const keys = new PrefixKeys(defaultBindings);
	const after = (event: KeyLike) => { keys.handle(altW()); return keys.handle(event); };
	assert.equal(after(press('3')), 'gotoTab3');
	assert.equal(after(press('=')), 'equalize');
	assert.equal(after(press('ArrowLeft')), 'focusLeft');
	assert.equal(after(press('h')), 'focusLeft');
	assert.equal(after(press('q')), 'close');
	assert.equal(after(press('v', { ctrlKey: true })), 'pass');
});

test('the prefix is also found by the key code, and the second key by its code', () => {
	const keys = new PrefixKeys(defaultBindings);
	assert.equal(keys.handle(press('∑', { altKey: true, code: 'KeyW' })), 'swallow');
	assert.equal(keys.handle(press('?', { code: 'KeyT' })), 'newTab');
});

test('keys while composing pass', () => {
	const keys = new PrefixKeys(defaultBindings);
	assert.equal(keys.handle({ ...altW(), isComposing: true }), 'pass');
});

test('the prefix is dropped after 2 s without a key', () => {
	const keys = new PrefixKeys(defaultBindings);
	assert.equal(keys.handle(altW(), 1000), 'swallow');
	assert.equal(keys.handle(press('v'), 3000), 'splitRight');
	keys.handle(altW(), 10_000);
	assert.equal(keys.handle(press('v'), 12_001), 'pass');
	// Dropped means plain input: a second v is not an action either.
	assert.equal(keys.handle(press('v'), 12_002), 'pass');
});

test('disarm drops the prefix, for a lost focus', () => {
	const keys = new PrefixKeys(defaultBindings);
	keys.handle(altW(), 0);
	keys.disarm();
	assert.equal(keys.handle(press('v'), 1), 'pass');
});

test('Alt+W twice sends Alt+W to the program and drops the prefix', () => {
	const keys = new PrefixKeys(defaultBindings);
	assert.equal(keys.handle(altW(), 0), 'swallow');
	assert.equal(keys.handle(altW(), 1), 'pass');
	assert.equal(keys.handle(press('v'), 2), 'pass');
});

test('Alt+W then Enter splits best, b switches the places, a opens the activity list', () => {
	const keys = new PrefixKeys(defaultBindings);
	const after = (event: KeyLike) => { keys.handle(altW()); return keys.handle(event); };
	assert.equal(after(press('Enter')), 'splitBest');
	assert.equal(after(press('b')), 'toggleSidebar');
	assert.equal(after(press('a')), 'activity');
});

test('keys that are only modifiers are told apart from keys that reach a program', () => {
	assert.deepEqual(['Shift', 'Control', 'Alt', 'Meta', 'a', 'Enter'].map(isModifierKey), [true, true, true, true, false, false]);
});
