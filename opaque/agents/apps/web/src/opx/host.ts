/**
 * The OPX window around this page. OPX names the view when it opens the page; the width never decides it.
 * - `window`: everything.
 * - `pane`: beside the code in the IDE, only the conversation.
 * - `chat`: one pane of the Multiplexer, only one conversation.
 * - `tools`: the side bar of the Multiplexer, only the right panel (files, diff, pull request).
 */
export interface OpxView {
  readonly view: "pane" | "window" | "chat" | "tools";
  /** The folder the IDE or the terminal has open. New chats work there. */
  readonly folder: string | null;
  /** The Claude Code session that a `chat` takes over from its terminal. */
  readonly session: string | null;
}

const views: ReadonlySet<unknown> = new Set<OpxView["view"]>(["pane", "window", "chat", "tools"]);
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu;

/** Reads what OPX wrote in the frame's name. The name stays the same on every page the frame opens. */
export function readOpxView(name: string): OpxView | null {
  try {
    const value = JSON.parse(name) as { opx?: unknown; folder?: unknown; session?: unknown } | null;
    if (!views.has(value?.opx)) return null;
    return {
      view: value?.opx as OpxView["view"],
      folder: typeof value?.folder === "string" ? value.folder : null,
      session: typeof value?.session === "string" && uuid.test(value.session) ? value.session : null,
    };
  } catch {
    return null;
  }
}

/** Null in a normal browser, such as the one of a phone. */
export const opxView = typeof window === "undefined" ? null : readOpxView(window.name);
export const isIdePane = opxView?.view === "pane";
export const isChatPane = opxView?.view === "chat";
export const isToolsPane = opxView?.view === "tools";
/** The page is one part of an OPX window: no lists, no headers, no mode line of its own. */
export const isPartOfWindow = opxView !== null && opxView.view !== "window";

/** Tools that make no sense beside terminals: linked items, a phone, a side chat. They are known by their key. */
const toolsNotOffered: ReadonlySet<string> = new Set(["L", "M", "S"]);

/** Whether the right panel offers a tool here. */
export function isToolOffered(shortcut: string, tools = isToolsPane): boolean {
  return !tools || !toolsNotOffered.has(shortcut);
}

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
export function tellOpx(message: {
  readonly type: string;
  readonly command?: string;
  readonly ready?: boolean;
  readonly working?: boolean;
}): void {
  window.parent.postMessage(message, "*");
}
