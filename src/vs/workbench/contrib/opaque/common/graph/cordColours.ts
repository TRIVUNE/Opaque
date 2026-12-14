/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/** The colours a cord can be given, in the order of the menu. The stylesheet draws each one from the theme's chart colours. */
export const CORD_COLOURS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'] as const;

export type CordColour = typeof CORD_COLOURS[number];

/** The colour of each cord of one graph, by the cord's key. */
export type CordColours = Record<string, CordColour>;

/** The key of a cord that stays the same while its two boxes keep their keys: the keys of its ends and its name. */
export function cordKey(fromKey: string, toKey: string, name: string): string {
	return `${fromKey}>${toKey} ${name}`;
}

function isCordColour(value: unknown): value is CordColour {
	return CORD_COLOURS.some(colour => colour === value);
}

/** The saved colours of every graph, by graph key, from their stored text. Text that is not that, and any entry that is not a colour, is dropped. */
export function parseCordColours(text: string | undefined): Record<string, CordColours> {
	const all: Record<string, CordColours> = {};
	try {
		const parsed: unknown = text ? JSON.parse(text) : undefined;
		if (!parsed || typeof parsed !== 'object') {
			return all;
		}
		for (const [graphKey, saved] of Object.entries(parsed)) {
			const colours: CordColours = {};
			for (const [key, colour] of Object.entries(saved && typeof saved === 'object' ? saved : {})) {
				if (isCordColour(colour)) {
					colours[key] = colour;
				}
			}
			all[graphKey] = colours;
		}
	} catch {
		return {};
	}
	return all;
}

/** The colours with the cord's colour set, or removed when `colour` is undefined. */
export function withCordColour(colours: CordColours, key: string, colour: CordColour | undefined): CordColours {
	const { [key]: _removed, ...rest } = colours;
	return colour === undefined ? rest : { ...rest, [key]: colour };
}
