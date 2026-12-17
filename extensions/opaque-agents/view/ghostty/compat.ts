// Small local stand-ins for what T3 Code's terminal files import from the rest of T3 Code's web app and its
// shared packages. The parts copied from T3 Code (MIT, Copyright (c) 2026 T3 Tools Inc.,
// https://github.com/pingdotgg/t3code) are the key matching, the thread search and the wrapped-line collector.
// Terminal links are not read in Opaque yet: extractTerminalLinks finds none.

// ---- assets: the webview tells where its bundled files are ----
export const assetUrls = { ghosttyWasm: "", ghosttyWritePtyWasm: "", symbolsFont: "" };

// ---- platform, layout, timing ----
export function isMacPlatform(platform: string): boolean {
  return /mac|iphone|ipad|ipod/i.test(platform);
}
export const SELECTION_MULTI_CLICK_INTERVAL_MS = 500;
export function getKeyboardLayoutMap(): undefined {
  return undefined;
}
/** Opaque draws its own font list; every family is accepted. */
export function isMonospaceFamily(_family: string): boolean {
  return true;
}
export function observeResize(element: Element, callback: () => void): () => void {
  const observer = new ResizeObserver(() => callback());
  observer.observe(element);
  return () => observer.disconnect();
}

// ---- messages: English only ----
export function msg(text: string): string {
  return text;
}
export function m(text: string): string {
  return text;
}
export function onCurrentMessagesChange(_listener: () => void): () => void {
  return () => {};
}

// ---- key matching (T3 Code packages/shared keybindings and keybindingMatching, without the Mac Option table) ----
export const US_SHIFTED_TO_UNSHIFTED_KEYS: ReadonlyMap<string, string> = new Map([
  ["!", "1"],
  ["@", "2"],
  ["#", "3"],
  ["$", "4"],
  ["%", "5"],
  ["^", "6"],
  ["&", "7"],
  ["*", "8"],
  ["(", "9"],
  [")", "0"],
  ["~", "`"],
  ["_", "-"],
  ["+", "="],
  ["{", "["],
  ["}", "]"],
  ["|", "\\"],
  [":", ";"],
  ['"', "'"],
  ["<", ","],
  [">", "."],
  ["?", "/"],
]);

export type ShortcutKeyboardLayoutMap = Pick<ReadonlyMap<string, string>, "get">;
export interface ShortcutEventLike {
  code?: string;
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}
const EVENT_CODE_SHORTCUT_KEYS: Readonly<Record<string, string>> = {
  Backquote: "`",
  Backslash: "\\",
  BracketLeft: "[",
  BracketRight: "]",
  Comma: ",",
  Digit0: "0",
  Digit1: "1",
  Digit2: "2",
  Digit3: "3",
  Digit4: "4",
  Digit5: "5",
  Digit6: "6",
  Digit7: "7",
  Digit8: "8",
  Digit9: "9",
  Equal: "=",
  Minus: "-",
  Period: ".",
  Quote: "'",
  Semicolon: ";",
  Slash: "/",
};

function normalizeEventKey(key: string): string {
  const normalized = key.toLowerCase();
  if (normalized === "esc") return "escape";
  return normalized;
}

function shortcutKeyFromEvent(
  event: Pick<ShortcutEventLike, "key" | "code" | "shiftKey" | "altKey">,
  keyboardLayoutMap?: ShortcutKeyboardLayoutMap,
): string {
  const layoutKey = normalizeEventKey(event.key);
  if (/^[a-z]$/.test(layoutKey)) return layoutKey;
  const mappedKey = event.code ? keyboardLayoutMap?.get(event.code)?.toLowerCase() : undefined;
  if (mappedKey && /^[a-z]$/.test(mappedKey)) return mappedKey;
  // An unshifted "+" is a dedicated zoom key (German, Spanish, Nordic); Czech types it on Digit1.
  const isZoomPlus = layoutKey === "+" && !event.shiftKey && !event.altKey;
  if (isZoomPlus && !event.code?.startsWith("Digit")) return layoutKey;
  const physicalKey = event.code ? EVENT_CODE_SHORTCUT_KEYS[event.code] : undefined;
  return physicalKey ?? layoutKey;
}

// Shift+"[" types "{" (US, JIS, ABNT2); AltGr and unshifted (Programmer Dvorak) braces stay braces.
function shiftedBracketKey(event: Pick<ShortcutEventLike, "key" | "shiftKey" | "altKey">) {
  if (!event.shiftKey || event.altKey) return undefined;
  return event.key === "{" ? "[" : event.key === "}" ? "]" : undefined;
}

export function resolveEventKeys(
  event: ShortcutEventLike,
  keyboardLayoutMap?: ShortcutKeyboardLayoutMap,
  allowDottedIFallback = false,
): Set<string> {
  const layoutKey = normalizeEventKey(event.key);
  const keys = new Set([layoutKey]);
  if (allowDottedIFallback && layoutKey === "i\u0307") keys.add("i");
  const bracketKey = shiftedBracketKey(event);
  if (bracketKey) keys.add(bracketKey);
  // Named keys (a Neo/Bone navigation layer's arrows on letter keys) keep their own name.
  const typesCharacter = event.key.length === 1 || event.key === "Dead";
  const letterCode = typesCharacter ? event.code?.match(/^Key([A-Z])$/)?.[1] : undefined;
  const shortcutKey = shortcutKeyFromEvent(event, keyboardLayoutMap);
  if (letterCode && !/^[a-z]$/.test(shortcutKey)) {
    keys.add(letterCode.toLowerCase());
  }
  keys.add(shortcutKey);
  // Layout letters supplement, rather than replace, physical punctuation shortcuts.
  keys.add(shortcutKeyFromEvent(event));
  return keys;
}

