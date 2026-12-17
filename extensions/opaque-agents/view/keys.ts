/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/** What a key after the prefix can do. */
export type ActionName = 'splitRight' | 'splitBelow' | 'focusLeft' | 'focusRight' | 'focusUp' | 'focusDown' | 'zoom' | 'close' | 'undo' | 'rename' | 'newTab' | 'equalize' | 'splitBest' | 'toggleSidebar' | 'activity' | 'toggleTools'
	| 'gotoTab1' | 'gotoTab2' | 'gotoTab3' | 'gotoTab4' | 'gotoTab5' | 'gotoTab6' | 'gotoTab7' | 'gotoTab8' | 'gotoTab9';

/** The keys after `Alt+W`. */
export const defaultBindings: Readonly<Record<string, ActionName>> = {
	v: 'splitRight', s: 'splitBelow',
	h: 'focusLeft', j: 'focusDown', k: 'focusUp', l: 'focusRight',
	arrowleft: 'focusLeft', arrowdown: 'focusDown', arrowup: 'focusUp', arrowright: 'focusRight',
	z: 'zoom', q: 'close', u: 'undo', r: 'rename', t: 'newTab', '=': 'equalize', enter: 'splitBest', b: 'toggleSidebar', a: 'activity', p: 'toggleTools',
	1: 'gotoTab1', 2: 'gotoTab2', 3: 'gotoTab3', 4: 'gotoTab4', 5: 'gotoTab5', 6: 'gotoTab6', 7: 'gotoTab7', 8: 'gotoTab8', 9: 'gotoTab9',
};

/** The parts of a `KeyboardEvent` that the prefix reads. */
export interface KeyLike {
	readonly key: string;
	readonly code: string;
	readonly altKey: boolean;
	readonly ctrlKey: boolean;
	readonly metaKey: boolean;
	readonly isComposing: boolean;
}

const modifierKeys: ReadonlySet<string> = new Set(['Shift', 'Alt', 'Control', 'Meta', 'AltGraph', 'CapsLock']);

/** Whether a key is only a modifier: it reaches no program by itself. */
export function isModifierKey(key: string): boolean {
	return modifierKeys.has(key);
}

/** The binding name of a key: its own name, or the one its code gives when Alt changed the character. */
function bindingKey(e: KeyLike): string[] {
	const names = [e.key.toLowerCase()];
	if (/^Key[A-Z]$/u.test(e.code)) {
		names.push(e.code.slice(3).toLowerCase());
	} else if (/^Digit[0-9]$/u.test(e.code)) {
		names.push(e.code.slice(5));
	}
	return names;
}

/** How long the prefix waits for its second key. */
export const prefixTimeoutMs = 2000;

/** The prefix `Alt+W`, then one key. Like Ghostty, an unbound key after the prefix goes to the program and ends the prefix. */
export class PrefixKeys {
	private armed = false;
	private armedAt = 0;
	private readonly bindings: Readonly<Record<string, ActionName>>;

	constructor(bindings: Readonly<Record<string, ActionName>>) {
		this.bindings = bindings;
	}

	/** Drops the prefix: the window lost focus, so the second key would be meant for something else. */
	disarm(): void {
		this.armed = false;
	}

	/** Takes the prefix as pressed: a frame had the keyboard and passed it on. */
	arm(now: number): void {
		this.armed = true;
		this.armedAt = now;
	}

	/**
	 * Decides what a key press means.
	 * @param now The time of the press in milliseconds; the prefix is dropped when its second key comes more than 2 s late.
	 * @returns An action to run, 'swallow' to keep the key from the program, or 'pass' to let the program have it.
	 */
	handle(e: KeyLike, now = 0): ActionName | 'pass' | 'swallow' {
		if (this.armed && now - this.armedAt > prefixTimeoutMs) {
			this.armed = false;
		}
		if (e.isComposing) {
			this.armed = false;
			return 'pass';
		}
		const isPrefix = e.altKey && !e.ctrlKey && !e.metaKey && (e.key.toLowerCase() === 'w' || e.code === 'KeyW');
		if (isPrefix) {
			if (this.armed) {
				// Alt+W twice: the program gets one Alt+W.
				this.armed = false;
				return 'pass';
			}
			this.arm(now);
			return 'swallow';
		}
		if (!this.armed) {
			return 'pass';
		}
		if (modifierKeys.has(e.key)) {
			// Pressing Shift or releasing into Alt is not the second key.
			return 'swallow';
		}
		this.armed = false;
		if (e.ctrlKey || e.metaKey) {
			return 'pass';
		}
		for (const name of bindingKey(e)) {
			const action = Object.hasOwn(this.bindings, name) ? this.bindings[name] : undefined;
			if (action !== undefined) {
				return action;
			}
		}
		return 'pass';
	}
}
