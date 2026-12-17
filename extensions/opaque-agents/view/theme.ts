/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The terminal colours: read from the webview's `--vscode-terminal-*` variables, each with a fixed fallback that equals
// `extensions/opaque-theme-classic/themes/opaque-neovim.json`. Pure: the page's variables come in through a reader. The
// types have the shape of Ghostty's, which this file does not import so that the tests need no page.

/** A colour, as Ghostty's engine takes it. */
export interface Rgb {
	readonly r: number;
	readonly g: number;
	readonly b: number;
}

/** The colours of a terminal, in the shape of Ghostty's theme. */
export interface TerminalColors {
	readonly foreground: Rgb;
	readonly background: Rgb;
	readonly cursor: Rgb;
	readonly palette: readonly Rgb[];
	readonly selectionBackground: string;
}

/** The ANSI colours' variable suffixes, in palette order (0 to 15), with their fallbacks. */
const ansiColors: ReadonlyArray<readonly [string, string]> = [
	['Black', '#141414'], ['Red', '#ffc0b9'], ['Green', '#b3f6c0'], ['Yellow', '#fce094'],
	['Blue', '#a6dbff'], ['Magenta', '#ffcaff'], ['Cyan', '#8cf8f7'], ['White', '#e4e4e4'],
	['BrightBlack', '#8a8a8a'], ['BrightRed', '#ffc0b9'], ['BrightGreen', '#b3f6c0'], ['BrightYellow', '#fce094'],
	['BrightBlue', '#a6dbff'], ['BrightMagenta', '#ffcaff'], ['BrightCyan', '#8cf8f7'], ['BrightWhite', '#f5f5f5'],
];

const fallbackBackground = '#141414';
const fallbackForeground = '#e4e4e4';
const fallbackSelection = '#4a4a4a';

/** A colour of `#rgb`, `#rrggbb` or `#rrggbbaa` (the alpha is dropped); the fallback for anything else. */
export function parseColor(text: string, fallback: Rgb): Rgb {
	const hex = /^#(?<digits>[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/iu.exec(text.trim())?.groups?.digits;
	if (hex === undefined) {
		return fallback;
	}
	const full = hex.length === 3 ? [...hex].map(digit => digit + digit).join('') : hex;
	return { r: parseInt(full.slice(0, 2), 16), g: parseInt(full.slice(2, 4), 16), b: parseInt(full.slice(4, 6), 16) };
}

/** The theme for the terminals, from a reader of CSS variables (name in, value or empty text out). */
export function buildTheme(read: (variable: string) => string): TerminalColors {
	const color = (variable: string, fallback: string) => parseColor(read(variable), parseColor(fallback, { r: 0, g: 0, b: 0 }));
	const foreground = color('--vscode-terminal-foreground', fallbackForeground);
	const selection = read('--vscode-terminal-selectionBackground').trim();
	return {
		background: color('--vscode-terminal-background', fallbackBackground),
		foreground,
		cursor: parseColor(read('--vscode-terminalCursor-foreground'), foreground),
		palette: ansiColors.map(([name, fallback]) => color(`--vscode-terminal-ansi${name}`, fallback)),
		selectionBackground: /^#[0-9a-f]{3,8}$/iu.test(selection) ? selection : fallbackSelection,
	};
}