// ---- thread search (T3 Code packages/shared/src/threadSearch.ts) ----
// A typed straight apostrophe or double quote finds a curly one: iOS keyboards type "’" and "“”".
const foldCharacters = (text: string) =>
  text.replace(/ς/g, "σ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"');

function foldThreadSearchCase(text: string): string {
  const lowered = foldCharacters(text.toLowerCase());
  if (lowered.length === text.length) return lowered;

  let folded = "";
  for (const character of text) {
    // Lowercasing İ adds a combining dot. Drop that expansion to preserve source offsets.
    const loweredCharacter = foldCharacters(character.toLowerCase()).replace("i\u0307", "i");
    folded += loweredCharacter.length === character.length ? loweredCharacter : character;
  }
  return folded;
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Whitespace in the query matches any run of whitespace, as search snippets collapse it.
function scanThreadSearchOccurrences(
  text: string,
  query: string,
  offsets?: number[],
  lengths?: number[],
): number {
  if (text.length === 0 || query.length === 0) return 0;

  const foldedText = foldThreadSearchCase(text);
  const foldedQuery = foldThreadSearchCase(query);
  const words = foldedQuery.split(/\s+/);
  if (words.length > 1) {
    let count = 0;
    // A leading run starts only where whitespace starts, so a miss scans each run once, not from every offset in it.
    const anchor = words[0] === "" ? "(?<!\\s)" : "";
    const pattern = new RegExp(anchor + words.map(escapeRegExp).join("\\s+"), "g");
    for (const match of foldedText.matchAll(pattern)) {
      if (match[0].length === 0) continue;
      offsets?.push(match.index);
      lengths?.push(match[0].length);
      count += 1;
    }
    return count;
  }

  let count = 0;
  let cursor = 0;
  while (cursor <= foldedText.length - foldedQuery.length) {
    const offset = foldedText.indexOf(foldedQuery, cursor);
    if (offset === -1) break;
    offsets?.push(offset);
    lengths?.push(foldedQuery.length);
    count += 1;
    cursor = offset + foldedQuery.length;
  }
  return count;
}

export function countThreadSearchOccurrences(text: string, query: string): number {
  return scanThreadSearchOccurrences(text, query);
}

/** Each match's offset in `text`; `lengths` receives each match's length alongside. */
export function findThreadSearchOccurrences(
  text: string,
  query: string,
  lengths?: number[],
): number[] {
  const offsets: number[] = [];
  scanThreadSearchOccurrences(text, query, offsets, lengths);
  return offsets;
}

// ---- terminal links (T3 Code apps/web/src/terminal-links.ts): the wrapped-line collector only ----
export type TerminalLinkKind = "url" | "path";
export interface TerminalLinkMatch {
  kind: TerminalLinkKind;
  text: string;
  start: number;
  end: number;
  fallback?: { text: string; end: number };
  inner?: TerminalLinkMatch[];
}

export interface TerminalBufferLineLike {
  readonly isWrapped?: boolean;
  translateToString(trimRight?: boolean): string;
}

export interface WrappedTerminalLinkLineSegment {
  bufferLineNumber: number;
  text: string;
  startIndex: number;
  endIndex: number;
}

export interface WrappedTerminalLinkLine {
  text: string;
  segments: ReadonlyArray<WrappedTerminalLinkLineSegment>;
}
export function collectWrappedTerminalLinkLine(
  bufferLineNumber: number,
  getLine: (bufferLineIndex: number) => TerminalBufferLineLike | null | undefined,
): WrappedTerminalLinkLine | null {
  const anchorLine = getLine(bufferLineNumber - 1);
  if (!anchorLine) return null;

  let startBufferLineNumber = bufferLineNumber;
  let startLine = anchorLine;

  while (startBufferLineNumber > 1 && startLine.isWrapped) {
    const previousLine = getLine(startBufferLineNumber - 2);
    if (!previousLine) return null;
    startBufferLineNumber -= 1;
    startLine = previousLine;
  }

  const segments: WrappedTerminalLinkLineSegment[] = [];
  let nextStartIndex = 0;
  let currentBufferLineNumber = startBufferLineNumber;

  while (true) {
    const currentLine = getLine(currentBufferLineNumber - 1);
    if (!currentLine) break;

    const nextLine = getLine(currentBufferLineNumber);
    const hasWrappedContinuation = nextLine?.isWrapped === true;
    const text = currentLine.translateToString(!hasWrappedContinuation);

    segments.push({
      bufferLineNumber: currentBufferLineNumber,
      text,
      startIndex: nextStartIndex,
      endIndex: nextStartIndex + text.length,
    });
    nextStartIndex += text.length;

    if (!hasWrappedContinuation) break;
    currentBufferLineNumber += 1;
  }

  return {
    text: segments.map((segment) => segment.text).join(""),
    segments,
  };
}

export function extractTerminalLinks(_text: string, _folder?: string): TerminalLinkMatch[] {
  return [];
}

// T3 Code's desktop app puts a bridge on the window; Opaque has none, so the property is always absent.
declare global {
  interface Window {
    desktopBridge?: { getPrimaryPasteEnabled?(): boolean };
  }
}
