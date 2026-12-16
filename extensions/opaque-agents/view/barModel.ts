/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { chipText } from './chips.ts';
import type { BarLayout, ChipFacts, ChipId } from './chips.ts';

/** A rendered chip in the bar model. */
export interface BarChip {
	readonly id: ChipId;
	readonly text: string;
	readonly title: string;
	readonly pressable: boolean;
}

const pressable = new Set<ChipId>(['folder', 'branch', 'pullRequest', 'changes', 'inbox']);

const titles: Readonly<Record<ChipId, string>> = {
	folder: 'Open Folder in Code',
	branch: 'Show Changes',
	pullRequest: 'Show Pull Request',
	changes: 'Show Changes',
	account: '',
	inbox: 'Show Inbox',
	machine: '',
	time: '',
	date: '',
	node: '',
	python: '',
	model: '',
};

/** Codicon characters for each chip. */
export const chipIcons: Readonly<Record<ChipId, string>> = {
	folder: '\uEA83',
	branch: '\uEC6F',
	pullRequest: '\uEA64',
	changes: '\uEAE1',
	account: '\uEB99',
	inbox: '\uEAA2',
	machine: '\uEA7A',
	time: '\uEA82',
	date: '\uEAB0',
	node: '\uEB17',
	python: '\uEC39',
	model: '\uEC20',
};

/** Builds the pure model for the bar. */
export function barModel(layout: BarLayout, facts: ChipFacts): { left: BarChip[]; right: BarChip[] } {
	const toChips = (ids: readonly ChipId[]): BarChip[] => {
		const result: BarChip[] = [];
		for (const id of ids) {
			const text = chipText(id, facts);
			if (text === undefined) {
				continue;
			}
			const title = titles[id] || text;
			result.push({ id, text, title, pressable: pressable.has(id) });
		}
		return result;
	};
	return { left: toChips(layout.left), right: toChips(layout.right) };
}

