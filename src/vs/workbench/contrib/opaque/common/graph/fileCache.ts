/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type { ModulePaths } from './languages.js';

/** What the workspace graph needs of an import: the module it names, and the names it brings in. */
export interface ModuleImport {
	module: string;
	names: { name: string; typeOnly?: boolean }[];
}

/** What the workspace reader keeps of one file: its imports, its module rules when its language has them, and its purpose. */
export interface FileEntry {
	mtime: number;
	imports: ModuleImport[];
	rules?: ModulePaths;
	purpose?: string;
}

// Raise this whenever what `readImports`, `filePurpose` or a module table returns changes.
export const CACHE_VERSION = 2;

/** The entries as the text of the cache file. */
export function encodeCache(entries: ReadonlyMap<string, FileEntry>): string {
	return JSON.stringify({ version: CACHE_VERSION, entries: [...entries] });
}

/** The entries of a cache file's text. Text that is not a cache of this version gives an empty map, and a bad entry is skipped. */
export function decodeCache(text: string): Map<string, FileEntry> {
	const entries = new Map<string, FileEntry>();
	try {
		const data = JSON.parse(text);
		if (data?.version !== CACHE_VERSION || !Array.isArray(data.entries)) {
			return entries;
		}
		for (const item of data.entries) {
			const [key, entry] = Array.isArray(item) ? item : [];
			if (typeof key === 'string' && typeof entry?.mtime === 'number' && Array.isArray(entry.imports)) {
				entries.set(key, entry);
			}
		}
	} catch {
		return new Map();
	}
	return entries;
}
