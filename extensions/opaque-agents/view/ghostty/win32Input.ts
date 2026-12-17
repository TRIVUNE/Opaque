/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// Microsoft's win32-input-mode (DEC private mode 9001): the program asks for every key press and release as
// `CSI Vk ; Sc ; Uc ; Kd ; Cs ; Rc _`, as Windows' ConPTY does. Ghostty's key encoder has no such option, so Opaque
// writes it here. Pure data in, text out: no DOM.

/** The parts of a key event that the encoding reads. A `KeyboardEvent` has all of them. */
export interface Win32KeyEvent {
	readonly code: string;
	readonly key: string;
	readonly shiftKey: boolean;
	readonly ctrlKey: boolean;
	readonly altKey: boolean;
	readonly down: boolean;
}

/** Windows' control key state flags (dwControlKeyState). */
const leftAltPressed = 0x2;
const leftCtrlPressed = 0x8;
const shiftPressed = 0x10;
const enhancedKey = 0x100;

/** Virtual key code, scan code and whether the key is an "enhanced" one, by `KeyboardEvent.code`. */
const keys = new Map<string, readonly [vk: number, scan: number, enhanced?: boolean]>();

const letterScans = [0x1e, 0x30, 0x2e, 0x20, 0x12, 0x21, 0x22, 0x23, 0x17, 0x24, 0x25, 0x26, 0x32, 0x31, 0x18, 0x19, 0x10, 0x13, 0x1f, 0x14, 0x16, 0x2f, 0x11, 0x2d, 0x15, 0x2c];
for (let index = 0; index < 26; index++) {
	keys.set('Key' + String.fromCharCode(65 + index), [0x41 + index, letterScans[index]]);
}
for (let digit = 1; digit <= 10; digit++) {
	keys.set('Digit' + (digit % 10), [0x30 + (digit % 10), digit + 1]);
}
for (let number = 1; number <= 12; number++) {
	keys.set('F' + number, [0x6f + number, number <= 10 ? 0x3a + number : number === 11 ? 0x57 : 0x58]);
}
const others: ReadonlyArray<readonly [string, number, number, boolean?]> = [
	['Backquote', 0xc0, 0x29], ['Minus', 0xbd, 0x0c], ['Equal', 0xbb, 0x0d], ['BracketLeft', 0xdb, 0x1a],
	['BracketRight', 0xdd, 0x1b], ['Backslash', 0xdc, 0x2b], ['Semicolon', 0xba, 0x27], ['Quote', 0xde, 0x28],
	['Comma', 0xbc, 0x33], ['Period', 0xbe, 0x34], ['Slash', 0xbf, 0x35], ['IntlBackslash', 0xe2, 0x56],
	['Space', 0x20, 0x39], ['Backspace', 0x08, 0x0e], ['Tab', 0x09, 0x0f], ['Enter', 0x0d, 0x1c],
	['Escape', 0x1b, 0x01], ['NumpadEnter', 0x0d, 0x1c, true],
	['ArrowUp', 0x26, 0x48, true], ['ArrowDown', 0x28, 0x50, true], ['ArrowLeft', 0x25, 0x4b, true],
	['ArrowRight', 0x27, 0x4d, true], ['Home', 0x24, 0x47, true], ['End', 0x23, 0x4f, true],
	['PageUp', 0x21, 0x49, true], ['PageDown', 0x22, 0x51, true], ['Insert', 0x2d, 0x52, true],
	['Delete', 0x2e, 0x53, true], ['CapsLock', 0x14, 0x3a],
	['ShiftLeft', 0x10, 0x2a], ['ShiftRight', 0x10, 0x36], ['ControlLeft', 0x11, 0x1d],
	['ControlRight', 0x11, 0x1d, true], ['AltLeft', 0x12, 0x38], ['AltRight', 0x12, 0x38, true],
	['MetaLeft', 0x5b, 0x5b, true], ['MetaRight', 0x5c, 0x5c, true], ['ContextMenu', 0x5d, 0x5d, true],
	['NumLock', 0x90, 0x45, true], ['NumpadMultiply', 0x6a, 0x37], ['NumpadAdd', 0x6b, 0x4e],
	['NumpadSubtract', 0x6d, 0x4a], ['NumpadDecimal', 0x6e, 0x53], ['NumpadDivide', 0x6f, 0x35, true],
];
const numpadScans = [0x52, 0x4f, 0x50, 0x51, 0x4b, 0x4c, 0x4d, 0x47, 0x48, 0x49];
for (let digit = 0; digit <= 9; digit++) {
	keys.set('Numpad' + digit, [0x60 + digit, numpadScans[digit]]);
}
for (const [code, vk, scan, enhanced] of others) {
	keys.set(code, [vk, scan, enhanced]);
}

