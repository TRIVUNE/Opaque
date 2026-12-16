import { useEffect, useState, type ReactNode } from "react";

import { cn } from "../lib/utils";
import { commandShortcuts, editorModeOf, normalKeys, pressShortcut, type EditorMode } from "./editorMode";
import { ideCommandOf, isIdePane, isPartOfWindow, opxView, tellOpx, tileCommandOf } from "./host";

const modeColors: Readonly<Record<EditorMode, string>> = {
	NORMAL: "bg-[#e0201b] text-white",
	INSERT: "bg-[#b3f6c0]",
	TERMINAL: "bg-[#fce094]",
	COMMAND: "bg-[#ffcaff]",
};

function focusComposer() {
	const fields = document.querySelectorAll<HTMLElement>(
		"main [contenteditable='true'], [contenteditable='true']",
	);
	fields[fields.length - 1]?.focus();
}

/**
 * Neovim's keys while nothing to type in has the keyboard, and Escape to get there. They start with the page, before
 * any part of the app listens: the chat box takes every letter typed anywhere, and the first listener wins.
 */
function listenForNeovimKeys() {
	let isWindowKeyNext = false;
	const onKeyDown = (event: KeyboardEvent) => {
		if (!event.isTrusted || event.isComposing) return;
		if (opxView?.view === "window") {
			const isWindowKey = isWindowKeyNext && !["Control", "Shift", "Alt", "Meta"].includes(event.key);
			const startsWindowKey = !isWindowKey && event.ctrlKey && !event.shiftKey && !event.altKey && event.code === "KeyW";
			if (isWindowKey || startsWindowKey) {
				isWindowKeyNext = startsWindowKey;
				event.preventDefault();
				event.stopImmediatePropagation();
				const command = isWindowKey ? tileCommandOf(event.key) : undefined;
				if (command !== undefined) tellOpx({ type: "opx:command", command });
				return;
			}
		}
		const ideCommand = opxView === null ? undefined : ideCommandOf(event, isIdePane);
		if (ideCommand !== undefined) {
			event.preventDefault();
			event.stopImmediatePropagation();
			tellOpx({ type: "opx:command", command: ideCommand });
			return;
		}
		// In the Multiplexer its prefix works in every pane: it takes the keyboard back and reads the next key.
		if (isPartOfWindow && !isIdePane && event.altKey && !event.ctrlKey && !event.metaKey && event.code === "KeyW") {
			event.preventDefault();
			event.stopImmediatePropagation();
			tellOpx({ type: "opx:prefix" });
			return;
		}
		// A part of a window has no modes: what you type goes to the chat box.
		if (isPartOfWindow || event.ctrlKey || event.metaKey || event.altKey) return;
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
		if (mode !== "NORMAL" || !isFree || document.querySelector("[role='dialog'], [role='menu']"))
			return;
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
			pressShortcut(action.shortcut);
		}
	};
	window.addEventListener("keydown", onKeyDown, true);
}

listenForNeovimKeys();

/** The buttons in the title of the IDE's pane. */
function listenToOpx() {
	window.addEventListener("message", (event: MessageEvent<{ type?: unknown; shortcut?: unknown }>) => {
		if (opxView === null || event.source !== window.parent || event.data?.type !== "opx:press") return;
		const { shortcut } = event.data;
		if (shortcut === "new" || shortcut === "resume") pressShortcut(commandShortcuts[shortcut]);
	});
}

listenToOpx();

function Segment({ className, children }: { className?: string; children: ReactNode }) {
	return (
		<span className={cn("flex h-full items-center px-3 whitespace-nowrap", className)}>
			{children}
		</span>
	);
}

/** The line at the bottom of the page. A part of an OPX window has the window's own line. */
export function NeovimLine() {
	return isPartOfWindow ? null : <ModeLine />;
}

/** The mode, where you are, and the keys that work now. */
function ModeLine() {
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
			? "i write  j/k chats  o new  ctrl+w v terminal  ctrl+w n agent  space menu"
			: mode === "INSERT"
				? "esc normal  enter send  ctrl+w v terminal"
				: mode === "TERMINAL"
					? "ctrl+d split  ctrl+shift+d split down"
					: "esc close";
	return (
		<footer
			data-slot="neovim-line"
			className="fixed inset-x-0 bottom-0 z-40 flex h-[28px] items-center overflow-hidden border-t border-[#2a2a2a] bg-[#1c1c1c] text-[12px] text-[#e4e4e4]"
		>
			<Segment className={cn("font-medium text-[#141414]", modeColors[mode])}>{mode}</Segment>
			<Segment className="min-w-0 bg-[#262626]">
				<span className="truncate">{place}</span>
			</Segment>
			<span className="flex-1" />
			<Segment className="text-[#9a9a9a] max-sm:hidden">
				<span className="whitespace-pre">{hints}</span>
			</Segment>
			<Segment className="bg-[#262626]">{clock}</Segment>
		</footer>
	);
}
