import { describe, expect, it } from "vite-plus/test";

import { ideCommandOf, isSameFolder, isToolOffered, readOpxView, tileCommandOf } from "./host";

const key = (code: string, modifiers: Partial<KeyboardEvent> = {}) => ({
  code,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...modifiers,
});

describe("the OPX window around the page", () => {
  it("names the view, and any other name is a normal browser", () => {
    expect([
      readOpxView('{"opx":"pane","folder":"C:\\\\code"}'),
      readOpxView('{"opx":"window"}'),
      readOpxView(""),
      readOpxView('{"opx":"other"}'),
    ]).toEqual([
      { view: "pane", folder: "C:\\code", session: null },
      { view: "window", folder: null, session: null },
      null,
      null,
    ]);
  });

  it("takes over only a session that is a real id", () => {
    const id = "7a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
    const session = (value: string) => readOpxView(`{"opx":"chat","session":"${value}"}`)?.session;
    expect([session(id), session("--help"), session(`${id} x`)]).toEqual([id, null, null]);
  });

  it("offers beside terminals only the tools that work there", () => {
    expect(["B", "T", "F", "D", "P", "L", "M", "S"].filter((key) => isToolOffered(key, true))).toEqual([
      "B",
      "T",
      "F",
      "D",
      "P",
    ]);
    expect(isToolOffered("M", false)).toBe(true);
  });

  it("knows the same folder in two spellings", () => {
    expect([
      isSameFolder("C:\\Code\\App", "c:/code/app/"),
      isSameFolder("/home/a", "/home/A"),
      isSameFolder("/home/a/", "/home/a"),
    ]).toEqual([true, false, true]);
  });

  it("passes the IDE's own shortcuts on only from the pane", () => {
    expect([
      ideCommandOf(key("KeyP", { ctrlKey: true }), true),
      ideCommandOf(key("KeyP", { ctrlKey: true }), false),
      ideCommandOf(key("KeyC", { ctrlKey: true }), true),
      ideCommandOf(key("KeyA", { ctrlKey: true, altKey: true }), false),
    ]).toEqual(["quickOpen", undefined, undefined, "openAgents"]);
  });

  it("knows Neovim's window keys", () => {
    expect(["l", "v", "x", "toString"].map(tileCommandOf)).toEqual([
      "focusRight",
      "terminalRight",
      undefined,
      undefined,
    ]);
  });
});
