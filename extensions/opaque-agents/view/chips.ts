/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/** A chip shown in the bar under a terminal pane. */
export type ChipId = 'folder' | 'branch' | 'pullRequest' | 'changes' | 'account' | 'inbox' | 'machine' | 'time' | 'date' | 'node' | 'python' | 'model';

/** The chips in display order. */
export const chipIds: readonly ChipId[] = ['folder', 'branch', 'pullRequest', 'changes', 'account', 'inbox', 'machine', 'time', 'date', 'node', 'python', 'model'];

/** Where the chips sit. */
export interface BarLayout {
	readonly left: readonly ChipId[];
	readonly right: readonly ChipId[];
}

/** The default bar layout. */
export const defaultBar: BarLayout = { left: ['folder', 'branch', 'pullRequest'], right: ['changes', 'account', 'inbox'] };

const knownChips = new Set<string>(chipIds);

/** Reads a bar layout setting. */
export function checkBar(value: unknown): BarLayout {
	if (typeof value !== 'object' || value === null) {
		return defaultBar;
	}
	const record = value as Record<string, unknown>;
	const leftValue = record['left'];
	const rightValue = record['right'];
	if (!Array.isArray(leftValue) && !Array.isArray(rightValue)) {
		return defaultBar;
	}
	const used = new Set<string>();
	const read = (side: unknown): readonly ChipId[] => {
		if (!Array.isArray(side)) {
			return [];
		}
		const result: ChipId[] = [];
		for (const item of side) {
			if (typeof item !== 'string' || !knownChips.has(item) || used.has(item)) {
				continue;
			}
			used.add(item);
			result.push(item as ChipId);
		}
		return result;
	};
	return { left: read(leftValue), right: read(rightValue) };
}

/** Facts a chip can show. */
export interface ChipFacts {
	readonly folder?: string;
	readonly branch?: string;
	readonly detached?: boolean;
	readonly ahead?: number;
	readonly behind?: number;
	readonly pullRequest?: { readonly number: number; readonly state: string; readonly draft: boolean };
	readonly files?: number;
	readonly added?: number;
	readonly removed?: number;
	readonly email?: string;
	readonly plan?: string;
	readonly user?: string;
	readonly unread?: number;
	readonly machine?: string;
	readonly time?: string;
	readonly date?: string;
	readonly node?: string;
	readonly python?: string;
	readonly model?: string;
}

/** The text for a chip, or undefined when it should not be drawn. */
export function chipText(id: ChipId, facts: ChipFacts): string | undefined {
	switch (id) {
		case 'folder':
			return folderName(facts.folder);
		case 'branch':
			return branchText(facts);
		case 'pullRequest':
			return pullRequestText(facts.pullRequest);
		case 'changes':
			return changesText(facts);
		case 'account':
			return accountText(facts);
		case 'inbox':
			return facts.unread === undefined ? undefined : String(facts.unread);
		case 'machine':
			return facts.machine;
		case 'time':
			return facts.time;
		case 'date':
			return facts.date;
		case 'node':
			return facts.node === undefined ? undefined : `Node ${facts.node.replace(/^v/u, '')}`;
		case 'python':
			return facts.python === undefined ? undefined : `Python ${facts.python}`;
		case 'model':
			return facts.model;
	}
}

function folderName(folder: string | undefined): string | undefined {
	if (folder === undefined) {
		return undefined;
	}
	const parts = folder.split(/[\\/]+/u).filter(part => part !== '');
	if (parts.length === 0) {
		return undefined;
	}
	const last = parts[parts.length - 1];
	// A drive root like "C:\" splits to ["C:"].
	return last;
}

function branchText(facts: ChipFacts): string | undefined {
	if (facts.branch === undefined) {
		return undefined;
	}
	const name = facts.detached ? 'detached' : facts.branch;
	let text = name;
	if ((facts.ahead ?? 0) > 0) {
		text += ` ↑${facts.ahead}`;
	}
	if ((facts.behind ?? 0) > 0) {
		text += ` ↓${facts.behind}`;
	}
	return text;
}

function pullRequestText(pullRequest: ChipFacts['pullRequest']): string | undefined {
	if (pullRequest === undefined) {
		return undefined;
	}
	let state: string;
	if (pullRequest.draft) {
		state = 'Draft';
	} else if (pullRequest.state === 'MERGED') {
		state = 'Merged';
	} else if (pullRequest.state === 'CLOSED') {
		state = 'Closed';
	} else {
		state = 'Open';
	}
	return `#${pullRequest.number} ${state}`;
}

function changesText(facts: ChipFacts): string | undefined {
	if (facts.files === undefined || facts.files === 0) {
		return undefined;
	}
	const label = facts.files === 1 ? 'file' : 'files';
	return `${facts.files} ${label} +${facts.added ?? 0} -${facts.removed ?? 0}`;
}

function accountText(facts: ChipFacts): string | undefined {
	if (facts.email !== undefined && facts.plan !== undefined) {
		return `${facts.email}  ${facts.plan}`;
	}
	if (facts.email !== undefined) {
		return facts.email;
	}
	if (facts.plan !== undefined) {
		return facts.plan;
	}
	return facts.user;
}
