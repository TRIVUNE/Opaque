# Opaque: the plan (rewritten 2026-12-08: a graph view of code)

This is the only plan. Tick a box only when the step is done and tested. The audio, video, engine and opx plan
that stood here before is paused (user, 2026-12-08); it stays in git history, and its notes stay in
`opaque/docs/` for a later audio engine.

## Vision
**VS Code with a second view of the code: a graph.** Opaque is a fork of Code - OSS (MIT), as Cursor is. Any
function can be seen and edited as boxes joined by cords, beside the normal text editor. It works for any kind
of project, such as a website. The code stays the only truth: the graph is drawn from it and every graph edit is
a text edit to it. Nothing is generated, nothing is stored beside it, and the program runs exactly as written.

## Decisions
| # | Topic | Decision |
|---|---|---|
| D1 | Product | A fork of Code - OSS. VS Code's editor, Git, terminal, debugger, settings and keys are used as they are. |
| D2 | One truth | The graph is a view of the source file, like a second editor on the same document. No patch file, no generated code. Undo, save, Git and the debugger work on the code as usual. |
| D3 | What a graph shows | The inside of one function. Double-click a box to go one level deeper; a breadcrumb leads back out. |
| D4 | Boxes | One box per call (nested calls too), per control block (`if`, `switch`, loops, `try`) and per function passed as a value. Any other expression is a box showing its text. |
| D5 | Ports | As many inlets and outlets as the code needs. Inlets: the parameters, or the variables a block reads. Outlets: the return value, or the variables a block writes. A function returning several things (object, tuple, destructuring) gets one outlet per thing. |
| D6 | Cords | A cord is a variable: from the box that writes it to every box that reads it. Function parameters enter from the left edge; the return value leaves at the right edge. |
| D7 | `if` and loops | Inlets: the variables read (condition, collection, anything used inside). Outlets: the variables assigned. Inside: one graph per branch; the loop body is a graph with the current element as an inlet. |
| D8 | Early exits | `return` and `throw` inside a box get an exit port on the box's edge, corded to the function's output or to the surrounding `try`'s `catch`. `break` and `continue` are a mark on the loop box. |
| D9 | Changes through properties | `cart.items.push(x)` reads and writes `cart`: the box has an inlet and an outlet `cart`, and later readers take the cord from that outlet. Changes made inside a called function are not seen; D11 still shows the order. |
| D10 | Functions as values | `items.map(i => i.price * tax)`: the arrow function is its own box plugged into the `map` box; variables it uses from outside (`tax`) are its inlets; double-click opens its inside. |
| D11 | Order | Every box shows a small number: its position in the code. Moving boxes never changes the order; to change it, edit the code (dragging the number may come later). |
| D12 | Layout | Automatic, left to right by data flow, ties by code order. Hand-placed positions may come later in a hidden file. |
| D13 | Graph edits | Each edit changes only the text it must and keeps formatting and comments: a cord changes an argument, a new box inserts a line where its inputs exist, deleting a box deletes its statement. |
| D14 | Languages | **Every language** (user, 2026-12-08). One generic reader works on Tree-sitter syntax trees (MIT; VS Code already ships `@vscode/tree-sitter-wasm`); Tree-sitter has grammars for nearly every language in use. Per language only a small table: which node types are functions, calls, assignments, names, `if`/loops/`try`, `return`, plus the text for "assign a call's result" (used when the graph adds a box). A language without a table gets a graph from node-name rules (`call`, `if`, `for`, `while`, `return`, `assign`, `identifier`); a table makes it exact. A language with no grammar still gets a function-level graph from VS Code's outline and call hierarchy (boxes = functions, cords = calls). Port names and types come from VS Code's language features (hover, signature help), so any language extension improves them. Common grammars ship with Opaque; others download on first use. |
| D15 | Where | A built-in extension `extensions/opaque-graph`: a custom editor on the same file as the text editor, so code and graph share one document and one undo. **Switching is one key**: Ctrl+Alt+G (and a button in the editor title) swaps the tab between code and graph in place; "Open Graph View to the Side" shows both. The graph shows the function the cursor was last in, and selection follows both ways (line ↔ box). |
| D16 | Small fork diff | VS Code's own files change only for: product name and icons (`product.json`), Open VSX as the gallery, no Microsoft telemetry, default layout and start screen. Every change outside `opaque/` and `extensions/opaque-*` is listed in `opaque/OPAQUE_CHANGES.md`. Opaque's own workbench code lives in `src/vs/workbench/contrib/opaque/` (a folder VS Code never has), loaded by one import line (D22). |
| D22 | Built in, not a webview | (user, 2026-12-09) The graph editor moves from a webview in `extensions/opaque-graph` into the workbench, in `src/vs/workbench/contrib/opaque/{browser,common}/graph/`, so boxes can hold real code editors, focus and keys work like the rest of the app, and it opens fast. The reader, the edits and the grammars keep their code; only the drawing and the editor wiring move. Price: VS Code's internal APIs change between releases, so an update can stop this folder compiling (never a merge conflict); the update command type-checks it and lists what to fix. |
| D23 | Cursor-style look | (user, 2026-12-09; study in `research/apps/CURSOR.md`) Panels one shade darker than the editor, faint white borders (8 % white), a soft focus border (20 % white), panels joined without gaps like Cursor's (`window.density.layout: compact`; VS Code's own Modern UI floating cards are one setting away). First through theme colours and VS Code's own settings, set as defaults by `extensions/opaque-theme-classic`; then one OPX stylesheet in `src/vs/workbench/contrib/opaque/browser/look/` for the rest. A stylesheet can break silently when VS Code renames a class, so the update command screenshots the main screens. The sessions list, chat in the middle and a side panel with files, terminal, browser and canvas (user's screenshot of Cursor) is VS Code's own Agents window (`src/vs/sessions`), which OPX already has. |
| D17 | Upstream | Remote `upstream` = microsoft/vscode; every official VS Code release comes in by `git merge` (user, 2026-12-08: always the official VS Code; no VSCodium-style patch files). |
| D19 | Grammars | **All Tree-sitter grammars ship inside Opaque** (user, 2026-12-08), and a grammar that appears later can be downloaded. Only MIT, BSD, Apache, ISC, Unlicense or CC0 grammars. Size accepted: about 243 MB on disk, about 25 MB compressed (user, 2026-12-08). A committed list (`extensions/opaque-graph/grammars.json`) pins each grammar's source, version, licence, file extensions and SHA-256; the extension build fetches and checks them, so no `.wasm` sits in git. A file is matched by VS Code language id, else by its file extension, so a language with no VS Code extension still gets a graph. |
| D20 | Every construct is a box with ins and outs | Anything that takes values and makes values is a box (user, 2026-12-08): a Haskell `where` (inlets: what it reads; outlets: the names it defines), `let ... in`, `with`, a list comprehension, a pipeline. Ports carry a type when one is known: from the code (`int x`, `x: number`) or from the language server (hover, signature help). A call box shows what the called function needs (its parameters), including the ones nothing feeds. A cord whose types do not match is marked and says what the box needs; once editing exists (Step 5), such a cord cannot be made. Unknown types match anything. |
| D21 | Look | The Opaque icon (`opaque-x-final`, user, 2026-12-08) everywhere VS Code shows its own logo. Default theme **Opaque Classic** (flat dark greys, no borders; user's own colours), shipped as the built-in extension `extensions/opaque-theme-classic`, which also defaults the activity bar to the top and hides indent guides. The compact menu and the hidden command center cannot be set from an extension (application-scoped settings); they wait for Step 2's start-screen and layout work. |
| D24 | Code box instead of Add Function | (user, 2026-12-09) Adding a box inserts an empty line in the code and opens a real code editor inside the box on that line; the user writes any code in the file's language (completion offers the workspace's functions). Its inlets and outlets are read from that code like every other box. When the reading is wrong, the user sets the box's ports by hand (how many, their names, what each expects); that choice is kept in the code as one comment line above the box's code, in the language's own comment syntax, written only when the user overrides (user, 2026-12-09). Replaces Add Function, which copied a call's and a write's shape from the file and broke the code in most languages (`research/EDIT_COVERAGE.md`). |
| D25 | Cords and ports, from gen and Unreal | (user, 2026-12-09; studies `research/MAX_GEN.md`, `research/apps/UNREAL.md`) Deleting a cord into a call removes that argument; the callee's default applies, and a required parameter gets a "needs a value" mark. A second cord dropped on a fed inlet replaces the first. A cord whose types do not match is refused, with the reason on hover; no automatic conversion (a visible Convert box may come later). One rule decides what fits, used for refusing cords, dimming inlets while dragging and filtering menus. A call box takes its ports from the callee's signature (unfed parameters with their defaults, by-reference parameters as outlets). |
| D18 | Licences | No Microsoft branding, Marketplace or telemetry. Only permissive code (MIT, BSD, Apache, ISC, Unlicense, CC0; user, 2026-12-08) enters the repo. |

