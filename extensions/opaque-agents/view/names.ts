/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/** What a pane's name is made of, from the strongest source to the weakest. */
export interface PaneNameParts {
	/** The name the user typed. */
	userName?: string;
	/** The title the program set (OSC 0 and 2). */
	title?: string;
	/** The last part of the working folder. */
	folder?: string;
	/** The pane's number, for when nothing else is known. */
	number: number;
}

/** Whether a title is only the path of a program. Windows shells set it themselves, so it names nothing. */
function isProgramPath(title: string): boolean {
	return /^([a-z]:[\\/]|\\\\|\/).*\.(exe|com|cmd|bat)"?$/iu.test(title.trim());
}

/** The pane's name: the user's, else the program's title, else the folder, else `Terminal N`. */
export function paneName(parts: PaneNameParts): string {
	const title = parts.title === undefined || isProgramPath(parts.title) ? undefined : parts.title;
	for (const candidate of [parts.userName, title, parts.folder]) {
		const text = candidate?.trim();
		if (text) {
			return text;
		}
	}
	return `Terminal ${parts.number}`;
}

/** The last part of a folder path, with / or \ as separator. */
export function folderName(cwd: string | undefined): string | undefined {
	const parts = (cwd ?? '').split(/[\\/]+/u).filter(part => part !== '');
	return parts.length === 0 ? undefined : parts[parts.length - 1];
}

/** A name without the number that `numberDuplicates` adds: "opaque 2" gives "opaque". */
export function withoutNumber(name: string): string {
	return name.replace(/(?<=.) \d+$/u, '');
}

/**
 * Numbers the automatic names that repeat: "Opaque", "Opaque 2", "Opaque 3", in the order given. Names the user typed
 * are never changed and do not count.
 */
export function numberDuplicates(entries: ReadonlyArray<{ readonly name: string; readonly automatic: boolean }>): string[] {
	const seen = new Map<string, number>();
	return entries.map(entry => {
		if (!entry.automatic) {
			return entry.name;
		}
		const count = (seen.get(entry.name) ?? 0) + 1;
		seen.set(entry.name, count);
		return count === 1 ? entry.name : `${entry.name} ${count}`;
	});
}

/**
 * What a rename box saves: undefined when the text is the one it started with (Enter without a change must not turn an
 * automatic name into the user's name), else the trimmed text, which is empty when the user cleared it.
 */
export function renamedTo(initial: string, typed: string): string | undefined {
	const name = typed.trim();
	return name === initial.trim() ? undefined : name;
}
