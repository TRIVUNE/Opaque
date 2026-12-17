# Open the graph

The graph view shows the function at the cursor as boxes joined by cords, in place of the text editor, and a second press brings the text back. The code is the only truth: the graph is drawn from it.

## Sub-features

- `graph-open` swaps the text editor for the graph of the function at the cursor.
- `graph-boxes` draws one `g.box` per statement, labelled with its code, number and port names.
- `graph-close` swaps back to the text editor with the text unchanged.

## How to get to it (user POV)

- Press Ctrl+Alt+G while a text editor has focus and the cursor is inside a function.
- Run the command "Toggle Graph View" (`opaqueGraph.toggle`) from the Command Palette.
- Press Ctrl+Alt+G inside the graph to go back.

## Driving it with Playwright

Preconditions:

- A fresh instance from `start.ps1`, `demo.ts` in the scratch workspace.

- **Open the file.** `openFile(page, 'demo.ts')`. The tab `.tab[data-resource-name="demo.ts"]` appears.
- **Place the cursor.** `page.locator('.monaco-editor .view-line').nth(1).click()`. The cursor is inside `mix`.
- **Toggle.** `toggleGraph(page, 'graph')`. `.opaque-graph-editor` becomes visible.
- **Read.** `readBoxes(page)` returns one text per `g.box`. One contains `const sum = a + b;`.
- **Back.** `toggleGraph(page, 'text')`. `.opaque-graph-editor` is gone and the text editor shows the original lines.
- **Proof.** Run `node opaque/.claude/skills/verify-opaque/journeys/open-graph.ts`. Screenshots `open-graph-1-graph.png` and `open-graph-2-text.png` plus `open-graph.result.json`.

## Gotchas

- The cursor must be inside a function. Ctrl+Alt+G with the cursor outside one has nothing to draw.
- Ctrl+Alt+G is a text-editor shortcut: focus the editor first (a click does it), and focus the graph root before pressing it in the graph.
- A box's text is label, number and port names joined: compare with `includes`, not equality.
