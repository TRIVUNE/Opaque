import type { ScopedThreadRef } from "@t3tools/contracts";
import { useEffect, useEffectEvent } from "react";

import { useRightPanelStore } from "../rightPanelStore";
import { isToolsPane, tellOpx } from "./host";

/** A message from the OPX window, never from another frame. */
function fromOpx(event: MessageEvent<unknown>): Readonly<Record<string, unknown>> | null {
  return event.source === window.parent && typeof event.data === "object" && event.data !== null
    ? (event.data as Readonly<Record<string, unknown>>)
    : null;
}

/** The tools pane: the right panel is the whole page, and OPX can open one of its tools. */
export function useOpxTools(input: {
  readonly threadRef: ScopedThreadRef | null;
  readonly isOpen: boolean;
  readonly isMaximized: boolean;
  readonly open: Readonly<Record<"files" | "diff" | "pull-request" | "terminal", () => void>>;
}) {
  const { threadRef, isOpen, isMaximized } = input;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- nothing else shows in this pane, so a closed panel opens again
  useEffect(() => {
    if (!isToolsPane || threadRef === null || (isOpen && isMaximized)) return;
    useRightPanelStore.getState().show(threadRef);
    useRightPanelStore.getState().setMaximized(threadRef, true);
  }, [isMaximized, isOpen, threadRef]);
  const onMessage = useEffectEvent((event: MessageEvent<unknown>) => {
    const message = fromOpx(event);
    const tool = message?.type === "opx:tools" ? message.open : undefined;
    if (tool === "files" || tool === "diff" || tool === "pull-request" || tool === "terminal") {
      input.open[tool]();
    }
  });
  const isReady = threadRef !== null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens to the OPX window
  useEffect(() => {
    if (!isToolsPane || !isReady) return;
    const listener = (event: MessageEvent<unknown>) => onMessage(event);
    window.addEventListener("message", listener);
    tellOpx({ type: "opx:tools", ready: true });
    return () => window.removeEventListener("message", listener);
  }, [isReady]);
}