## Order
### Step 1: set up
- [x] Node.js 24.22.3 (from `.nvmrc`), pnpm through corepack (`corepack enable pnpm`; `scripts\code.bat` needs `pnpm.cmd`), Visual Studio's Spectre-mitigated libraries, `pnpm install`. *Check:* `node --version`; the dev build starts (`scripts\code.bat`). Done 2026-12-08.
- [x] `.workers/` ignored through `.git/info/exclude` (no change to VS Code's `.gitignore`).

### Step 2: identity
- [ ] `product.json` and icons: name OPX (done 2026-12-09: title bar, welcome page, `OPX.exe`, `.opx` folders; VS Code's own strings that say "VS Code" stay, so its code is not edited), its own data folder, Open VSX, no Microsoft telemetry. *Check:* the
      window says OPX and installs an extension from Open VSX.
- [ ] `opaque/OPAQUE_CHANGES.md` lists every change outside `extensions/opaque-*`. *Check:* `git diff upstream-tag --stat`
      outside `extensions/` shows only listed files.

### Step 2.b: learn from VSCodium and Void (user, 2026-12-08)
Sources: `C:\Users\Theodor\Desktop\Inspiration\vscodium-master` (MIT) and `...\void-main` (Apache 2.0). Both
licences allow taking code: keep their copyright headers, and list each taken file with its licence in
`opaque/THIRD_PARTY.md` (Apache 2.0 also needs its NOTICE text kept).
- [x] VSCodium: how it builds from a clean VS Code release with patch files instead of merges; its
      `product.json`, Open VSX and telemetry removal; its release and update scripts. Findings in
      `opaque/docs/research/VSCODIUM.md`. *Decided by the user 2026-12-08:* keep merging official VS Code releases while Opaque's changes to VS
      Code's files stay tiny; switch to patch files only if they grow. Taken: Open VSX `controlUrl` (blocks
      malicious extensions). Still to take in Step 2: `00-telemetry-disable.patch` as the telemetry checklist,
      the product-key list of `prepare_vscode.sh` for branding, `undo_telemetry.sh`'s idea as a check.
- [x] Void: how a VS Code fork adds a large feature (its AI chat, inline edit and agent). Findings in
      `opaque/docs/research/VOID.md`. Void compiles its code into the workbench and changes 24 VS Code files, so
      it must replay them on every rebase; Opaque keeps its code in `extensions/opaque-*` instead (D16, D17).
      Taken as rules for Step 5: the text document is the only writer, one graph gesture is one undo step, and
      box ranges are moved along when the user types above them (as Void's `_realignAllDiffAreasLines` does;
      rewrite it, do not copy Apache code). Not taken: React inside the workbench, whole-file undo snapshots,
      fuzzy search/replace edits, edits to VS Code's keybinding weights.
- [x] Telemetry (2026-12-08): Code - OSS sends none, because VS Code sends telemetry only when `product.json`
      has Microsoft's `aiConfig` key and ours has none. VSCodium's telemetry patch is not needed.
- [ ] Branding keys from VSCodium's `prepare_vscode.sh` list: done with Step 2 identity.

### Step 3: the graph view, read-only (every language, D14; the full reader of old Step 4 moved in here)
Each box is one worker task, all inside `extensions/opaque-graph/` (no VS Code file changes).
- [x] 1. Skeleton: custom editor `opaqueGraph.graph` for any file; Ctrl+Alt+G and an editor-title button swap
      code ⇄ graph in place; "Open Graph View to the Side" (D15). *Check:* by hand in the dev build.
- [x] 2. Generic reader on Tree-sitter, tables for TypeScript and Python: one box per statement plus a parameter
      box, cords from writer to reader, order numbers (D4–D6, D11). *Check:* unit tests.
- [x] 3. Tables for C++, Rust, Go, Java. *Check:* the same program in all 6 languages gives the same graph.
- [x] 4. Bash, with `$1`, `$2` as inlets. *Check:* unit test.
- [x] 5. Lua and Haskell: MIT grammars in `grammars/` with a licence note, tables, tests.
- [x] 6. Node-name rules for languages without a table (D14). *Check:* Ruby opens as a graph.
- [x] 7. Nested calls as their own boxes (D4). *Check:* unit tests.
- [x] 8. `if`, `switch`, loops, `try` as boxes with inner graphs (D7). *Check:* unit tests.
- [x] 9. Early exits (D8), changes through properties (D9), functions as values (D10), several outlets (D5).
- [x] 10. Automatic layout and drawing (D12); live update; follows the cursor's function. *Check:* a 10-box
      function draws without overlaps; by hand.
- [ ] 11. Selection both ways; double-click opens an inner graph or the called function (go to definition);
      breadcrumb back out (D3). *Check:* by hand.
- Later: the outline/call-hierarchy fallback for languages without a grammar (D14).

### Step 3.c: every language, every construct, typed ports (user, 2026-12-08; pstack, Claude subagents)
Each unit ends in its check and its own commit. A and B touch disjoint files and run in parallel; C waits for both; D, E, F run in order after C.
- [x] A. Split `reader.ts` (about 1,050 lines) into modules by concern; no behaviour change. *Check:* the 34 tests pass unchanged; no module over 400 lines.
- [x] B. `grammars.json` + a fetch script run by `esbuild.mts`: every permissive Tree-sitter grammar that loads in VS Code's runtime (ABI 14–15), with file extensions; Lua and Haskell move into it and their `.wasm` leave git. *Check:* the script fetches and hash-checks all of them; a test loads every grammar; a `.kt` file with no Kotlin extension opens as a graph.
- [x] C. The coverage lever: one sample function per grammar (parameters, a local, a loop with a compound write, a property write, an early return, a function value, and the language's own binding form such as `where`) and a script that prints one row per language with what was read. *Check:* the script runs on all grammars; the table is saved in `opaque/docs/research/COVERAGE.md`.
- [ ] D. Reader: close the gaps C shows (also: `loadLanguage` caches a failed load forever; C# `this` and Ruby `@x` not read; C loop variable `i` leaks as an outlet), by generic rules first, tables only where the grammar needs it; binding forms (`where`, `let ... in`) as boxes (D20). *Check:* every row of the coverage table is right, or its gap is written down with the reason.
- [ ] E. Typed ports: a port is `{ name, type? }`; types from the code's declarations; types drawn on ports; mismatched cords marked (D20). *Check:* unit tests in 3 typed languages; the drawing shows types.
- [ ] F. Language-server types and "what this function needs": hover fills unknown port types, signature help gives a call box its parameters, unfed ones marked. *Check:* by hand in the dev build on TypeScript, Python and C++.
- [ ] G. Download a grammar that is not in the list: the user picks a grammar repository, Opaque builds or fetches its `.wasm`, checks the licence, keeps it in the extension's storage. *Check:* by hand with a grammar outside the list.

### Step 5: editing in the graph
- User, 2026-12-08: the graph is a place to build, not only to look: add boxes (modules), pick an inlet or outlet and drag a cord to another box, and open a box to see the code inside it or the graph of the function it calls, like a node editor (D3, D13).
- [x] Connect and disconnect cords; add a box (completion from the workspace's functions); delete a box (D13). Done 2026-12-09 (`src/edit.ts`, `src/webview.ts`): drag an outlet onto an inlet (renames what the box reads) or onto a box (adds a call argument); select a cord and press Delete (removes that argument); Delete on a box removes its whole statement (a call inside another call is refused); Add Function / N inserts a call shaped like one in the file; double-click opens a control box's inside (breadcrumb back) or the called function's graph (go to definition); Alt+double-click shows the code. *Check:* `edit.test.ts` (TypeScript, Python, Haskell) and by hand in the dev build on TypeScript.
- [x] Every graph edit is one undo step in the text editor. *Check:* tests compare text before and after each
      edit; formatting and comments stay unchanged. By hand: Ctrl+Z after a connect and after a delete restores the text.
- [ ] Type-checked cords (D20): a cord whose types do not match cannot be made. Waits for Step 3.c units E and F.

### Step 5.b: built in, Cursor-style look, safe updates (user, 2026-12-09; D22, D23)
- [x] U. Update command `opaque/scripts/update-vscode.ts` and `opaque/docs/UPDATING.md`: refuses a dirty tree; fetches `upstream`; merges a release on a new branch; rewrites `product.json` from VS Code's plus `opaque/product-opx.json`; keeps our icons; checks that every VS Code command OPX calls still exists; type-checks `src/vs/workbench/contrib/opaque/`; builds and runs the Opaque tests; stops before the commit. *Check:* a dry run on the current tree, and a merge of a test branch with a conflicting `product.json` that resolves itself.
- [x] S1. Look through the theme: `extensions/opaque-theme-classic` sets faint white borders, a soft focus border and the gapless layout. Done 2026-12-09. *Check:* screenshots of the dev build before and after.
- [x] P. OPX start page in empty windows, in `src/vs/workbench/contrib/opaque/browser/start/`: name, Open Folder / Clone Repository / New File, recent projects (layout after Cursor's empty window; our own code and look). VS Code's Welcome page is off by a built-in default; its first-launch screen (GitHub/Google/Apple sign-in, theme, keymap) stays and says OPX, with Opaque Classic first in its themes; running from sources no longer adds "Dev" to the name (user, 2026-12-09). *Check:* first launch with an empty profile shows the OPX page, never "Welcome to VS Code".
- [ ] S2. OPX is full VS Code with Cursor's UI (user, 2026-12-09): nothing removed or turned off, VS Code's layout, parts and icons stay; what changes is how the UI is drawn, as Cursor draws it (its design layer in `research/apps/CURSOR.md`: text and stroke levels, backgrounds, spacing scale, corner radii, motion, tab and list styling), not only theme colours. Done as one OPX stylesheet in `src/vs/workbench/contrib/opaque/browser/look/` over VS Code's CSS, plus the Opaque Classic colours; no VS Code CSS file is edited, so merges stay conflict-free. Cursor's files are not copied (no licence): we write our own rules after measuring its UI. Not Apple-style. *Check:* screenshots of OPX and Cursor side by side on the same views (editor, explorer, tabs, search, settings, command palette).
- [x] E. Edit coverage: Add Function, connect and delete on every language sample, results in `research/EDIT_COVERAGE.md`. Done 2026-12-09: ok in 8 / 72 / 103 of 138 languages (add / connect / delete). *Check:* its test passes; the table shows each language.
- [ ] E2. Connect and delete gaps from E (`research/EDIT_COVERAGE.md`). Add Function's gaps are dropped: D24 replaces it.
- [x] G1. `src/vs/workbench/contrib/opaque/` loaded by one import line; an editor pane "Graph" offered for any file (Reopen Editor With). Done 2026-12-09: files in `browser/graph/`, a unit test in `test/browser/graph/`. *Check:* by hand in the dev build (the pane shows the file's line count), `typecheck-client`, `valid-layers-check`, `scripts\test.bat --grep Opaque`.
- [x] G2. Reader, edits and layout move into `contrib/opaque/common/graph/` with their tests in VS Code's unit-test suite; grammars still ship. *Check:* `scripts\test.bat --grep Opaque` and the coverage table unchanged.
- [x] G3. Drawing and gestures in the pane; edits through the text model, one undo stop each. *Check:* the Step 5 hand checks again.
- [x] G4. Remove the webview from `extensions/opaque-graph`. *Check:* nothing refers to it; tests pass.
- [ ] C. Code box (D24): add a box = an empty line plus a real code editor inside the box; ports read from its code; ports set by hand when the reading is wrong, kept in the code; Add Function and `insertCall` removed. A code box holding only a bare expression (`x + 0.5`) has no outlet until a cord is dragged from it: then OPX asks for a name (default `value1`, as gen names unnamed results) and writes the assignment in the language's own syntax (user, 2026-12-09). From gen (`research/MAX_GEN.md`): a variable a box both reads and writes is an inlet and an outlet; an unfed inlet of a call box takes a typed literal, a code box's code is never rewritten for it. The port line reads `opx in(a: number, b) out(c)` after the language's line comment mark; a type follows a colon only when set (user, 2026-12-09). The assignment for a named expression comes from a small per-language table; for a language not in it, OPX copies the form of an assignment already in the function, else says so and changes nothing (user, 2026-12-09). *Check:* by hand in TypeScript, Python and one more language; the edit coverage table gets an `add code box` column.
- [ ] C1. Code box in all 138 languages (user, 2026-12-09: "make sure all work"). Causes in `research/EDIT_COVERAGE.md`. (a) The new line goes after the whole statement, and inside an enclosing form (Lisps). (b) Where a function body has no place for a new line (a `let ... in` chain, or a body that is one expression: Haskell, OCaml, Elm, Nix, Faust, Clarity...), OPX makes one: it adds the binding to the function's binding group (`where`, `let`, Faust's `with { }`, Clarity's `let`), and creates that group around the body when there is none. The form comes from a small per-language table, like the assignment table. (c) Literate files (literate Haskell, later Markdown code blocks): the code lines are read with the language's grammar through an offset map from the file, and edits go back through it. (d) Reader fixes where the wrong part or function is read. *Check:* the `add` column is ok in every language.
- [ ] C2. Drag from a port into empty space: a menu of what fits that port (D25), the code box first, then the language's own completion items filtered by type. *Check:* by hand in TypeScript and Python.

### Step 4.b: terminal (user, 2026-12-08)
- [x] A full-window terminal on one key, and several terminals side by side, built on VS Code's own terminal (it already has tabs, splits and terminals in the editor area) in a built-in extension `extensions/opaque-terminal`; no change to VS Code's files. Ideas from Warp's behaviour and a look at its binary's strings (user); nothing copied. Terminals open as editor tabs; Ctrl+Alt+T full window; Ctrl+Shift+D / Ctrl+Shift+E split; layouts in `.opaque/terminals.json`; send text to all terminals; long-command alerts. *Check:* by hand in the dev build (2026-12-08: full window and restore, both splits, a 3-pane layout with `cwd` and commands, send to 6 terminals).

### Step 6: later
- [ ] Hand-placed box positions in a hidden file (D12).
- [ ] Changing the order by dragging a box's number (D11).
- [ ] An audio engine (notes in `opaque/docs/`).
- [ ] A visual engine, with TouchDesigner as the reference.
