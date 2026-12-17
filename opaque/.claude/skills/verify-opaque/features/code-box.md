# Code box

The code box adds one line of code to the function from the graph: N opens a small code editor under the anchor box, and closing it writes the line into the file and draws a box.

## Sub-features

- `codebox-add` N opens `.new-box`; typing then Ctrl+Enter writes the line and shows a box labelled with it.
- `codebox-position` with nothing selected, the new line goes before the `return`.
- `codebox-cancel` Escape closes an empty or unwanted box and leaves the box count unchanged.
- `codebox-focus` after closing, focus returns to `.opaque-graph-editor`.
- `codebox-save` the line is in the file on disk after toggling back and saving.
- `codebox-languages` the same add/save flow works in Faust, Clarity, Agda and Roc.
- `codebox-binding` inside a binding group (where, with, let) the box opens on an empty binding `value1 = ` with the name selected; type the name, press Tab, type the value. An untouched binding is removed on close.

## How to get to it (user POV)

- Focus the graph and press N.
- Run "Add Code Box" (`opaqueGraph.addCodeBox`) from the Command Palette.

## Driving it with Playwright

Preconditions:

- A fresh instance from `start.ps1`; the graph of `mix` in `demo.ts` is open (see [open-graph](./open-graph.md)).

- **Add.** `addCodeBox(page, 'const q = sum * 3;')` focuses the graph, presses N, types one key at a time, presses Ctrl+Enter. A box labelled `const q = sum * 3;` appears.
- **Focus.** `document.activeElement.className` contains `opaque-graph-editor`.
- **Cancel.** Press N, wait for `.new-box`, press Escape. `readBoxes(page).length` is unchanged.
- **Save.** `toggleGraph(page, 'text')`, `saveFile(page)`, then `readWorkspaceFile('demo.ts')` equals the expected text, with `\tconst q = sum * 3;` between `a * 0.5;` and `return sum;`.
- **Proof.** Run `node opaque/.claude/skills/verify-opaque/journeys/code-box.ts`. Screenshots `code-box-1-graph.png`, `code-box-2-added.png`, `code-box-3-text.png` plus `code-box.result.json`.
- **Proof (languages).** Run `node opaque/.claude/skills/verify-opaque/journeys/code-box-languages.ts`. One screenshot per language plus `code-box-languages.result.json`.

## Gotchas

- `fill` and `type` do not reach Monaco's code box: use `keyboard.press` per character, and `Space` for a space.
- N only works with focus on the graph root: `locator('.opaque-graph-editor').focus()` first.
- An empty code box leaves no blank line: closing it with nothing typed is a no-op.
- Ctrl+S needs the text editor: save after toggling back. Wait for the tab to lose its `dirty` class, then read the disk.
- The expected text uses one tab per indent level and ends with a newline. If the fixture changes, change the journey's expected text.
