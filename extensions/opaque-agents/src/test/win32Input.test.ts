import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { encodeWin32Input, Win32ModeTracker } from '../../view/ghostty/win32Input.ts';

const plain = { shiftKey: false, ctrlKey: false, altKey: false, down: true };

describe('encodeWin32Input', () => {
	test('encodes a with shift', () => {
		assert.equal(encodeWin32Input({ ...plain, code: 'KeyA', key: 'A', shiftKey: true }), '\x1b[65;30;65;1;16;1_');
	});

	test('encodes Enter', () => {
		assert.equal(encodeWin32Input({ ...plain, code: 'Enter', key: 'Enter' }), '\x1b[13;28;13;1;0;1_');
	});

	test('encodes a key release', () => {
		assert.equal(encodeWin32Input({ ...plain, code: 'KeyA', key: 'a', down: false }), '\x1b[65;30;97;0;0;1_');
	});

	test('encodes Ctrl+C as the control character and an arrow as an enhanced key', () => {
		assert.equal(encodeWin32Input({ ...plain, code: 'KeyC', key: 'c', ctrlKey: true }), '\x1b[67;46;3;1;8;1_');
		assert.equal(encodeWin32Input({ ...plain, code: 'ArrowUp', key: 'ArrowUp' }), '\x1b[38;72;0;1;256;1_');
	});

	test('gives nothing for a key without a code', () => {
		assert.equal(encodeWin32Input({ ...plain, code: '', key: 'Dead' }), undefined);
		assert.equal(encodeWin32Input({ ...plain, code: 'BrowserBack', key: 'BrowserBack' }), undefined);
	});

	test('encodes NumpadAdd and a Meta key', () => {
		assert.equal(encodeWin32Input({ ...plain, code: 'NumpadAdd', key: '+' }), '\x1b[107;78;43;1;0;1_');
		assert.equal(encodeWin32Input({ ...plain, code: 'MetaLeft', key: 'Meta' }), '\x1b[91;91;0;1;256;1_');
	});

	test('encodes Ctrl+[ , Ctrl+Space and Ctrl+\\ as control characters', () => {
		assert.equal(encodeWin32Input({ ...plain, code: 'BracketLeft', key: '[', ctrlKey: true }), '\x1b[219;26;27;1;8;1_');
		assert.equal(encodeWin32Input({ ...plain, code: 'Space', key: ' ', ctrlKey: true }), '\x1b[32;57;0;1;8;1_');
		assert.equal(encodeWin32Input({ ...plain, code: 'Backslash', key: '\\', ctrlKey: true }), '\x1b[220;43;28;1;8;1_');
	});
});

describe('Win32ModeTracker', () => {
	test('follows 9001 on and off, also when a switch is split between chunks', () => {
		const tracker = new Win32ModeTracker();
		tracker.feed('hello \x1b[?90');
		assert.equal(tracker.isOn, false);
		tracker.feed('01h more');
		assert.equal(tracker.isOn, true);
		tracker.feed('\x1b[?9001l');
		assert.equal(tracker.isOn, false);
		tracker.feed('\x1b[?9001h\x1b[?1049h');
		assert.equal(tracker.isOn, true);
	});

	test('does not count the same switch twice when a short chunk repeats the tail', () => {
		const tracker = new Win32ModeTracker();
		tracker.feed('\x1b[?9001h');
		tracker.feed('x');
		tracker.feed('\x1b[?9001l');
		tracker.feed('y');
		assert.equal(tracker.isOn, false);
	});
});
