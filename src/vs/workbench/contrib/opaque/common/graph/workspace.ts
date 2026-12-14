/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { posix } from '../../../../../base/common/path.js';
import type { Box, Cord, Graph } from './graph.js';
import type { ModuleImport } from './fileCache.js';
import type { ModulePaths } from './languages.js';
import { addPorts } from './plan.js';

/** How many last parts of a module are dropped at most when the whole module names no file (Rust's crate::graph::layout). */
const MAX_DROPPED_PARTS = 2;

/** The base names of a folder's README file, whose purpose becomes the folder box's purpose. */
export const README_NAME = /^readme(\.|$)/i;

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
		// TypeScript writes the compiled ending: './a.js' names the file 'a.ts'.
		const withoutScriptEnding = path.replace(/\.(?:mjs|cjs|jsx?)$/, '');
		// The candidates are tried one by one, in this order, so a base that names nothing costs only its lookups.
		const folderPrefix = path === '.' ? '' : path.endsWith('/') ? path : path + '/';
		const stems = [path, ...(withoutScriptEnding === path ? [] : [withoutScriptEnding])];
		for (const stem of stems) {
			const found = rules.endings.map(ending => stem + ending).find(candidate => files.has(candidate));
			if (found !== undefined) {
				return found;
			}
		}
		for (const index of rules.indexNames) {
			const found = rules.endings.map(ending => folderPrefix + index + ending).find(candidate => files.has(candidate));
			if (found !== undefined) {
				return found;
			}
		}
	}
	return undefined;
}

/** One workspace folder while its graph is built: what it holds, the box ids they get and the graph made from them. */
interface FolderNode {
	folders: Map<string, FolderNode>;
	files: { name: string; path: string; purpose?: string }[];
	readmePurpose?: string;
	ids: Map<string, number>;
	cords: Map<string, Cord>; // the graph's cords by their ends and name
	graph: Graph;
}

/** An empty folder node whose graph is named `name`. */
function newFolderNode(name: string): FolderNode {
	return { folders: new Map(), files: [], ids: new Map(), cords: new Map(), graph: { name, boxes: [], cords: [] } };
}

/** Fills the node's graph: one box per sub-folder (opening into its own graph), then one per file, each in name order. */
function fillGraph(node: FolderNode): void {
	const folderNames = [...node.folders.keys()].sort((a, b) => a.localeCompare(b));
	for (const name of folderNames) {
		const child = node.folders.get(name)!;
		fillGraph(child);
		const id = node.graph.boxes.length + 1;
		const box: Box = { id, label: name, start: 0, end: 0, inlets: [], outlets: [], kind: 'folder', branches: [{ name: '', graph: child.graph }] };
		if (child.readmePurpose !== undefined) {
			box.purpose = child.readmePurpose;
		}
		node.graph.boxes.push(box);
		node.ids.set(name, id);
	}
	for (const file of [...node.files].sort((a, b) => a.name.localeCompare(b.name))) {
		const id = node.graph.boxes.length + 1;
		const box: Box = { id, label: file.name, file: file.path, start: 0, end: 0, inlets: [], outlets: [] };
		if (file.purpose !== undefined) {
			box.purpose = file.purpose;
		}
		node.graph.boxes.push(box);
		node.ids.set(file.name, id);
	}
}

/**
 * Counts the names one file imports from another: each cord goes from the child of the lowest common folder that holds the imported file
 * to the child that holds the importer. Two files in the same child are counted deeper, so they give no cord here.
 * A cord stays type-only while every import it counts is. `names` maps each name to whether it is type-only.
 */
function countImport(root: FolderNode, importedPath: string, importerPath: string, names: ReadonlyMap<string, boolean>): void {
	const imported = importedPath.split('/');
	const importer = importerPath.split('/');
	let common = 0;
	while (common < imported.length - 1 && common < importer.length - 1 && imported[common] === importer[common]) {
		common++;
	}
	let node = root;
	for (const folder of imported.slice(0, common)) {
		node = node.folders.get(folder)!;
	}
	const from = node.ids.get(imported[common]);
	const to = node.ids.get(importer[common]);
	if (from === undefined || to === undefined || from === to) {
		return;
	}
	// A folder box would need an outlet for every name its files export, so its outlet is named after the box it feeds instead.
	const sender = node.graph.boxes[from - 1]; // ids count the boxes from 1
	const folderCordName = sender.kind === 'folder' ? node.graph.boxes[to - 1].label : undefined;
	for (const [name, typeOnly] of names) {
		const cordName = folderCordName ?? name;
		const key = `${from} ${to} ${cordName}`;
		const existing = node.cords.get(key);
		if (existing) {
			existing.count = (existing.count ?? 1) + 1;
			if (!typeOnly) {
				delete existing.typeOnly;
			}
		} else {
			const cord: Cord = { from, to, name: cordName, toPort: sender.label, ...(typeOnly ? { typeOnly: true as const } : {}) };
			node.graph.cords.push(cord);
			node.cords.set(key, cord);
		}
	}
}

