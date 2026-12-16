import { useEffect, useState, type ReactNode } from "react";

import { cn } from "../lib/utils";
import { editorModeOf, normalKeys, type EditorMode, type Shortcut } from "./editorMode";

const modeColors: Readonly<Record<EditorMode, string>> = {
  NORMAL: "bg-[#a6dbff]",
  INSERT: "bg-[#b3f6c0]",
  TERMINAL: "bg-[#fce094]",
  COMMAND: "bg-[#ffcaff]",
};

function press({ key, code, shift = false, alt = false }: Shortcut) {
  const isMac = navigator.platform.startsWith("Mac");
  const modifiers = { shiftKey: shift, altKey: alt, ctrlKey: !isMac, metaKey: isMac };
  const target = document.activeElement ?? document.body;
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key, code, ...modifiers, bubbles: true, cancelable: true }),
  );
}

function focusComposer() {
  const fields = document.querySelectorAll<HTMLElement>("main [contenteditable='true'], [contenteditable='true']");
  fields[fields.length - 1]?.focus();
}

/** Neovim's keys while nothing to type in has the keyboard, and Escape to get there. */
function useNeovimKeys() {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens to the window's keys
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.isTrusted || event.isComposing) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const active = document.activeElement;
      const mode = editorModeOf(active);
      if (mode === "INSERT" && event.key === "Escape" && active instanceof HTMLElement) {
        // An open list of files, skills or commands closes first, with its own Escape.
        const isListOpen = document.querySelector("[role='listbox'], [role='menu']") !== null;
        if (!isListOpen && active.closest("[role='dialog']") === null) {
          event.preventDefault();
          event.stopImmediatePropagation();
          active.blur();
        }
        return;
      }
      // A focused button or an open menu keeps its own keys.
      const isFree = active === null || active === document.body;
      if (mode !== "NORMAL" || !isFree || document.querySelector("[role='dialog'], [role='menu']")) return;
      // Before the app's own handlers: the chat box would take every letter typed anywhere.
      if (event.key.length === 1) event.stopImmediatePropagation();
      if (event.key === "i" || event.key === "a") {
        event.preventDefault();
        focusComposer();
        return;
      }
      const action = normalKeys[event.key];
      if (action !== undefined) {
        event.preventDefault();
        press(action.shortcut);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);
}

function Segment({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn("flex h-full items-center px-3 whitespace-nowrap", className)}>{children}</span>;
}

/** The line at the bottom: the mode, where you are, and the keys that work now. */
export function NeovimLine() {
  useNeovimKeys();
  const [mode, setMode] = useState<EditorMode>("NORMAL");
  const [place, setPlace] = useState("");
  const [clock, setClock] = useState("");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads the focus, the title and the time
  useEffect(() => {
    const update = () => {
      setMode(editorModeOf(document.activeElement));
      setPlace(document.title.replace(/\s*[-–—|]\s*OPX.*$/u, "").replace(/^OPX.*$/u, "[No Name]"));
      setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    };
    const later = () => setTimeout(update, 0);
    update();
    const timer = setInterval(update, 1000);
    window.addEventListener("focusin", later);
    window.addEventListener("focusout", later);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focusin", later);
      window.removeEventListener("focusout", later);
    };
  }, []);
  const hints =
    mode === "NORMAL"
      ? "i write  j/k chats  o new  t terminal  s side  space menu"
      : mode === "INSERT"
        ? "esc normal  enter send"
        : mode === "TERMINAL"
          ? "ctrl+d split  ctrl+shift+d split down"
          : "esc close";
  return (
    <footer
      data-slot="neovim-line"
      className="fixed inset-x-0 bottom-0 z-40 flex h-[28px] items-center overflow-hidden bg-[#2c2e33] text-[12px] text-[#e0e2ea]"
    >
      <Segment className={cn("font-bold text-[#07080d]", modeColors[mode])}>{mode}</Segment>
      <Segment className="min-w-0 bg-[#4f5258]"><span className="truncate">{place}</span></Segment>
      <span className="flex-1" />
      <Segment className="text-[#9b9ea4] max-sm:hidden"><span className="whitespace-pre">{hints}</span></Segment>
      <Segment className="bg-[#4f5258]">{clock}</Segment>
    </footer>
  );
}
