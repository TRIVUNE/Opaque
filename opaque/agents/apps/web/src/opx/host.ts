/**
 * The OPX window around this page. The page shows in two places: the Agents window, with everything, and a pane of
 * the IDE, with only the conversation. The width never decides which: OPX names the view when it opens the page.
 */
export interface OpxView {
  readonly view: "pane" | "window";
  /** The folder the IDE has open. New chats of the pane work there. */
  readonly folder: string | null;
}

/** Reads what OPX wrote in the frame's name. The name stays the same on every page the frame opens. */
export function readOpxView(name: string): OpxView | null {
  try {
    const value = JSON.parse(name) as { opx?: unknown; folder?: unknown } | null;
    if (value?.opx !== "pane" && value?.opx !== "window") return null;
    return { view: value.opx, folder: typeof value.folder === "string" ? value.folder : null };
  } catch {
    return null;
  }
}

/** Null in a normal browser, such as the one of a phone. */
export const opxView = typeof window === "undefined" ? null : readOpxView(window.name);
export const isIdePane = opxView?.view === "pane";

/** Whether two spellings name the same folder: Windows ignores case and takes both slashes. */
export function isSameFolder(left: string, right: string): boolean {
  const clean = (path: string) => path.replace(/\\/gu, "/").replace(/\/+$/u, "");
  const isWindows = /^[a-z]:/iu.test(left);
  const [a, b] = [clean(left), clean(right)];
  return isWindows ? a.toLowerCase() === b.toLowerCase() : a === b;
}

/** The IDE's shortcuts that must work while the pane has the keyboard. OPX runs only commands it has on its own list. */
const ideKeys: Readonly<Record<string, string>> = {
  "ctrl+KeyP": "quickOpen",
  "ctrl+shift+KeyP": "showCommands",
  "ctrl+KeyB": "toggleSidebar",
  "ctrl+KeyJ": "togglePanel",
  "ctrl+Backquote": "toggleTerminal",
  "ctrl+Digit1": "focusEditor",
  "ctrl+shift+KeyE": "showExplorer",
  "ctrl+shift+KeyF": "showSearch",
  "ctrl+shift+KeyG": "showSourceControl",
};

/** Neovim's window keys, pressed after Ctrl+W. They are the same in the terminals beside the page. */
const tileKeys: Readonly<Record<string, string>> = {
  h: "focusLeft",
  ArrowLeft: "focusLeft",
  j: "focusDown",
  ArrowDown: "focusDown",
  k: "focusUp",
  ArrowUp: "focusUp",
  l: "focusRight",
  ArrowRight: "focusRight",
  v: "terminalRight",
  s: "terminalBelow",
  n: "newAgent",
  z: "zoom",
};

/** The command of the key pressed after Ctrl+W, or undefined when it has none. */
export function tileCommandOf(key: string): string | undefined {
  return Object.hasOwn(tileKeys, key) ? tileKeys[key] : undefined;
}

/** The IDE command a key stands for in this view, or undefined when the page keeps the key. */
export function ideCommandOf(
  event: Pick<KeyboardEvent, "code" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">,
  pane: boolean,
): string | undefined {
  const isMain = event.ctrlKey || event.metaKey;
  if (isMain && event.altKey && event.code === "KeyA") return "openAgents";
  if (event.code === "F1") return "showCommands";
  if (!pane || !isMain || event.altKey) return undefined;
  return ideKeys[`ctrl+${event.shiftKey ? "shift+" : ""}${event.code}`];
}

/** Tells the OPX window something. */
export function tellOpx(message: { readonly type: string; readonly command?: string }): void {
  window.parent.postMessage(message, "*");
}
