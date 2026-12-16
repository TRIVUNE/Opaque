/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { readGit, readPullRequest } from './gitInfo.ts';
import type { GitFacts, PullRequestFacts, Run } from './gitInfo.ts';

/** Git and pull request facts for a folder. */
export interface FolderFacts {
	readonly folder: string;
	readonly git?: GitFacts;
	readonly pullRequest?: PullRequestFacts;
}

interface Entry {
	readonly folder: string;
	git?: GitFacts;
	gitAt?: number;
	pullRequest?: PullRequestFacts;
	prAt?: number;
	prBranch?: string;
	lastRead: number;
	inflight?: Promise<FolderFacts>;
}

const gitTtl = 5000;
const prTtl = 60000;
const maxFolders = 50;

/** Reads and caches git and pull request facts for folders. */
export class FolderFactsReader {

	private readonly _run: Run;
	private readonly _now: () => number;
	private readonly _entries = new Map<string, Entry>();

	constructor(run: Run, now: () => number) {
		this._run = run;
		this._now = now;
	}

	/** Reads facts for a folder. Never throws. */
	async read(folder: string): Promise<FolderFacts> {
		const entry = this._entry(folder);
		const now = this._now();
		entry.lastRead = now;
		if (entry.inflight) {
			return entry.inflight;
		}
		const gitFresh = entry.gitAt !== undefined && now - entry.gitAt < gitTtl;
		const branch = gitFresh ? entry.git?.branch : undefined;
		const prFresh = entry.prAt !== undefined && now - entry.prAt < prTtl && (!gitFresh || branch === entry.prBranch);
		if (gitFresh && prFresh) {
			return this._facts(entry);
		}
		const promise = this._read(entry, gitFresh, prFresh);
		entry.inflight = promise;
		try {
			return await promise;
		} finally {
			if (entry.inflight === promise) {
				entry.inflight = undefined;
			}
		}
	}

	/** Drops the kept git facts of a folder. The pull request stays. */
	forget(folder: string): void {
		const entry = this._entries.get(folder);
		if (!entry) {
			return;
		}
		entry.git = undefined;
		entry.gitAt = undefined;
		entry.inflight = undefined;
	}

	private async _read(entry: Entry, gitFresh: boolean, prFresh: boolean): Promise<FolderFacts> {
		try {
			if (!gitFresh) {
				const git = await readGit(entry.folder, this._run);
				entry.git = git;
				entry.gitAt = this._now();
			}
			const branch = entry.git?.branch;
			const detached = entry.git?.detached === true;
			const branchChanged = branch !== entry.prBranch;
			const needsPr = !prFresh || branchChanged;
			if (needsPr) {
				if (branch !== undefined && !detached) {
					const pullRequest = await readPullRequest(entry.folder, this._run);
					entry.pullRequest = pullRequest;
					entry.prAt = this._now();
					entry.prBranch = branch;
				} else {
					entry.pullRequest = undefined;
					entry.prAt = undefined;
					entry.prBranch = branch;
				}
			}
			return this._facts(entry);
		} catch {
			return { folder: entry.folder };
		}
	}

	private _facts(entry: Entry): FolderFacts {
		return {
			folder: entry.folder,
			...(entry.git ? { git: entry.git } : {}),
			...(entry.pullRequest ? { pullRequest: entry.pullRequest } : {}),
		};
	}

	private _entry(folder: string): Entry {
		let entry = this._entries.get(folder);
		if (entry) {
			return entry;
		}
		this._evict();
		entry = { folder, lastRead: this._now() };
		this._entries.set(folder, entry);
		return entry;
	}

	private _evict(): void {
		if (this._entries.size < maxFolders) {
			return;
		}
		let oldestKey: string | undefined;
		let oldestTime = Infinity;
		for (const [key, value] of this._entries) {
			if (value.lastRead < oldestTime) {
				oldestTime = value.lastRead;
				oldestKey = key;
			}
		}
		if (oldestKey !== undefined) {
			this._entries.delete(oldestKey);
		}
	}
}
