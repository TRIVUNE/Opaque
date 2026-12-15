# Handoff: where OPX stands and what comes next

Written 2026-12-09, updated 2026-12-10. Read this first when you resume on any machine, then `CLAUDE.md` and `opaque/docs/PLAN.md` (the only plan).

## Done (all committed)
- Graph view built into the workbench (D22): `src/vs/workbench/contrib/opaque/`. Draws boxes and cords; delete and drag cords; Ctrl+Z / Ctrl+Y one step per edit; Ctrl+Alt+G toggles code and graph; double-click opens a box or the called function.
- OPX start page (logo, Open Folder, Clone Repository, New File, recent projects); first-launch screen says "Opaque" with the big X logo; VS Code's Copilot kept; no "Dev" in the name.
- Update command `opaque/scripts/update-vscode.ts` (see `opaque/docs/UPDATING.md`) also type-checks OPX's own code.
- Code box step 1: `insertLine` in `edit.ts`; Add Function and `insertCall` removed; adding a code box works in 90 of 138 languages (`research/EDIT_COVERAGE.md`).

## Done 2026-12-09 (second session, machine "Rog")
- Code box pane: `N` or double-click on empty canvas adds a line and opens a real code editor inside the graph (72ba5d2f46a, 09ac9da8da2).
- Ports set by hand: a statement under `opx in(a: number, b) out(c)` is one box with those ports (c9e24bdf89b); `P` on a box edits them, the line is written only when it differs from the reading, clearing removes it (1a375ec7103).
- Naming a value: a box with no outlet gets an empty outlet; dragging from it asks for a name (`value1`) and writes the assignment (table in `assignments.ts`, else copied from the function) and the connection in one edit (3241b3cf716).
- This machine: Node 24.22.3 (winget), VS 2026 Spectre libraries, `pnpm` shim in `~/bin`, grammars fetched (`fetch-grammars.mts` now sends a User-Agent).

