/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The inline rename box: it takes the place of a pane's or a tab's name until Enter, Escape or a click elsewhere.

import { renamedTo } from './names.ts';

/**
 * Replaces `target` with a text box, and puts `target` back when the box ends.
 * @param target The element that shows the name now.
 * @param initial The name the box starts with.
 * @param done Called once: the new name (empty when the user cleared it), or undefined when nothing is to be saved
 * (Escape, a click elsewhere, or Enter without a change).
 */
export function showRenameBox(target: HTMLElement, initial: string, done: (name: string | undefined) => void): void {
	const input = document.createElement('input');
	input.className = 'rename';
	input.value = initial;
	let finished = false;
	const finish = (save: boolean) => {
		if (finished) {
			return;
		}
		finished = true;
		input.replaceWith(target);
		done(save ? renamedTo(initial, input.value) : undefined);
	};
	input.addEventListener('keydown', event => {
		event.stopPropagation();
		if (event.key === 'Enter') {
			event.preventDefault();
			finish(true);
		} else if (event.key === 'Escape') {
			event.preventDefault();
			finish(false);
		}
	});
	input.addEventListener('blur', () => finish(false));
	input.addEventListener('pointerdown', event => event.stopPropagation());
	input.addEventListener('dblclick', event => event.stopPropagation());
	target.replaceWith(input);
	input.focus();
	input.select();
}
