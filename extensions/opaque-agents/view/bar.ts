/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { barModel, chipIcons } from './barModel.ts';
import type { BarChip } from './barModel.ts';
import type { BarLayout, ChipFacts, ChipId } from './chips.ts';
import { element } from './dom.ts';

/** Facts and layout provided to the bar. */
export interface BarHost {
	layout(): BarLayout;
	facts(): ChipFacts;
	press(id: ChipId): void;
}

/** Renders the bar under a terminal pane. */
export class Bar {
	readonly element: HTMLDivElement;
	private readonly _host: BarHost;
	private readonly _left: HTMLElement;
	private readonly _right: HTMLElement;
	private _last = '';

	constructor(host: BarHost) {
		this._host = host;
		this.element = element('div', 'bar');
		this._left = element('div', 'side left');
		this._right = element('div', 'side right');
		this.element.append(this._left, this._right);
	}

	/** Renders the bar when the model changed. */
	render(): void {
		const model = barModel(this._host.layout(), this._host.facts());
		const key = JSON.stringify(model);
		if (key === this._last) {
			return;
		}
		this._last = key;
		this._renderSide(this._left, model.left);
		this._renderSide(this._right, model.right);
	}

	private _renderSide(side: HTMLElement, chips: readonly BarChip[]): void {
		side.replaceChildren(...chips.map(chip => this._renderChip(chip)));
	}

	private _renderChip(chip: BarChip): HTMLElement {
		const node = element(chip.pressable ? 'button' : 'span', 'chip');
		if (chip.id === 'inbox' && chip.text === '0') {
			node.className = 'chip none';
		}
		node.title = chip.title;
		const glyph = element('span', 'glyph');
		glyph.setAttribute('aria-hidden', 'true');
		glyph.textContent = chipIcons[chip.id];
		node.append(glyph);
		if (chip.id === 'changes') {
			this._appendChanges(node, chip.text);
		} else {
			node.append(element('span', 'text', chip.text));
		}
		if (chip.pressable) {
			node.addEventListener('click', () => {
				this._host.press(chip.id);
			});
		}
		return node;
	}

	private _appendChanges(node: HTMLElement, text: string): void {
		const match = /^(.*?)(\+\d+)\s+(-\d+)$/u.exec(text);
		if (!match) {
			node.append(element('span', 'text', text));
			return;
		}
		node.append(element('span', 'text', match[1].trimEnd()));
		node.append(' ');
		node.append(element('span', 'add', match[2]));
		node.append(' ');
		node.append(element('span', 'del', match[3]));
	}
}
