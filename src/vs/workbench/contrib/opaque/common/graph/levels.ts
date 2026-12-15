/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type { Box, Graph } from './graph.js';

/** One opened box on the way to the shown graph: the box's id, and which of its branches is shown. */
export interface OpenStep {
	readonly id: number;
	readonly branch: number;
}

/** A step that exists in the graph read now: the box, the index of the shown branch and that branch's graph. */
export interface OpenedStep {
	readonly box: Box;
	readonly branch: number;
	readonly graph: Graph;
}

/**
 * The boxes opened along `path`, outermost first. It stops at the first id that is no box with branches.
 * A branch that no longer exists (its code was deleted) becomes the first one.
 */
export function openedSteps(top: Graph, path: readonly OpenStep[]): OpenedStep[] {
	const opened: OpenedStep[] = [];
	let graph = top;
	for (const step of path) {
		const box = graph.boxes.find(entry => entry.id === step.id);
		if (!box?.branches?.length) {
			break;
		}
		const branch = box.branches[step.branch] ? step.branch : 0;
		graph = box.branches[branch].graph;
		opened.push({ box, branch, graph });
	}
	return opened;
}

/** Reads the steps of a closed box's `data-opens`: tokens separated by spaces, `id` for the first branch and `id:branch` for a later one. */
export function parseOpenSteps(tokens: string): OpenStep[] {
	return tokens.split(' ').map(token => {
		const [id, branch = '0'] = token.split(':');
		return { id: Number(id), branch: Number(branch) };
	});
}

/** The name of an opened box in the key its graph's positions and cord colours are saved under. The first branch keeps the bare label, as saved before branches could be chosen. */
export function stepKeyName(box: Box, branch: number): string {
	return branch === 0 ? box.label : `${box.label}\u001f${branch}`;
}

/** What the pane calls a branch. A reader names a branch after the grammar, which says `consequence` for then and `except_clause` for except. */
export function branchTitle(name: string): string {
	if (name === 'consequence') {
		return 'then';
	}
	if (name === 'alternative') {
		return 'else';
	}
	return name.replace(/_clause$/, '');
}

/** The 3 levels of the graph: a folder's files, a file's functions, one function's statements. */
export type GraphLevel = 'repository' | 'file' | 'function';

/**
 * The steps to open to show `folder` ('a/b', from the graph's own folder), outermost first.
 * It stops at the first segment that matches no box with branches, so a folder that is gone shows its nearest parent.
 */
export function folderSteps(top: Graph, folder: string): OpenStep[] {
	const steps: OpenStep[] = [];
	let graph = top;
	for (const segment of folder.split('/').filter(part => part !== '')) {
		const box = graph.boxes.find(entry => entry.label === segment && entry.branches?.length);
		const next = box?.branches?.[0]?.graph;
		if (!box || !next) {
			break;
		}
		steps.push({ id: box.id, branch: 0 });
		graph = next;
	}
	return steps;
}

/**
 * What going up does: close the last opened box when there is one, else move to the parent level.
 * Undefined when there is nothing above (the repository level with no opened box).
 */
export function upStep(level: GraphLevel, openedCount: number): 'pop' | 'file' | 'repository' | undefined {
	if (openedCount > 0) {
		return 'pop';
	}
	if (level === 'function') {
		return 'file';
	}
	return level === 'file' ? 'repository' : undefined;
}