/** The control character that Ctrl plus a key gives besides the letters, by `KeyboardEvent.code`. */
const controlCharacters: Readonly<Record<string, number>> = { Space: 0, Digit2: 0, BracketLeft: 27, Backslash: 28, BracketRight: 29, Digit6: 30, Minus: 31 };

/** The characters a key sends by itself, whatever `key` says. */
const namedCharacters: Readonly<Record<string, number>> = { Enter: 13, Tab: 9, Backspace: 8, Escape: 27 };

/** The character units a key event types: none for keys that type nothing. */
function characterUnits(event: Win32KeyEvent): number[] {
	const named = namedCharacters[event.key];
	if (named !== undefined) {
		return [named];
	}
	if (event.key.length === 0 || event.key.length > 2) {
		return [0];
	}
	const units = Array.from({ length: event.key.length }, (_, index) => event.key.charCodeAt(index));
	if (units.length === 1 && event.ctrlKey && !event.altKey && /^[a-z]$/i.test(event.key)) {
		// Ctrl+letter types the control character, as the Windows console reports it.
		return [event.key.toLowerCase().charCodeAt(0) - 96];
	}
	const control = event.ctrlKey && !event.altKey && units.length === 1 ? controlCharacters[event.code] : undefined;
	if (control !== undefined) {
		return [control];
	}
	return event.key.length === 2 && (units[0] & 0xfc00) !== 0xd800 ? [0] : units;
}

/**
 * Encodes one key press or release as win32-input-mode text. Keys that are not known (and keys
 * without a code, such as dead keys and IME) give `undefined`: the caller then uses another encoder.
 * @param event The key event.
 */
export function encodeWin32Input(event: Win32KeyEvent): string | undefined {
	const known = keys.get(event.code);
	if (known === undefined) {
		return undefined;
	}
	const [vk, scan, enhanced] = known;
	const state = (event.shiftKey ? shiftPressed : 0) | (event.ctrlKey ? leftCtrlPressed : 0) | (event.altKey ? leftAltPressed : 0) | (enhanced === true ? enhancedKey : 0);
	return characterUnits(event)
		.map(unit => `\x1b[${vk};${scan};${unit};${event.down ? 1 : 0};${state};1_`)
		.join('');
}

/** Longest start of `CSI ? 9001 h` that a chunk of output can end with. */
const longestPrefix = '\x1b[?9001'.length;
const modeSwitch = /\x1b\[\?9001(?<setting>[hl])/gu;

/** Follows whether the program asked for win32-input-mode in its output, across chunk boundaries. */
export class Win32ModeTracker {
	private enabled = false;
	private tail = '';

	/** Whether the mode is on now. */
	get isOn(): boolean {
		return this.enabled;
	}

	/**
	 * Reads the next piece of output.
	 * @param text Decoded terminal output.
	 */
	feed(text: string): void {
		const joined = this.tail + text;
		for (const match of joined.matchAll(modeSwitch)) {
			this.enabled = match.groups?.setting === 'h';
		}
		this.tail = joined.slice(-longestPrefix);
	}
}
