/** Neovim's modes, read from where the keyboard is. */
export type EditorMode = "NORMAL" | "INSERT" | "TERMINAL" | "COMMAND";

/** What has the keyboard: a terminal, the command palette, a text field, or nothing to type in. */
export function editorModeOf(element: Element | null): EditorMode {
  if (element === null) return "NORMAL";
  if (element.closest("[data-terminal-owner]") !== null) return "TERMINAL";
  if (element.closest("[data-slot^='command'], [role='dialog'] [role='combobox']") !== null) return "COMMAND";
  return element.closest("input, textarea, [contenteditable='true']") !== null ? "INSERT" : "NORMAL";
}

/** A shortcut the app already has, as `KeyboardEvent` fields. */
export interface Shortcut {
  readonly key: string;
  readonly code: string;
  readonly shift?: boolean;
  readonly alt?: boolean;
}

/** Neovim's keys in NORMAL mode, each one standing for a shortcut the app already has. */
export const normalKeys: Readonly<Record<string, { readonly shortcut: Shortcut; readonly does: string }>> = {
  " ": { shortcut: { key: "k", code: "KeyK" }, does: "menu" },
  ":": { shortcut: { key: "k", code: "KeyK" }, does: "menu" },
  "/": { shortcut: { key: "f", code: "KeyF" }, does: "find" },
  j: { shortcut: { key: "]", code: "BracketRight", shift: true }, does: "next chat" },
  k: { shortcut: { key: "[", code: "BracketLeft", shift: true }, does: "previous chat" },
  o: { shortcut: { key: "n", code: "KeyN" }, does: "new chat" },
  t: { shortcut: { key: "j", code: "KeyJ" }, does: "terminal" },
  s: { shortcut: { key: "b", code: "KeyB", alt: true }, does: "side panel" },
  e: { shortcut: { key: "b", code: "KeyB" }, does: "chat list" },
  m: { shortcut: { key: "m", code: "KeyM", shift: true }, does: "model" },
};
