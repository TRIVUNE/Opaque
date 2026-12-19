/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The latest folder of each terminal, kept in terminals.json next to server.json. After a PC restart the server and its
// shells are gone; a shell that starts again under the same name starts in the folder saved here.

import * as fs from 'node:fs';
import * as fsPromises from 'node:fs/promises';
import * as path from 'node:path';

const saveDelayMs = 1000;
const dayMs = 24 * 60 * 60 * 1000;
const maxAgeMs = 30 * dayMs;

interface SavedEntry {
	cwd: string;
	savedAt: number;
}

/**
 * Decodes a shell integration report of the folder.
 * @param data The OSC 633 payload after `633;`, for example `P;Cwd=C:\\x3bfoo;nonce`.
 * @returns The folder, or undefined when the payload does not report one.
 */
export function decodeCwdReport(data: string): string | undefined {
	const prefix = 'P;Cwd=';
	if (!data.startsWith(prefix)) {
		return undefined;
	}
	const end = data.indexOf(';', prefix.length);
	const value = data.slice(prefix.length, end === -1 ? undefined : end);
	return value.replace(/\\(\\|x(?<code>[0-9a-f]{2}))/giu, (_match: string, escaped: string, code: string | undefined) => (
		code === undefined ? escaped : String.fromCharCode(parseInt(code, 16))
	));
}

/** The saved folders file. */
export class SavedFolders {
	private readonly entries: Map<string, SavedEntry>;
	private readonly target: string;
	private readonly stateDir: string;
	private saveTimer: NodeJS.Timeout | undefined;
	private saving: Promise<void> = Promise.resolve();

	/**
	 * Loads the file. A missing or broken file means no saved folders.
	 * @param stateDir The folder that holds terminals.json.
	 */
	static async load(stateDir: string): Promise<SavedFolders> {
		const entries = new Map<string, SavedEntry>();
		try {
			const parsed = JSON.parse(await fsPromises.readFile(path.join(stateDir, 'terminals.json'), 'utf8')) as { terminals?: Record<string, SavedEntry> };
			const oldest = Date.now() - maxAgeMs;
			for (const [name, entry] of Object.entries(parsed.terminals ?? {})) {
				if (typeof entry?.cwd === 'string' && typeof entry.savedAt === 'number' && entry.savedAt >= oldest) {
					entries.set(name, { cwd: entry.cwd, savedAt: entry.savedAt });
				}
			}
		} catch {
			entries.clear();
		}
		return new SavedFolders(stateDir, entries);
	}

	private constructor(stateDir: string, entries: Map<string, SavedEntry>) {
		this.stateDir = stateDir;
		this.target = path.join(stateDir, 'terminals.json');
		this.entries = entries;
	}

	/**
	 * The folder saved for a terminal.
	 * @param name The terminal name.
	 * @returns The folder, or undefined when none is saved, it is not an absolute Windows path, or it is gone.
	 */
	folderOf(name: string): string | undefined {
		const cwd = this.entries.get(name)?.cwd;
		if (cwd === undefined || !path.win32.isAbsolute(cwd)) {
			return undefined;
		}
		try {
			// One stat when a shell starts, where the caller needs the answer at once (the shell's start folder).
			// eslint-disable-next-line local/code-no-sync-fs
			return fs.statSync(cwd).isDirectory() ? cwd : undefined;
		} catch {
			return undefined;
		}
	}

	/**
	 * Remembers the folder of a terminal. Saves later. The same folder is saved again once a day, so a shell that stays
	 * in one folder is not dropped as old.
	 * @param name The terminal name.
	 * @param cwd The folder it is in now.
	 */
	set(name: string, cwd: string): void {
		const entry = this.entries.get(name);
		if (entry?.cwd === cwd && Date.now() - entry.savedAt < dayMs) {
			return;
		}
		this.entries.set(name, { cwd, savedAt: Date.now() });
		this.scheduleSave();
	}

	/**
	 * Forgets a terminal. Saves later.
	 * @param name The terminal name.
	 */
	remove(name: string): void {
		if (this.entries.delete(name)) {
			this.scheduleSave();
		}
	}

	/** Saves now when a save is waiting. The returned promise settles when the file is written. */
	flush(): Promise<void> {
		if (this.saveTimer !== undefined) {
			clearTimeout(this.saveTimer);
			this.saveTimer = undefined;
			this.save();
		}
		return this.saving;
	}

	private scheduleSave(): void {
		clearTimeout(this.saveTimer);
		this.saveTimer = setTimeout(() => {
			this.saveTimer = undefined;
			this.save();
		}, saveDelayMs);
	}

	/** Writes a temporary file in the same folder, then renames it over terminals.json. One save runs at a time. */
	private save(): void {
		const content = JSON.stringify({ version: 1, terminals: Object.fromEntries(this.entries) });
		this.saving = this.saving.then(async () => {
			const temporary = `${this.target}.${process.pid}.tmp`;
			try {
				await fsPromises.mkdir(this.stateDir, { recursive: true });
				await fsPromises.writeFile(temporary, content);
				await fsPromises.rename(temporary, this.target);
			} catch (error) {
				console.error(`Could not save terminals.json: ${(error as Error).message}`);
			}
		});
	}
}
