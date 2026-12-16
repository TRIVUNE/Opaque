import { describe, expect, it } from "vite-plus/test";
import { normalKeys } from "./editorMode";

describe("normalKeys", () => {
  it("never takes Escape, Enter, Tab or i, which the app and the mode switch need", () => {
    expect(["Escape", "Enter", "Tab", "i"].filter((key) => key in normalKeys)).toEqual([]);
  });
});
