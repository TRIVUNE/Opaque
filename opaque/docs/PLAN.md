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
| D15 | Where | A built-in extension `extensions/opaque-graph`; the graph opens in a web view beside the text editor, follows the cursor's function, and selection follows both ways (line ↔ box). |
| D16 | Small fork diff | VS Code's own files change only for: product name and icons (`product.json`), Open VSX as the gallery, no Microsoft telemetry, default layout and start screen. Every change outside `extensions/opaque-*` is listed in `OPAQUE_CHANGES.md`. |
| D17 | Upstream | Remote `upstream` = microsoft/vscode; new releases come in by merge only. |
| D18 | Licences | No Microsoft branding, Marketplace or telemetry. Only permissive code (MIT, BSD, Apache) enters the repo. |

## Order
### Step 1: set up
- [x] Node.js 24.22.3 (from `.nvmrc`), pnpm through corepack (`corepack enable pnpm`; `scripts\code.bat` needs `pnpm.cmd`), Visual Studio's Spectre-mitigated libraries, `pnpm install`. *Check:* `node --version`; the dev build starts (`scripts\code.bat`). Done 2026-12-08.
- [x] `.workers/` ignored through `.git/info/exclude` (no change to VS Code's `.gitignore`).

### Step 2: identity
- [ ] `product.json` and icons: name Opaque, its own data folder, Open VSX, no Microsoft telemetry. *Check:* the
      window says Opaque and installs an extension from Open VSX.
- [ ] `OPAQUE_CHANGES.md` lists every change outside `extensions/opaque-*`. *Check:* `git diff upstream-tag --stat`
      outside `extensions/` shows only listed files.

### Step 3: the graph view, read-only (every language, D14)
- [ ] `extensions/opaque-graph` skeleton: a command and an editor-title button "Open Graph View" for any file; a
      web view opens beside the editor. *Check:* the dev build opens an empty graph view.
- [ ] Generic reader on Tree-sitter: one function → a graph (boxes, ports, cords, order numbers) for calls,
      variables, parameters and returns (D4–D6, D11), with tables for 6 very different languages whose grammars
      VS Code already ships: TypeScript, Python, C++, Rust, Go, Java. *Check:* unit tests compare the same small
      program in all 6 languages with the same expected graph.
- [ ] Node-name rules for languages without a table, and the outline/call-hierarchy fallback for languages
      without a grammar (D14). *Check:* a file in a ninth language opens as a graph.
- [ ] Automatic layout and drawing (D12). *Check:* a 10-box test function draws without overlaps.
- [ ] Follow the cursor's function; selection follows both ways (D15). *Check:* by hand in the dev build.
- [ ] Double-click a call box opens the called function's source (VS Code's go to definition). *Check:* by hand.

### Step 4: the full reader
- [ ] `if`, `switch`, loops, `try` as boxes with inner graphs (D7); breadcrumb (D3).
- [ ] Early exits (D8), changes through properties (D9), functions as values (D10), several outlets (D5).
- *Check:* unit tests per rule; a real project's functions all open without an error.

### Step 5: editing in the graph
- [ ] Connect and disconnect cords; add a box (completion from the workspace's functions); delete a box (D13).
- [ ] Every graph edit is one undo step in the text editor. *Check:* tests compare text before and after each
      edit; formatting and comments stay unchanged.

### Step 6: later
- [ ] Hand-placed box positions in a hidden file (D12).
- [ ] Tables for more languages (Bash, Lua, Haskell next); grammars downloaded on first use (D14).
- [ ] Changing the order by dragging a box's number (D11).
- [ ] An audio engine (notes in `opaque/docs/`).
- [ ] A visual engine, with TouchDesigner as the reference.