## Done later on 2026-12-09
- Warp (2026.12.02) and Cursor (3.33.38) studied again with REA on this machine: `research/apps/WARP.md`, `CURSOR.md`, and Cursor's UI measured part by part in `CURSOR_UI.md`. Cursor's release build refuses remote debugging, so OPX's look is checked by sampling OPX's pixels against those values.
- Plan Step 5.c with decisions D26 to D29 (grilled with the user): tracks L (every language), UI (full VS Code drawn with Cursor's UI) and SY (systems graph).
- L1 and L2 part 1: the code box works in 114 of 138 languages (was 90). UI1: Cursor's colours and syntax colours in Opaque Classic; VS Code's experimental modern UI off by default.
- All 15 findings of the ponytail review of the code box fixed (91 tests).

## Done 2026-12-10 (committed)
- Plan: fixes for the risks of the verification skill and of import cords (V1, SY1; be62c10ba25).
- V1, the verification skill `verify-opx` (82fce0593c7, 63f664cc4e5): starts OPX from its own clean profile, drives it as a user does, proves it with screenshots and the saved file, stops only its own processes. End every unit with one of its journeys: `opaque/.claude/skills/verify-opx/SKILL.md`.
- Your user PATH now holds `C:\Users\Rog\bin` (the `pnpm` shim), so `pnpm` works in a new PowerShell. The old PATH is in `.workers/resume/user-path-backup.txt`. To try OPX yourself: `pnpm run build-fast`, then `.\scripts\code.bat`.

## Done 2026-12-10, morning (committed)
- L2 part 2 (440166d0093): the code box adds a link before the body of `let ... in` chains (OCaml, Nickel, Jsonnet, Pkl) and the missing comma in OpenSCAD's `let`; `add` 119 of 138. Journey `code-box` passes.
- Brand (6b91487c0f8) from `opaque/brand/`: app icons, installer images, the mono mark in the title bar and as the faint mark of an empty editor. An empty window shows VS Code's view; the start page opens from "Show Start Page". New journey `brand`.
- verify-opx: start OPX with `Start-Process` in its own window (see SKILL.md); its profile turns off `workbench.tips.enabled`, so the empty window there shows no shortcut list.
- Anysphere's extensions: only `pyright` and `cursor-pyright` are on Open VSX. Remote-SSH, WSL, Dev Containers, C/C++ and C# come from Cursor's own gallery and do not appear in OPX.

## Done 2026-12-10, afternoon
- L2 part 3: the code box works in Faust, Clarity, Agda and Roc (`add` 123 of 138). Agda's grammar now builds from source at the upstream head. Journey `code-box` passes.

## Done 2026-12-10, evening
- L0, L2 part 4 (`value1 = ` with the name selected, Tab to the value), G1 (graph top to bottom), G2 (drag boxes, places kept in workspace storage). Journey `drag-box` added.
- G3: crossing reduction, Tidy button and command "Tidy Graph". OPX keeps VS Code's rounded Modern UI.
- G4a: right-click menus and Add Code Box Here at the click point; journey `context-menu`.
- G4b: double-click edits a box's code in the box; Enter opens a box; Ctrl+S saves from the graph tab; Backspace in a code box no longer deletes the selected box.
- Resume with G5 (journey `cords`, PLAN track G), UI3a `.workers/t10-ui3a-layout-chrome.md`, AU1 `.workers/t9-au1-auto-update.md`, then L2b (create a binding group when there is none; task not written yet).
- After each graph change: rerun journeys `drag-box`, `open-graph`, `code-box`, `code-box-languages`, `context-menu` (run `drag-box` first; it ends in the text editor). `context-menu` reads demo.ts from disk: run it on a clean instance or after a journey that saved.

## Next, in order
Follow `PLAN.md` Step 5.c, section "Order" (user, 2026-12-10: keep the plan's order):
1. L0 (the `name` column), then the rest of L2 (create a group when there is none; open on `value1 = `), then L3 to L7.
2. UI3 to UI6 alongside; SY1 to SY4 after track L.
Work through the t_stack workflows with Sonnet subagents (user, 2026-12-09); one unit per commit; Claude reviews, tests and commits.

Found, not acted on:
- `src/vs/sessions/contrib/aquarium/browser/vscodeLogoPath.ts` draws the VS Code logo in the Agents window's aquarium.
- `resources/win32/VisualElementsManifest.xml` names the Start tile "Code - OSS"; check whether the build replaces it.
- The upstream launcher's `cleanup.ps1` does not stop `OPX.exe`; verify-opx's `stop.ps1` does it itself.

Known: the open code box keeps its first position while the graph redraws around it; undo after closing an empty box first restores the blank line.

## How to work (user rules)
- Workers are Claude Haiku subagents (user, 2026-12-10; Sonnet only when Haiku cannot), given a task file in `.workers/` (gitignored).
- OPX keeps the newest VS Code's rounded look (Modern UI cards with rounded corners and gaps; user, 2026-12-10). Never set `workbench.experimental.modernUI` or `window.density.layout`, and no OPX stylesheet squares corners or removes the gaps.
- While workers run, commit by naming paths: `git commit -- <paths>`.
- Commits are the user's alone: no Co-Authored-By, no mention of Claude or Anthropic anywhere in the repo.
- Never push.

## Task for step 1 (copy into `.workers/c1b-code-box-pane.md` and give it to a worker)

    > **Status 2026-12-09:** parts 1 (`insertLine` in `edit.ts`, `insertCall` deleted, tests) and 3 (edit coverage lever, `EDIT_COVERAGE.md`: add 90/138) are done and committed (89e0241e785). Do only parts 2 (the pane: `N` / double-click on empty canvas, embedded `CodeEditorWidget`) and 4 (the "Add Code Box" command). Test count now: 57.

    # Task C1: the code box (add a box, type code in it)

    ## Goal
    OPX (`C:\Users\Theodor\Programming\Opaque`) is a VS Code fork. It shows any function as boxes (one per statement) joined by cords (variables). The code is the only truth: the graph is read from the text, and graph edits are text edits.

    Read decision D24 and step C in `opaque/docs/PLAN.md`. This task is the first part of C:
    - Adding a box inserts an empty line in the function's code.
    - A real code editor then opens inside a new box on the graph, showing only that line.
    - The user types any code in the file's language, with completion and all language features.
    - When they finish, the graph reads the new statement like every other box.
    - "Add Function" is gone for good: delete `insertCall`.

    Not in this task (later parts of C): port overrides kept as a comment, and naming a bare expression.

    ## Read first (only these, plus the declaring file of each VS Code API you use)
    - `src/vs/workbench/contrib/opaque/browser/graph/graphEditor.ts`
    - `graph.contribution.ts`
    - `graphLanguageService.ts`
    - `media/graphEditor.css`
    - `src/vs/workbench/contrib/opaque/common/graph/edit.ts`
    - `graph.ts`
    - `layout.ts`
    - `render.ts`
    - `src/vs/workbench/contrib/opaque/test/node/graph/edit.test.ts`
    - `editCoverage.ts`
    - `editCoverage.test.ts`
    - `samples.ts`
    - `opaque/docs/research/EDIT_COVERAGE.md`
    - `.github/copilot-instructions.md` (the Coding Guidelines and Code Quality sections)

    ## What to build
    1. **`edit.ts`: `insertLine(source, root, table, after: Box, firstStatement: Box | undefined): TextEdit`.** It returns the edit that inserts one empty line for a new statement:
       - Put the line after `after`'s statement. If `after` is box 0 (the parameters), put it before `firstStatement`.
       - Indent the line like that neighbour statement. Reuse the private helpers `indentation` and `startOfLine` that `insertCall` uses.
       - Use no per-language text: only the source's own line breaks and indentation. Detect CRLF from the source.
       - Return the edit plus the offset where the cursor goes, which is at the end of the new line's indentation.
       - If there is no statement to anchor to (an empty body), return `undefined`. The caller then shows a localized notice.
       - Delete `insertCall` and every helper only it used (check with grep), along with its 4 tests in `edit.test.ts`.
       - Add tests for `insertLine` in TypeScript, Python (indentation matters) and one brace language with CRLF. Each test is a snapshot `assert.deepStrictEqual` of the resulting source.
    2. **The pane (`graphEditor.ts`): adding a box.** There are two ways to add one:
       - press `N` while the graph has focus;
       - double-click on empty canvas.

       Either way, insert after the selected box, or after the last statement box when nothing is selected. Then:
       - Apply the `insertLine` edit as one undo stop, the way the existing `_edit` does.
       - Show a box drawn by the pane, not read from the code, at the place `layout` would give the next box. Put a `CodeEditorWidget` inside it, on the SAME `ITextModel` (`this._textModel.textEditorModel`). Use `setHiddenAreas` so the widget shows only that line. Look up how other workbench code embeds a `CodeEditorWidget`; reuse `getSimpleEditorOptions` or a similar helper if one exists, and keep language features on (`isSimpleWidget: false`) so completion works. Size it to about 320px by one line, growing with the text up to 5 lines (the hidden areas follow the edit as the user types more lines).
       - Focus the widget, with the cursor at the returned offset.
       - Finish when the widget loses focus, or on Escape or Ctrl+Enter. Dispose the widget, then read the graph again.
       - If the line is still empty (only whitespace) when the user finishes, remove it so the code is unchanged. Do this as part of the same undo stop if you can, otherwise as one more edit.
       - Enter inside the widget makes a new line, which is normal editor behaviour.
       - Double-clicking an existing box keeps its current behaviour (open the box, or open the called function's graph).
    3. **The edit coverage lever (`editCoverage.ts`).** Replace the `insertCall` lever with an "add code box" lever:
       - Insert the line after the first statement box.
       - Type a copy of that box's own statement text into it, since a repeated statement is valid code in most languages.
       - It passes when the graph read from the result has exactly one more box and the new box has the same label as the copied one.
       - Regenerate `opaque/docs/research/EDIT_COVERAGE.md` with the script, as its header says. The add column changes; connect and delete must stay exactly the same. Paste the old and new totals line.
    4. **Commands.** Add an "Add Code Box" action, category "OPX", in `graph.contribution.ts`. It runs the same path as `N` when the Graph pane is active. Do not add a keybinding beyond the pane's own `N`.

    ## Constraints
    - Change only files in `src/vs/workbench/contrib/opaque/` and `opaque/docs/research/EDIT_COVERAGE.md`. If another VS Code file seems needed, stop and say why.
    - Follow VS Code style:
      - tabs and `.js` import specifiers;
      - user-facing strings through `localize`;
      - no `any`;
      - every disposable registered (the widget and its listeners go in a store that is cleared when the box closes or the input changes);
      - keep the layering (`common` imports no `browser`).
    - Use only APIs that exist: open the declaring file before you use one. Before writing a helper, search for one to reuse.
    - Change nothing that this task does not need.
    - Create no helper files (.bat, .ps1, .js, notes) in the repo.
    - Do not stage (no `git add`, no `git mv`) and do not commit.

    ## Done when (from the repo root; paste the last lines of each)
    1. `pnpm run typecheck-client` and `pnpm run valid-layers-check` pass.
    2. `pnpm run build-fast --client-only` passes.
    3. `cmd //c "scripts\\test.bat --grep Opaque"` passes. The count is 57, minus the 4 removed `insertCall` tests, plus your new tests.
    4. The new `EDIT_COVERAGE.md` totals line is pasted, and the connect and delete columns are unchanged (`git diff` shows changes only in the add column, its header and the totals).
    5. `git status` shows only files this task names.
    6. Do not open the app; the manager checks it by hand.

    List every file you changed, what you did, what you reused, what you added new, and your assumptions. Say exactly how to add a box by hand and what should happen.
