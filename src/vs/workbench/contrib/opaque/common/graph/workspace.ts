/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { posix } from '../../../../../base/common/path.js';
import type { Box, Cord, Graph } from './graph.js';
import type { ModulePaths } from './languages.js';
import { addCord, addPorts } from './plan.js';

/** How many last parts of a module are dropped at most when the whole module names no file (Rust's crate::graph::layout). */
const MAX_DROPPED_PARTS = 2;

/** The base names of a folder's README file, whose purpose becomes the folder box's purpose. */
export const README_NAME = /^readme(\.|$)/i;

/** Where a workspace file sits: its folder, and its box id inside that folder's graph. */
interface Placement {
	folder: string;
	id: number;
}

/**
 * The workspace file an import names, or undefined when it names none (a package, a system header).
 * All paths are workspace-relative with '/'.
 */
export function resolveImport(module: string, fromFile: string, files: ReadonlySet<string>, rules: ModulePaths): string | undefined {
	const folder = posix.dirname(fromFile);
	const relative = relativeBase(module, folder, rules);
	if (relative !== undefined) {
		return firstFile([relative], files, rules);
	}
	// A module that names no file may name a symbol inside one: drop its last part and try the file that holds it.
	let parts = moduleParts(module, rules);
	for (let dropped = 0; dropped <= MAX_DROPPED_PARTS && parts.length > 0; dropped++) {
		const modulePath = parts.join('/');
		const found = firstFile([posix.join(folder, modulePath), modulePath], files, rules);
		if (found !== undefined || parts.length < 2) {
			return found;
		}
		parts = parts.slice(0, -1);
	}
	return undefined;
}

/**
 * The base path of a relative module, or undefined when the module is not relative.
 * './a' and '../a' count from the importer's folder; Python's leading dots climb one folder per dot after the first.
 */
function relativeBase(module: string, folder: string, rules: ModulePaths): string | undefined {
	if (module.startsWith('./') || module.startsWith('../')) {
		return posix.join(folder, module);
	}
	const dots = /^\.+/.exec(module)?.[0].length ?? 0;
	if (rules.separator !== '.' || dots === 0) {
		return undefined;
	}
	let base = folder;
	for (let climbed = 1; climbed < dots; climbed++) {
		base = posix.join(base, '..');
	}
	const rest = module.slice(dots);
	return rest === '' ? base : posix.join(base, rest.split(rules.separator).join('/'));
}

/** The parts of a module, without the first part when it means the workspace root (Rust's crate). */
function moduleParts(module: string, rules: ModulePaths): string[] {
	const parts = module.split(rules.separator);
	return rules.dropFirst?.includes(parts[0]) ? parts.slice(1) : parts;
}

/**
 * The first workspace file that a base path names: the base with one ending, else the base's index file with one ending.
 * A base that climbs above the workspace names nothing.
 */
function firstFile(bases: string[], files: ReadonlySet<string>, rules: ModulePaths): string | undefined {
	for (const base of bases) {
		const path = posix.normalize(base);
		if (path === '..' || path.startsWith('../')) {
			continue;
		}
		const candidates = [
			...rules.endings.map(ending => path + ending),
			...rules.indexNames.flatMap(index => rules.endings.map(ending => posix.join(path, index + ending))),
		];
		const found = candidates.find(candidate => files.has(candidate));
		if (found !== undefined) {
			return found;
		}
	}
	return undefined;
}

/**
 * The graph of a workspace: each folder with files is a group box, each file a box inside it, and each import that names
 * another workspace file a cord from that file to the importer. A cord between files of two folders joins their folder boxes.
 * `rulesFor` gives a file's module rules; a file without rules draws no cords. `name` labels the files at the root.
 * A file with a purpose gives its box that purpose, and a folder takes the purpose of its README file.
 */
export function workspaceGraph(files: { path: string; imports: string[]; purpose?: string }[], rulesFor: (path: string) => ModulePaths | undefined, name: string): Graph {
	const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path));
	const paths = new Set(sorted.map(file => file.path));
	const folders = new Map<string, Graph>();
	const placements = new Map<string, Placement>();
	const readmePurposes = new Map<string, string>();
	for (const file of sorted) {
		const folder = posix.dirname(file.path);
		const graph = folderGraph(folders, folder, name);
		const id = graph.boxes.length + 1;
		const box: Box = { id, label: posix.basename(file.path), file: file.path, start: 0, end: 0, inlets: [], outlets: [] };
		if (file.purpose !== undefined) {
			box.purpose = file.purpose;
			if (README_NAME.test(posix.basename(file.path))) {
				readmePurposes.set(folder, file.purpose);
			}
		}
		graph.boxes.push(box);
		placements.set(file.path, { folder, id });
	}

	const folderEntries = [...folders].sort(([a], [b]) => a.localeCompare(b));
	const folderIds = new Map(folderEntries.map(([folder], index) => [folder, index + 1]));
	const folderId = (folder: string): number => folderIds.get(folder)!;
	const topCords: Cord[] = [];
	for (const file of sorted) {
		const rules = rulesFor(file.path);
		if (!rules) {
			continue;
		}
		for (const module of file.imports) {
			const target = resolveImport(module, file.path, paths, rules);
			const from = target === undefined || target === file.path ? undefined : placements.get(target);
			const to = placements.get(file.path);
			if (from === undefined || to === undefined) {
				continue;
			}
			if (from.folder === to.folder) {
				addCord(folderGraph(folders, to.folder, name).cords, { from: from.id, to: to.id, name: '' });
			} else {
				addCord(topCords, { from: folderId(from.folder), to: folderId(to.folder), name: '' });
			}
		}
	}

	const folderBoxes = folderEntries.map(([folder, graph], index): Box => {
		const box: Box = { id: index + 1, label: graph.name, start: 0, end: 0, inlets: [], outlets: [], kind: 'control', branches: [{ name: '', graph }] };
		const purpose = readmePurposes.get(folder);
		if (purpose !== undefined) {
			box.purpose = purpose;
		}
		return box;
	});
	for (const [, graph] of folderEntries) {
		addPorts(graph.boxes, graph.cords);
	}
	addPorts(folderBoxes, topCords);
	return { name, boxes: folderBoxes, cords: topCords };
}

/** The graph of one workspace folder, made with its label on first use: the root folder is labelled with the workspace name. */
function folderGraph(folders: Map<string, Graph>, folder: string, name: string): Graph {
	const existing = folders.get(folder);
	if (existing) {
		return existing;
	}
	const graph: Graph = { name: folder === '.' ? name : folder, boxes: [], cords: [] };
	folders.set(folder, graph);
	return graph;
}
