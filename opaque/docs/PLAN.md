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
| D12 | Layout | (user, 2026-12-10) Top to bottom, as in Max: inlets on top, outlets at the bottom. Boxes are placed freely by dragging; positions are view state in VS Code's workspace storage, never a file in the project. A new box appears where it was added. A Tidy button re-sorts every box top to bottom by data flow, untangles the cords and forgets the hand positions. Double-click on a box edits its code inside the box; Enter and the right-click menu open it. |
| D13 | Graph edits | Each edit changes only the text it must and keeps formatting and comments: a cord changes an argument, a new box inserts a line where its inputs exist, deleting a box deletes its statement. |
| D14 | Languages | **Every language** (user, 2026-12-08). One generic reader works on Tree-sitter syntax trees (MIT; VS Code already ships `@vscode/tree-sitter-wasm`); Tree-sitter has grammars for nearly every language in use. Per language only a small table: which node types are functions, calls, assignments, names, `if`/loops/`try`, `return`, plus the text for "assign a call's result" (used when the graph adds a box). A language without a table gets a graph from node-name rules (`call`, `if`, `for`, `while`, `return`, `assign`, `identifier`); a table makes it exact. A language with no grammar still gets a function-level graph from VS Code's outline and call hierarchy (boxes = functions, cords = calls). Port names and types come from VS Code's language features (hover, signature help), so any language extension improves them. Common grammars ship with Opaque; others download on first use. |
| D15 | Where | A built-in extension `extensions/opaque-graph`: a custom editor on the same file as the text editor, so code and graph share one document and one undo. **Switching is one key**: Ctrl+Alt+G (and a button in the editor title) swaps the tab between code and graph in place; "Open Graph View to the Side" shows both. The graph shows the function the cursor was last in, and selection follows both ways (line ↔ box). |
| D16 | Small fork diff | VS Code's own files change only for: product name and icons (`product.json`), Open VSX as the gallery, no Microsoft telemetry, default layout and start screen. Every change outside `opaque/` and `extensions/opaque-*` is listed in `opaque/OPAQUE_CHANGES.md`. Opaque's own workbench code lives in `src/vs/workbench/contrib/opaque/` (a folder VS Code never has), loaded by one import line (D22). |
| D22 | Built in, not a webview | (user, 2026-12-09) The graph editor moves from a webview in `extensions/opaque-graph` into the workbench, in `src/vs/workbench/contrib/opaque/{browser,common}/graph/`, so boxes can hold real code editors, focus and keys work like the rest of the app, and it opens fast. The reader, the edits and the grammars keep their code; only the drawing and the editor wiring move. Price: VS Code's internal APIs change between releases, so an update can stop this folder compiling (never a merge conflict); the update command type-checks it and lists what to fix. |
| D23 | Cursor-style look | (user, 2026-12-09; study in `research/apps/CURSOR.md`) Panels one shade darker than the editor, faint white borders (8 % white), a soft focus border (20 % white), panels as VS Code's own Modern UI draws them: floating cards with rounded corners and gaps, as in the newest VS Code (user, 2026-12-10: OPX stays rounded like VS Code; OPX sets neither `workbench.experimental.modernUI` nor `window.density.layout`, and no OPX stylesheet squares the corners or removes the gaps). First through theme colours and VS Code's own settings, set as defaults by `extensions/opaque-theme-classic`; then one OPX stylesheet in `src/vs/workbench/contrib/opaque/browser/look/` for the rest. A stylesheet can break silently when VS Code renames a class, so the update command screenshots the main screens. The sessions list, chat in the middle and a side panel with files, terminal, browser and canvas (user's screenshot of Cursor) is VS Code's own Agents window (`src/vs/sessions`), which OPX already has. |
| D17 | Upstream | Remote `upstream` = microsoft/vscode; every official VS Code release comes in by `git merge` (user, 2026-12-08: always the official VS Code; no VSCodium-style patch files). |
| D19 | Grammars | **All Tree-sitter grammars ship inside Opaque** (user, 2026-12-08), and a grammar that appears later can be downloaded. Only MIT, BSD, Apache, ISC, Unlicense or CC0 grammars. Size accepted: about 243 MB on disk, about 25 MB compressed (user, 2026-12-08). A committed list (`extensions/opaque-graph/grammars.json`) pins each grammar's source, version, licence, file extensions and SHA-256; the extension build fetches and checks them, so no `.wasm` sits in git. A file is matched by VS Code language id, else by its file extension, so a language with no VS Code extension still gets a graph. |
| D20 | Every construct is a box with ins and outs | Anything that takes values and makes values is a box (user, 2026-12-08): a Haskell `where` (inlets: what it reads; outlets: the names it defines), `let ... in`, `with`, a list comprehension, a pipeline. Ports carry a type when one is known: from the code (`int x`, `x: number`) or from the language server (hover, signature help). A call box shows what the called function needs (its parameters), including the ones nothing feeds. A cord whose types do not match is marked and says what the box needs; once editing exists (Step 5), such a cord cannot be made. Unknown types match anything. |
| D21 | Look | The Opaque icon (`opaque-x-final`, user, 2026-12-08) everywhere VS Code shows its own logo. Default theme **Opaque Classic** (flat dark greys, no borders; user's own colours), shipped as the built-in extension `extensions/opaque-theme-classic`, which also defaults the activity bar to the top and hides indent guides. The compact menu and the hidden command center cannot be set from an extension (application-scoped settings); they wait for Step 2's start-screen and layout work. |
| D24 | Code box instead of Add Function | (user, 2026-12-09) Adding a box inserts an empty line in the code and opens a real code editor inside the box on that line; the user writes any code in the file's language (completion offers the workspace's functions). Its inlets and outlets are read from that code like every other box. When the reading is wrong, the user sets the box's ports by hand (how many, their names, what each expects); that choice is kept in the code as one comment line above the box's code, in the language's own comment syntax, written only when the user overrides (user, 2026-12-09). Replaces Add Function, which copied a call's and a write's shape from the file and broke the code in most languages (`research/EDIT_COVERAGE.md`). |
| D25 | Cords and ports, from gen and Unreal | (user, 2026-12-09; studies `research/MAX_GEN.md`, `research/apps/UNREAL.md`) Deleting a cord into a call removes that argument; the callee's default applies, and a required parameter gets a "needs a value" mark. A second cord dropped on a fed inlet replaces the first. A cord whose types do not match is refused, with the reason on hover; no automatic conversion (a visible Convert box may come later). One rule decides what fits, used for refusing cords, dimming inlets while dragging and filtering menus. A call box takes its ports from the callee's signature (unfed parameters with their defaults, by-reference parameters as outlets). |
| D26 | Cursor's UI over full VS Code | (user, 2026-12-09) Nothing removed; layout and icons stay. Three layers, safest first: theme colours, VS Code's own registered size variables, about 40 rules on selectors VS Code already uses, in `contrib/opaque/browser/look/`; a test fails the VS Code update when a styled class or variable disappears. Colours are built from Cursor's system (one off-white `#F5F5F5` at fixed strengths, chrome `#141414`, editor `#191919`), not transcribed from its unlicensed file; Cursor's syntax colours; solid pop-ups, no frosted glass; dark first, light later. |
| D27 | Motion | (user, 2026-12-09, from the apple-design skill) Little in the workbench: hover, focus and selection change at once; pop-ups open from what opened them in 100 to 150 ms. Full in the graph: a dragged box follows the pointer from the grab point, panning keeps its momentum, boxes open and close from where they sit, a new code box grows out of its place. Reduced motion gives cross-fades only. |
| D28 | Every language means every cell | (user, 2026-12-09) A coverage cell is done when it is `ok`; `n/a` only when the language lacks the construct, with the reason written down; "not fixable" only with the user's yes. In expression languages (Haskell, OCaml, Elm, Nix, Faust, the Lisps...) a code box is a binding: it opens as `value1 = ` with the name selected, inside the function's `where`, `let` or `with` group, which OPX creates when there is none. |
| D29 | Systems graph | (user, 2026-12-09, after Warp's Factory blueprint) First the code itself, zoomed out: workspace, folders and files as group boxes with import cords, a file's functions with call cords, then today's function graph; read from code in every language, read-only first. Then steps graphs from workflow files the project already has (GitHub Actions, Docker Compose, Makefile). No OPX-only steps file: the code stays the only truth. (2026-12-11: the code levels and their navigation are set in D30 round 4; the Factory-style view of agents, stages and runs is a separate feature, not this one.) |
| D30 | Look: Cursor × Max 9 | (user, 2026-12-11, grilled; changes D26) The whole OPX window morphs Cursor and Max 9 so OPX looks like its own app, with VS Code's structure and features kept. Dark first; light later from the same rules. From Cursor: spacing, row heights, small rounded corners, quiet tabs, flat panels, text sizes; not its colours. From Max: its colours across the whole window, toolbar rows on the graph editor, a Max-style tab strip in the side bar. Own icons drawn now, in Max's spirit (no Max art copied). Nothing VS Code already has is added (no inspector: VS Code has its debugger and terminal); only what VS Code lacks. Each part gets a comparison sheet (Cursor, Max, proposed OPX) that the user approves before code. Order: colours, side bar and panels, tabs and toolbars, status bar; the graph pane's boxes and cords alongside. Round 2: colours from Max 9's default theme; accent red for the window and dark red for selected graph boxes; about 40 own icons first (activity bar, title bar, panel tabs, graph toolbar, status bar), thin 16 px line icons, each clearly mapped to the VS Code icon it replaces and kept where an upstream merge cannot conflict; graph editor gets a top row (breadcrumb, Add Box, Tidy, Show Code) and a bottom row (zoom out, zoom %, zoom in, fit) instead of the floating zoom card; activity bar at the top of the side bar by default (`workbench.activityBar.location: top`), drawn as Max's tab strip; window text in the system default font. Round 3: accent blue `#4DB2F2` for the window (Max's UI blue) and dark blue `#335887` for selected graph boxes (Max's own); icons ship as a product icon theme in `extensions/opaque-icons` (default; no VS Code file touched), with a table mapping each VS Code icon to ours; no more plugdata as a source: the graph takes Max 9's look and Max's behaviour; boxes: canvas `#3C3C3C`, fill `#202020`, frame `#383838`, text `#E6E6E6`, small rounded corners, ports as rings with a centre dot on the top and bottom edges (hot inlet `#FFB7A8`, inlets `#A3E5F0`, outlets `#D6DD6C`); cords: S-curves in `#727272`, plus Max's cord commands (Route Patch Cords Ctrl+Shift+Y, Align Connections, Auto Align); hints the Max way: an assistance bubble at a hovered port, and the language's own hover (for example Python's `.split` documentation) on code inside boxes; the graph view gets its own icon in the activity bar (it opens the repository graph) (changed 2026-12-11: no activity bar icon, since it hides the Explorer; a Graph button in the Explorer's title bar instead; keys Alt+Up and Alt+Down; see `adr/0001-graph-code-levels.md`); Ctrl+Alt+G stays. Round 4, the code zoom levels (after Warp's blueprint scopes): 1. repository (folders as group boxes, files as boxes, import cords), 2. file (its functions as boxes, call cords, imports from other files as boxes at the edge), 3. function (today's graph). Double-click opens a box's inside in the same pane, laid out again; the top row shows the breadcrumb repository › folder › file › function; Back and Backspace go up one level. Ctrl+wheel only zooms the picture, never changes level. Code in boxes shows the language's own hover with the text editor's delay and settings. The Factory-style view of agents, stages and runs is a separate feature, grilled after the code levels are built. Facts: `research/MAX_UI.md`, `PUREDATA_UI.md`, `PLUGDATA_UI.md`. |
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

### Step 3.c: every language, every construct, typed ports (user, 2026-12-08; t_stack, Claude subagents)
Each unit ends in its check and its own commit. A and B touch disjoint files and run in parallel; C waits for both; D, E, F run in order after C.
- [x] A. Split `reader.ts` (about 1,050 lines) into modules by concern; no behaviour change. *Check:* the 34 tests pass unchanged; no module over 400 lines.
- [x] B. `grammars.json` + a fetch script run by `esbuild.mts`: every permissive Tree-sitter grammar that loads in VS Code's runtime (ABI 14–15), with file extensions; Lua and Haskell move into it and their `.wasm` leave git. *Check:* the script fetches and hash-checks all of them; a test loads every grammar; a `.kt` file with no Kotlin extension opens as a graph.
- [x] C. The coverage lever: one sample function per grammar (parameters, a local, a loop with a compound write, a property write, an early return, a function value, and the language's own binding form such as `where`) and a script that prints one row per language with what was read. *Check:* the script runs on all grammars; the table is saved in `opaque/docs/research/COVERAGE.md`.
- [ ] D. Reader: close the gaps C shows (also: `loadLanguage` caches a failed load forever; C# `this` and Ruby `@x` not read; C loop variable `i` leaks as an outlet), by generic rules first, tables only where the grammar needs it; binding forms (`where`, `let ... in`) as boxes (D20). *Check:* every row of the coverage table is right, or its gap is written down with the reason.
- [x] E. Typed ports: a port is `{ name, type? }`; types from the code's declarations; types drawn on ports; mismatched cords marked (D20). *Check:* unit tests in 3 typed languages; the drawing shows types. Done 2026-12-14: a port's hover shows its written type; a cord into a call of a function of the same file is dashed in the error colour when it carries a text into a number parameter or a number into a text one, and the inlet's hover names the expected type. Methods of the object itself (`this.f(x)`, `self.f(x)`) are checked too. Any other difference (alias, union, generic, subclass, wider number) can be right code, so it is not marked until unit F asks the language server (B16).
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
- [x] P. OPX start page in empty windows, in `src/vs/workbench/contrib/opaque/browser/start/`: name, Open Folder / Clone Repository / New File, recent projects (layout after Cursor's empty window; our own code and look). VS Code's Welcome page is off by a built-in default; its first-launch screen (GitHub/Google/Apple sign-in, theme, keymap) stays and says OPX, with Opaque Classic first in its themes; running from sources no longer adds "Dev" to the name (user, 2026-12-09). *Check:* first launch with an empty profile shows the OPX page, never "Welcome to VS Code". Changed 2026-12-10 (user): an empty window shows VS Code's own view (the faint OPX mark and the shortcut list); the start page opens from the command "Show Start Page". Brand from `opaque/brand/` (icons, installer images, title-bar mark); journey `brand`.
- [ ] S2. Full VS Code drawn with Cursor's UI (user, 2026-12-09): see Step 5.c, track UI.
- [x] E. Edit coverage: Add Function, connect and delete on every language sample, results in `research/EDIT_COVERAGE.md`. Done 2026-12-09: ok in 8 / 72 / 103 of 138 languages (add / connect / delete). *Check:* its test passes; the table shows each language.
- [ ] E2. Connect and delete gaps from E (`research/EDIT_COVERAGE.md`). Add Function's gaps are dropped: D24 replaces it.
- [x] G1. `src/vs/workbench/contrib/opaque/` loaded by one import line; an editor pane "Graph" offered for any file (Reopen Editor With). Done 2026-12-09: files in `browser/graph/`, a unit test in `test/browser/graph/`. *Check:* by hand in the dev build (the pane shows the file's line count), `typecheck-client`, `valid-layers-check`, `scripts\test.bat --grep Opaque`.
- [x] G2. Reader, edits and layout move into `contrib/opaque/common/graph/` with their tests in VS Code's unit-test suite; grammars still ship. *Check:* `scripts\test.bat --grep Opaque` and the coverage table unchanged.
- [x] G3. Drawing and gestures in the pane; edits through the text model, one undo stop each. *Check:* the Step 5 hand checks again.
- [x] G4. Remove the webview from `extensions/opaque-graph`. *Check:* nothing refers to it; tests pass.
- [ ] C. Code box (D24): add a box = an empty line plus a real code editor inside the box; ports read from its code; ports set by hand when the reading is wrong, kept in the code; Add Function and `insertCall` removed. A code box holding only a bare expression (`x + 0.5`) has no outlet until a cord is dragged from it: then OPX asks for a name (default `value1`, as gen names unnamed results) and writes the assignment in the language's own syntax (user, 2026-12-09). From gen (`research/MAX_GEN.md`): a variable a box both reads and writes is an inlet and an outlet; an unfed inlet of a call box takes a typed literal, a code box's code is never rewritten for it. The port line reads `opx in(a: number, b) out(c)` after the language's line comment mark; a type follows a colon only when set (user, 2026-12-09). The assignment for a named expression comes from a small per-language table; for a language not in it, OPX copies the form of an assignment already in the function, else says so and changes nothing (user, 2026-12-09). *Check:* by hand in TypeScript, Python and one more language; the edit coverage table gets an `add code box` column.
- [ ] C1. Code box in all 138 languages (user, 2026-12-09): see Step 5.c, track L.
- [x] C2. Drag from a port into empty space: a menu of what fits that port (D25), the code box first, then the language's own completion items filtered by type. *Check:* by hand in TypeScript and Python. Done 2026-12-14: the list opens in about 100 ms with the names Tree-sitter reads (this file's functions, imported names), the language's own functions join it later, and the new line never goes above the box that makes the value. A drop from an inlet (C2b) adds the line that makes its value, before the box that reads it (`const w = ;` or `const w = f();`; a language with no assignment form gets a notice). A Lisp-like language gets `(f v)`; a function picked from an inlet opens the code box with the cursor inside its brackets; a faint dashed box marks the drop point while the list is open (the list can cover it). A value dropped on the port that names what a call box calls becomes an argument and never renames the callee; a shell language gets `f $v`. Not yet: filtering by type (waits for Step 3.c E and F). Adversary review 2026-12-14 (a Sonnet and an Opus run, each finding rerun): do not rank by the text of a parameter's type. The text differs for one type (`number|undefined`, `int* x` against `int *x`, aliases, quotes in Python), a class method ranks first though a bare call of it does not compile, an overload is read as one row, only 4 to 7 % of values in real code carry a written type, and the language server gives a type only after a resolve call per item, in a different format for each server. Build E (typed ports, one normal form of a type) first, skip `this`/`self`, and keep unknown types in source order.

### Step 5.c: every language, Cursor's UI, systems graph (user, 2026-12-09; t_stack, Sonnet subagents)
The goal has three parts (user, 2026-12-09):
- Every graph edit works in every language: "make sure all work".
- OPX is full VS Code drawn with Cursor's UI, with the craft of the apple-design skill, and with no conflicts when VS Code updates.
- An engineering and systems graph like Warp's Factory blueprint.

Sources: `research/EDIT_COVERAGE.md`, `research/COVERAGE.md`, `research/apps/CURSOR_UI.md`, `research/apps/CURSOR.md` and `research/apps/WARP.md`.

How we work:
- Each unit is one t_stack task (`trivune-mode` on Sonnet; the models are set in `~/.claude/rules/trivune-models.md`).
- Each task names its exact files and a check.
- Claude reviews the diff, runs the check and commits.
- At most 2 units run at once, and only on disjoint files.
- Code stays easy to read: named steps, no dense one-liners.

#### Track L: every language
A cell is done when it is `ok`. It may be `n/a` only when the language lacks the construct, with the reason written in `expected.json`. A cell is "not fixable" only with the user's yes.
- [x] L0. The levers measure what OPX does. In `editCoverage.ts`, `add` is the code box placed after a whole statement. A new column `name` names a value: a code box holding a bare expression gets a name. Every failing cell names its cause family. *Check:* the table regenerates and its test passes.
  - Done 2026-12-10: a `name` column (a code box holding the first parameter, ended like its neighbour, then named): 16 of 138; 72 lack an assignment form (L5), 30 cannot hold a bare value (L2's `value1 = `). Failing cells name a cause: `NOT OFFERED (reason)`, `PARSE ERROR (in <node>)`. `delete` counts every box inside the removed statement (103 to 112).
- [x] L1. Code box placement (done 2026-12-09: `add` 90 to 107 of 138; by hand in TypeScript and Clojure):
  - The new line goes after the whole statement that holds the box.
  - When closing brackets share the box's last line (the Lisps), the line goes inside the enclosing form.
  - This fixes families A, B, C and E of the 48 failures (`research/EDIT_COVERAGE.md`).
  - *Check:* `add` rises from 90 of 138; tests for one Lisp and for Erlang or Roc.
- [ ] L2. Binding groups, for function bodies with no place for a new line: the 13 `let`/`where` languages, SML, Faust and Clarity. A new table `bindingForms` in `common/graph/bindings.ts` has one entry per family, not per language:
  - `where` (Haskell, Agda, Idris, PureScript): add `name = value` as a new line of the `where` block. If there is no block, create `where` after the body.
  - `let ... in` chain (OCaml, SML, F#, Elm, Gren, Nickel, Nix, Jsonnet, Dhall, Pkl, Quint, TLA+): add one `let name = value in` link just before the body expression.
  - `with` (Faust): add `name = value;` inside `with { }`. If there is no block, create it.
  - Lisp `let` (Clojure, Scheme, Common Lisp, Elisp, Fennel, Clarity, bass): add a pair to the innermost `let` around the box. If there is no `let`, wrap the body in a new one.
  - In these languages a code box is a binding. The box editor opens on `value1 = |`, with the name selected.
  - The tree decides where the group is; the table gives only the text form.
  - *Check:* these 16 languages pass `add` and `name`; one unit test per family.
  - Done 2026-12-09, part 1: a new line goes inside an existing `where` or `let` group, after its last binding (`add` 107 to 114: Haskell, Dhall, Elm, Gren, Nix, TLA+, Quint). Left: the `let ... in` chains (OCaml, SML, Nickel, Jsonnet, Pkl, OpenSCAD), creating a group (Faust, Clarity), Agda (a copied binding does not parse), and the reader gives Elm's `let` box twice (L4).
  - Done 2026-12-10, part 2: a new link goes just before the body of a `let ... in` chain (OCaml, Nickel, Jsonnet, Pkl), and OpenSCAD's `let (a, b)` gets its missing comma (`add` 114 to 119). Left: SML, Faust and Clarity (create the group), Agda, Roc.
  - Done 2026-12-10, part 3 (`add` 119 to 123; SML was already ok): Faust's `with { }` is read as a binding group; a new Clarity pair goes before the brackets that close the `let` pairs; Roc's statement is the whole `sum = ...` definition, not its value; Agda builds from tree-sitter-agda's head, whose scanner fix parses `where` blocks that v1.3.3 broke. Left: creating a group when there is none, the box editor opening on `value1 = ` (both need the `name` column of L0), and Elm's `let` box read twice (L4).
  - Done 2026-12-10, part 4: in a binding group the code box opens on an empty binding shaped like the last one (`value1 = `, `(value1 )`, `let value1 =  in`, `value1 = ;`) with the name selected; Tab moves to the value; an untouched binding is removed on close (`name` 16 to 31). Journey `code-box-languages` types name, Tab, value. Left: creating a group when there is none.
- [ ] L3. Literate files. `common/graph/embedded.ts` reads the code lines of a literate file (Bird `>` lines, `\begin{code}` blocks) with the base grammar, through an offset map back to the file. Edits go back through the same map and keep the `>` marks. *Check:* the `haskell-literate` row is ok in every column.
- [ ] L4. The reader finds the right function and the right statements (families D and G):
  - F# `member`; SystemVerilog function statements; Nushell `def`; Elixir `def ... do`; bass, as a Lisp; batch, from a label to `exit /b`; Forth `: ... ;`; Koka `fun`.
  - The function's name and `(result ...)` in wat and wast are not statements.
  - Idris and PureScript `where` blocks are spanned like Haskell's.
  - Eiffel's `local` clause and Picat's head variable are not statements.
  - Generic rules come first; table entries only where a grammar needs them.
  - *Check:* these rows read a graph and `add` is ok.
- [ ] L5. Naming a value works everywhere:
  - The assignment table gains every language that L0 shows failing, such as Perl's `my $x = ...;`.
  - Languages that declare names apart (Pascal, Ada, Eiffel, SystemVerilog) also get the declaration, copied from one in the function.
  - *Check:* the `name` column is ok or n/a in every language.
- [ ] L6. E2, connect (66 gaps) and delete (35 gaps): first a read-only diagnosis by family, as for `add`, then one fix per family. *Check:* both columns are ok or n/a in every language.
- [ ] L7. Reader coverage, the 111 MISSING cells of `COVERAGE.md` (Step 3.c D): family by family, the same way. *Check:* every cell is ok, or n/a with a reason.

#### Track G: placing and editing boxes (user, 2026-12-10; D12)
- [x] G1. Vertical graph: boxes top to bottom by data flow, inlets on the top edge, outlets on the bottom edge, cords as vertical curves. *Check:* layout and render tests; journey `open-graph`. Done 2026-12-10: rows by data flow, centred; port names in a band above and below the label; the new-box editor opens below.
- [x] G2. Drag a box anywhere; positions kept per function in workspace storage, keyed by the box's code and its occurrence. *Check:* unit tests for the keys; journey `drag-box`. Done 2026-12-10: `common/graph/positions.ts`; a press on a box body drags it (not on a port), under 3 px is a click, Escape puts it back. A new box placed where it was added moves to G4.
- [x] G3. Tidy button: layers by data flow, order inside a layer to reduce crossings, clears hand positions. *Check:* unit test that a crossing sample gets fewer crossings; journey `drag-box` presses Tidy. Done 2026-12-10: barycenter sweeps in `layout.ts`; button in the graph's title row and command "Tidy Graph". Its hover uses `setupDelayedHover`: `setupManagedHover` (deprecated) stalled Playwright screenshots after a drag.
- [x] G4. Right-click: on empty canvas "Add Code Box Here"; on a box Edit Code, Open, Set Ports, Delete. Double-click on a box edits its code in the box; Enter opens it. *Check:* journey `code-box` extended. G4a done 2026-12-10: the menus (box 0 gets only Edit Code), and a box added at a point follows the box whose bottom edge is nearest above it (ties: the nearer one sideways) and is kept at that point; journey `context-menu`. G4b done 2026-12-10: double-click or Edit Code opens the box's whole statement in a code editor over the box (up to 12 lines shown, then it scrolls); Enter opens a box (Alt+Enter beside). Fixed on the way: Ctrl+S saves from the graph tab (the tab follows the file's unsaved state); Backspace in a code box no longer deletes the selected box; a press on a box focuses the graph so its keys work. Journey `context-menu` covers all of it. Found: plain Enter on `return ...` asks TypeScript for the definition of `return`, which is the enclosing function, so the graph opens itself again.
- [x] G6. Compact boxes, as in plugdata (user, 2026-12-14): a box is one 22 px line, as wide as its label and its ports need; ports are named only in the hover box, and a stub always writes its name. *Check:* layout and render tests; by hand in the dev build. Done 2026-12-14.
- [x] G7. Set Ports on any box (user, 2026-12-14): the port comment goes above the box's whole statement, so a box in the middle of its line (`const shown = Math.round(scaled);`) gets ports too. Refused when the statement starts later on its line or holds another box, since a port line makes the whole statement one box. *Check:* edit test; by hand in the dev build. Done 2026-12-14.
- [x] G8. Match plugdata's numbers (user, 2026-12-14; read from its source): ports (9 px across, 11 under the pointer) and the box corner (2.75 px) already matched. Cords were 1.5 px against plugdata's 2.5 px, so a cord and a stub are now 2.5 px and a selected cord 3 px. Box height stays 22 px (plugdata draws 20) to fit the 12 px label. plugdata has no fixed row gap (it snaps to a grid). *Check:* by hand in the dev build. Done 2026-12-14.
- [x] G5. Journey `cords` (user, 2026-12-10), after G4: in TypeScript add a function box `const f = (x) => x * 2;`, a value box `const v = 0.5;` and a call box `f()`, drag a cord from `v` onto the call, and check the saved file reads `f(v)`. *Check:* the journey passes. Done 2026-12-14 by hand in the dev build: the cord dropped on the call box wrote `f(v);`; dropped on the call's own callee port it replaces `f` (`v();`), which is the port's rename rule.

#### Automatic VS Code merge (user, 2026-12-10)
- [ ] AU1. `update-vscode.ts --latest` finds the newest VS Code release; a weekly Windows scheduled task merges it and, when every check passes, commits the merge straight onto `main` (user, 2026-12-10). It never pushes; a failed check leaves the merge on `update/<ref>` and says why. *Check:* the script's tests; a dry run against the current release.

#### Track UI: full VS Code drawn with Cursor's UI (replaces S2)
Rules:
- Nothing is removed or turned off.
- VS Code's layout, parts and icons stay: the title bar, command center, breadcrumbs and activity bar indicators.
- No VS Code CSS or TypeScript file changes. Everything lives in the Opaque Classic theme and in `src/vs/workbench/contrib/opaque/browser/look/`, loaded by the existing import line.
- Values come from `research/apps/CURSOR_UI.md`. We write our own files and copy no Cursor file.

Three layers, safest first:
1. Colours: the Opaque Classic theme takes Cursor Dark's workbench colours (section 3 of the spec). A theme cannot conflict with a VS Code merge.
2. Tokens: `look/tokens.css` sets VS Code 1.151's own registered variables to Cursor's values, on `.monaco-workbench`:
   - `--vscode-cornerRadius-*`;
   - `--vscode-spacing-*`;
   - `--vscode-fontSize-*`;
   - the shadows.

   VS Code's code keeps reading the same variables.
3. Part rules: one small file per part (`tabs.css`, `lists.css`, `quickInput.css`, `menus.css`, `buttons.css`, `statusBar.css`, `notifications.css`, `scrollbars.css`). About 40 rules in all, each on a selector VS Code already uses.

Merge guard: `look.test.ts` checks two things:
- every class our CSS targets still exists in VS Code's source;
- every variable we set is still registered.

`opaque/scripts/update-vscode.ts` already runs the Opaque tests. So a class renamed upstream fails the update, before any user sees a broken look.

Craft rules (from the apple-design skill, inside Cursor's look):
- Feedback starts on pointer-down. Hover, focus and selection change at once, with no transition, as VS Code's own motion guide says.
- Pop-ups (command palette, menus, hovers, notifications) open from what opened them, in 100 to 150 ms with Cursor's `ease-sharp` curve. They close back the same way.
- One scale for each kind of value, and nothing off it: radii 2, 4, 6 and 8 px; strokes at 8 %; hover fill at 8 %; a 2 px focus ring.
- Type: UI text at 12 to 13 px; weight 500 for buttons and tab labels; negative letter spacing only on large headings (the start page).
- Reduced motion gives cross-fades only, when the OS or `workbench.reduceMotion` asks for it.

Units:
- [x] UI1. Colours in Opaque Classic built from Cursor's system, plus Cursor's syntax colours (D26). VS Code 1.151's experimental modern UI is off by default in OPX (a theme extension default; anyone can turn it on): Cursor has none of it, and it brings frosted glass. (Replaced 2026-12-10 by D23: OPX keeps Modern UI.) Done 2026-12-09: pixels of the dev build match Cursor's values (editor `#191919`; title bar, tab bar, side bar and status bar `#141414`; line highlight `#2A2A2A`). *Check:* screenshot pairs for the editor, explorer, tabs and status bar.
- [x] UI2. `look/tokens.css` and the merge guard test. *Check:* `look.test.ts` passes; screenshot pairs.
  - Done 2026-12-10: VS Code 1.151's radii (2, 4, 6, 8, 12) and spacing ramp already equal Cursor's, so `tokens.css` sets only the shadows (sm, md, lg, xl) and headings 1 and 2 (22 and 17 px). `look.test.ts` fails when a class or variable the look relies on leaves VS Code (checked with a probe file). Journey `look` reads the values in the running app; `brand` still passes.
- [x] X1. Recommended extensions on the start page (user, 2026-12-10), installed from Open VSX with one click, in place of Cursor's own builds (Anysphere's, from Cursor's private gallery, with no licence for OPX): clangd for C/C++, Python with basedpyright, and C# (Free OmniSharp) once its licence is read and is permissive. Our own code in `contrib/opaque/browser/start/`; nothing bundled, no `product.json` change. The remote extensions (SSH, WSL, Dev Containers) wait for the OPX server (Step 6). *Check:* a clean profile installs each one from the start page; the journey `brand` still passes.
  - Done 2026-12-10: licences read (clangd, Python, basedpyright MIT; Free OmniSharp MIT with MIT and Apache 2.0 parts; Pylance is not on Open VSX and is skipped). The journey `recommended` installs all three in a clean profile with one click each (each new publisher asks for trust once); screenshots before and after, and `brand` still passes.
- [x] UI3. Part rules, one part per commit, in the order of the spec's section 2. Cursor is closed source: we measure its look and write our own CSS, never decompile or copy it (user asked, 2026-12-10; declined for licence). The layout stays VS Code's: side bar on the left, chat on the right (user, 2026-12-10). *Check:* a screenshot pair per part.
  - UI3a done 2026-12-10: `titleBar.css`, `sideBar.css`, `lists.css` (sections 2.1, 2.3, 2.4). Every selector starts with `body .monaco-workbench`: VS Code's stylesheets load after ours, so an equal selector loses. Journey `look` now reads part rules in the running app (`partRules`), and skips the token values when Modern UI is on (its values outrank `tokens.css` on purpose).
  - UI3b done 2026-12-10: `activityBar.css`, `tabs.css`, `editorWidgets.css`, `panel.css` (sections 2.2, 2.5, 2.6, 2.7). Dropped: the breadcrumb strip height (VS Code sets it inline from code), the minimap z-index 11 (it would cover the group border). Skipped until a value is known: the focus indicator and the terminal wrapper rows.
  - UI3c done 2026-12-10: `statusBar.css`, `quickInput.css`, `menus.css`, `notifications.css` (sections 2.8 to 2.11). Palette rows get `width: calc(100% - 10px)` so their 5px margins stay inside the list. Dropped: the status bar edge paddings (Modern UI's floating layout pads the edge items as pills). Menus keep VS Code's outer corner: `menu.ts` sets it inline. More facts from the installed app, docs and screenshots: `opaque/docs/research/apps/CURSOR_STUDY.md`.
  - UI3d done 2026-12-10: `controls.css`, `settings.css` (sections 2.12, 2.13); no scrollbar file (every row without a theme key equals VS Code's). Dropped: the 5px action-label radius (it would reach every action bar).
  - UI3e done 2026-12-10: `dialogs.css`, `debug.css`, `views.css` (dialogs, debug toolbar, keybinding labels, search, source control, extension editor, start page; `CURSOR_STUDY.md` section 2); defaults `editor.minimap.enabled` false and `workbench.hover.delay` 250 in Opaque Classic. Dropped: the 3 px dialog and 4 px debug toolbar corners (D23 keeps Modern UI's), a search `z-index` with no effect, a source control `container-type`, the outline icon margin (VS Code already pads it 6 px). Journey `look` and the 113 unit tests pass.
  - UI3 side by side done 2026-12-10, against the running Cursor 3.34 (`CURSOR_STUDY.md` sections 8 and 9): no search box in the title bar and solid pop-ups, both off by default in `look/look.contribution.ts` (application settings an extension may not set); the tab row in the side bar's colour; side bar icons centred; uppercase section headers; the editor syntax colours of Cursor Dark, measured by pixel, and its 50 % fade for unused code. 31 of 31 sampled tokens now match. Journey `look` checks the missing search box and the tab row colour. Left as decided: Modern UI cards (D23) and the side bar left, chat right.
- [x] UI4. Motion for pop-ups, and reduced motion. *Check:* by hand with reduced motion on and off.
  - Done 2026-12-10: Cursor's workbench is nearly still (`CURSOR_STUDY.md` section 1), so `look/motion.css` removes motion instead of adding it: the command palette opens at once and fades out in 80 ms (VS Code removes it on a 150 ms timer). The other pop-up timings already equal Cursor's (hover 100 ms, toast 300 ms, find widget 200 ms). Menus keep VS Code's open motion: `menu.ts` and `contextview.ts` inject it, partly in a shadow root, out of a stylesheet's reach. Reduced motion needs nothing: every rule needs `.monaco-enable-motion`. Journey `look` checks that the palette has no open animation.
- [x] UI5. The graph view in the same look:
  - Boxes are Cursor cards: a faint fill, a 1 px border at 8 %, a 6 px radius.
  - Cords are thin and grey; the accent colour marks only the selection.
  - A dragged box follows the pointer 1:1 from the point where it was grabbed.
  - Panning keeps its momentum.
  - A box opens and closes from where it sits, and a new code box grows out of its place.
  - *Check:* by hand; a screenshot.
  - Done 2026-12-10: `graphEditor.css` draws boxes as `color-mix` cards (6 % fill, 8 % stroke, radius 6) and cords at 36 % grey, the accent only on the selection; a box opens, closes and grows from its place (no motion under reduced motion). `graphEditor.ts` pans 1:1 and glides on after a flick (friction 0.95 per 16 ms); a press, a wheel or a cancelled pointer stops the glide. New journey `pan` checks the look, the 1:1 pan, the glide and the click that clears the selection; `drag-box`, `open-graph`, `code-box` and `context-menu` still pass. `context-menu` now waits 150 ms after a menu opens: VS Code's menu ignores clicks in its first 100 ms.
- [x] UI6. Graph pane controls, from Warp's blueprint (D29): zoom out, zoom in and fit in a corner, with the zoom level as a percent; a graph/code switch button in the pane; `if` and loop bodies drawn inside their box as group boxes, so they read without opening. *Check:* by hand; unit tests for the group box layout.
  - UI6a done 2026-12-10: a card in the pane's bottom-right corner with Zoom Out, the zoom as a percent (a click returns to 100 %), Zoom In and Fit; Ctrl+wheel zooms around the pointer; keys `=` `-` `0`; zoom from 25 % to 200 %, back to 100 % on a new input; a code box opens at real size where it was pressed at any zoom; a Show Code button before Tidy. Journey `zoom`; `pan`, `drag-box`, `open-graph`, `code-box`, `context-menu` and `look` still pass. Known limit (shortcut): the pane is a scroll area, so a drawing smaller than the pane keeps its top-left corner when zoomed instead of the point under the pointer; a canvas with free room on every side would fix it.
  - UI6b done 2026-12-11: a control box draws each branch's graph inside its own frame (without the branch's `in` box), side by side under the branch name, 2 levels deep; the layout's width and height cover the insides, so zoom stays right; a press inside acts on the control box; inner boxes have no `data-id`. `placeBoxes` now keeps a place's branches, so a dragged box keeps its insides. Journey `group-boxes` (a loop and an if/else); 116 unit tests pass. Left for later: branch names are the grammar's (`consequence`, `alternative`), and an inner box's inlet fed from outside its group has no cord drawn to it.
- [ ] UI7. Later: an OPX light theme after Cursor Light; an outline side panel listing every box.

Screenshot pairs: a script in the scratchpad opens the same folder in two apps. Cursor's release build refuses remote debugging, so its side is a screenshot taken by hand or the measured values in `CURSOR_UI.md`; OPX's side is sampled by pixel.
- OPX starts through the launch skill.
- Cursor starts with a throwaway profile (`--user-data-dir` in the scratchpad), so the user's own Cursor is not touched.
- The script saves 8 views side by side: editor with explorer, tabs, search, settings, command palette, context menu, notifications and terminal.

#### Track SY: engineering and systems graph (D29)
What a box shows: its name; a file box shows how many functions it holds; a function box shows its parameters as inlets and its results as outlets. Status marks (tests, git changes) come later.
- [ ] SY1. Workspace level, read-only: folders and files as group boxes; import cords between files; command "Show Workspace Graph" opens it in the Graph pane. *Check:* this repo's `src/vs/workbench/contrib/opaque/` draws; unit tests on a 3-file TypeScript and Python sample.
  - An import finds its file in three ways, in every language (Tree-sitter finds the imports, as it finds calls):
    1. Path rules kept as data in the language table: the module text with its separator (`.`, `::`, `/`) turned into a path, tried with the language's file endings and index names (`index`, `mod`, `__init__`), next to the file and from the workspace folders. Cords from these appear at once.
    2. A file with that name, when exactly one exists: the cord is dashed and its tooltip says it is a guess.
    3. The language's own extension, when one is installed: the definition at the import, as Go to Definition finds it (`getDefinitionsAtPosition`). It runs in the background for the files shown, at most 4 files at a time, and confirms or corrects the cords. It follows TypeScript path aliases, Python packages, Rust modules and Go packages exactly.
  - Large projects: the file list comes from the search service (`ISearchService.fileSearch`, which skips what `.gitignore` and `files.exclude` skip); a folder's files are read only when the folder is shown; reading runs in idle time in small batches (`runWhenWindowIdle`) and is kept per file until the file changes.
  - 2026-12-11: SY1a imports (`common/graph/imports.ts`), SY1b path rules and graph (`workspace.ts`), SY1c `WorkspaceGraphReader` and the command (also in the Explorer's folder menu); journey `workspace-graph`. Not ticked: drawing this repo's `contrib/opaque/` is not yet checked, and steps 2 and 3 (dashed guesses, the language's extension) are open.
  - 2026-12-11: purpose on boxes (`common/graph/purpose.ts`): a file box's tooltip is its first top comment (licence headers skipped), a folder box's is its README's first prose line. *Check:* `purpose.test.ts`, `workspace.test.ts`; not yet seen in the running app.
- [ ] SY2. File level: a file's functions as boxes with call cords (calls are already in the tables); double-click opens a function's graph; the breadcrumb reads workspace › folder › file › function. *Check:* by hand; unit tests.
- [ ] SY3. A coverage lever for imports and calls in every language, like `COVERAGE.md`. *Check:* the table is saved and its test passes.
- [ ] SY4. Steps graphs from GitHub Actions jobs and `needs`, Docker Compose services and `depends_on`, Makefile targets; read-only first, with the graph/code switch. *Check:* unit tests on one file of each kind.
- [x] SY5. Plan graph (user, 2026-12-10, after Warp's Blueprint): a Markdown plan the project already has (like `opaque/docs/PLAN.md`, or a plan Claude Code writes) drawn as a graph. Headings are group boxes; checklist items are boxes marked done or open; cords follow the order of the items and the ids an item names ("after UI3", "needs L0"). The graph/code switch shows the Markdown, as Blueprint's Definition view shows its YAML; read-only first. Read with VS Code's own Markdown lexer (`src/vs/base/common/marked`), no new parser. *Check:* `opaque/docs/PLAN.md` draws; unit tests on a 2-heading, 4-item sample.
  - Done 2026-12-11: `common/graph/plan.ts` reads a Markdown file through `marked.lexer`; the graph pane is read-only for Markdown (no box, port, cord or Tidy edits). A heading's group box holds only the items directly under it. Journey `plan-graph`: a 2-heading plan, and `PLAN.md` with 92 boxes, 44 marked done.

#### Verification skill (V1)
- [x] V1. A project skill, `opaque/.claude/skills/verify-opx/` (t_stack create-verification-skill), that starts the dev build and drives the graph view as a user does: open a function as a graph, add a code box, set ports, drag cords. Every later unit ends with one of its journeys.
  - A clean profile: the launcher gets `--source-user-data-dir` set to a seed folder the skill makes, so a run never reads or copies the user's own dev profile (`~/.vscode-oss-dev`), and every run starts the same. The seed's settings turn off first-run screens.
  - Clean-up with the launcher's own `cleanup.ps1 -RunDir`, which stops only the processes of that run, never by name.
  - Journeys wait for what the user would see (an element, a tab title), not fixed pauses; they share one TypeScript helper module.
  - Proof is the file on disk after saving, plus screenshots, kept in `.workers/verify/<run>/` after clean-up.
  - *Check:* one journey runs end to end and its proof is still there after clean-up.
  - Done 2026-12-09: journeys `open-graph` and `code-box` pass on fresh instances (4 runs); ports, cords and the look are mapped, with no journey yet. OPX runs as `OPX.exe`, which the launcher's clean-up does not stop, so `stop.ps1` stops this run's processes itself, found by their run folder.

#### Order
1. Done 2026-12-09: L1, L2 part 1, UI1 and the fixes from the ponytail review of that day's code.
2. V1, the verification skill.
3. L2 part 2, test first: one failing test per language family. Then UI2, then X1.
4. L0, L3, L4, L5, L6 and L7, one at a time. UI3 to UI6 run alongside.
5. SY1 to SY4 after track L.
6. (user, 2026-12-10) Next: a journey for the code box in Faust, Clarity, Agda and Roc; L0; the rest of L2; G1 to G4; UI3; AU1.

### Step 4.b: terminal (user, 2026-12-08)
- [x] A full-window terminal on one key, and several terminals side by side, built on VS Code's own terminal (it already has tabs, splits and terminals in the editor area) in a built-in extension `extensions/opaque-terminal`; no change to VS Code's files. Ideas from Warp's behaviour and a look at its binary's strings (user); nothing copied. Terminals open as editor tabs; Ctrl+Alt+T full window; Ctrl+Shift+D / Ctrl+Shift+E split; layouts in `.opaque/terminals.json`; send text to all terminals; long-command alerts. *Check:* by hand in the dev build (2026-12-08: full window and restore, both splits, a 3-pane layout with `cwd` and commands, send to 6 terminals).
  - 2026-12-10: journey `terminals` opens four PowerShell terminals in a 2 by 2 grid (Warp's split panes). VS Code's extension build does not list `opaque-terminal`, so a fresh checkout has no `dist/` until `node extensions/opaque-terminal/esbuild.mts` runs.
- [x] Build `opaque-terminal` with the other built-in extensions, so a fresh checkout and a release include it. Done 2026-12-11 (user allowed one upstream line): `build/lib/extensions.ts` lists its `esbuild.mts` with the extensions' esbuilt media, so `build-fast` and `compile-extension-media` write `dist/`; a release already bundles every extension that has an `esbuild.mts`.

### Step 6: later
- [ ] Hand-placed box positions in a hidden file (D12).
- [ ] Changing the order by dragging a box's number (D11).
- [ ] An audio engine (notes in `opaque/docs/`).
- [ ] A visual engine, with TouchDesigner as the reference.
- [ ] OPX server for remote work (user, 2026-12-10), with the first OPX release. SSH, WSL and Dev Containers run a server on the other machine that must match the OPX release exactly, and `open-remote-ssh` downloads VSCodium's by default. Build the Linux server (x64 and arm64) with VS Code's existing build tasks, put it next to each release at a public address (the repo is private until 1.0), and point `open-remote-ssh` at it through OPX's default settings. Then recommend `open-remote-ssh`, `open-remote-wsl` and a Dev Containers extension like X1. *Check:* connect to a Linux machine over SSH and to WSL, and open a file as a graph there.