/** Gives every box of the node's graph, and of the graphs inside it, its port names. */
function addAllPorts(node: FolderNode): void {
	addPorts(node.graph.boxes, node.graph.cords);
	for (const child of node.folders.values()) {
		addAllPorts(child);
	}
}

/**
 * The graph of a workspace's root folder: one box per sub-folder and per file, folders first, each in name order.
 * A folder box opens into the graph of that folder. Each name a file imports from another workspace file counts once as a cord
 * from the imported box to the importer's box, in the lowest folder that holds them both; the same name from several files makes one cord with a count.
 * `rulesFor` gives a file's module rules; a file without rules draws no cords. `name` labels the root graph.
 * A file with a purpose gives its box that purpose, and a folder takes the purpose of its README file.
 */
export function workspaceGraph(files: { path: string; imports: ModuleImport[]; purpose?: string }[], rulesFor: (path: string) => ModulePaths | undefined, name: string): Graph {
	const steps = workspaceGraphSteps(files, rulesFor, name);
	let step = steps.next();
	while (!step.done) {
		step = steps.next();
	}
	return step.value;
}

/** How many files `workspaceGraphSteps` handles between two pauses. */
const FILES_PER_STEP = 1000;

/**
 * `workspaceGraph` in steps: it pauses (yields) after every `FILES_PER_STEP` files, so a caller can let the window draw between steps.
 * Run it to the end to get the graph.
 */
export function* workspaceGraphSteps(files: { path: string; imports: ModuleImport[]; purpose?: string }[], rulesFor: (path: string) => ModulePaths | undefined, name: string): Generator<void, Graph> {
	const paths = new Set(files.map(file => file.path));
	const root = newFolderNode(name);
	for (const [index, file] of files.entries()) {
		if (index % FILES_PER_STEP === FILES_PER_STEP - 1) {
			yield;
		}
		const parts = file.path.split('/');
		let node = root;
		for (const folder of parts.slice(0, -1)) {
			let child = node.folders.get(folder);
			if (!child) {
				child = newFolderNode(folder);
				node.folders.set(folder, child);
			}
			node = child;
		}
		const fileName = parts[parts.length - 1];
		node.files.push({ name: fileName, path: file.path, purpose: file.purpose });
		if (file.purpose !== undefined && README_NAME.test(fileName)) {
			node.readmePurpose = file.purpose;
		}
	}
	fillGraph(root);

	// Files of one folder often import the same modules, so what a module names is looked up once per language and folder.
	const resolved = new Map<ModulePaths, Map<string, string | undefined>>();
	for (const [index, file] of files.entries()) {
		if (index % FILES_PER_STEP === FILES_PER_STEP - 1) {
			yield;
		}
		const rules = rulesFor(file.path);
		if (!rules) {
			continue;
		}
		const known = resolved.get(rules) ?? new Map<string, string | undefined>();
		resolved.set(rules, known);
		const folder = file.path.slice(0, file.path.lastIndexOf('/') + 1);
		// A file that imports the same name from the same file twice counts once. Per target: each name, and whether it is type-only.
		const targets = new Map<string, Map<string, boolean>>();
		for (const { module, names } of file.imports) {
			const key = `${folder}\0${module}`;
			if (!known.has(key)) {
				known.set(key, resolveImport(module, file.path, paths, rules));
			}
			const target = known.get(key);
			if (target !== undefined && target !== file.path) {
				const taken = targets.get(target) ?? new Map<string, boolean>();
				names.forEach(imported => taken.set(imported.name, imported.typeOnly === true && (taken.get(imported.name) ?? true)));
				targets.set(target, taken);
			}
		}
		for (const [target, names] of targets) {
			countImport(root, target, file.path, names);
		}
	}
	addAllPorts(root);
	return root.graph;
}
