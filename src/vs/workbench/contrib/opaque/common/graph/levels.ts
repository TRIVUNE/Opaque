/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type { Graph } from './graph.js';

/** The 3 levels of the graph: a folder's files, a file's functions, one function's statements. */
export type GraphLevel = 'repository' | 'file' | 'function';

/**
 * The ids of the boxes to open to show `folder` ('a/b', from the graph's own folder), outermost first.
 * It stops at the first segment that matches no box with branches, so a folder that is gone shows its nearest parent.
 */
export function folderBoxIds(top: Graph, folder: string): number[] {
	const ids: number[] = [];
	let graph = top;
	for (const segment of folder.split('/').filter(part => part !== '')) {
		const box = graph.boxes.find(entry => entry.label === segment && entry.branches?.length);
		const next = box?.branches?.[0]?.graph;
		if (!box || !next) {
			break;
		}
		ids.push(box.id);
		graph = next;
	}
	return ids;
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
