# 0002: A file's top-level statements are drawn as a script graph

Status: accepted (2026-12-15), from a grill with the user.

## The problem

The reader draws only functions. `buildGraph` returns nothing when a file has no function, and the pane says "No function at the cursor." So a script (Python, shell, Batch or CMake without functions), the module-level code of any file, and flat languages (Forth, WebAssembly text) show nothing at function level. At file level they show only their imports (`fileGraph.ts`). Not every program is written in functions (user, 2026-12-15).

## Decisions

1. **One generic rule, no table rule per language.** When the cursor is outside every function, or the file has none, function level draws the file's top-level statements as one graph, called the script graph. It has box 0 with no parameters, then one box per statement, with the same cords, control boxes and function boxes as a function graph.
2. **The cursor decides.** Inside a function: that function's graph, as today. Outside every function: the script graph. Nothing changes for code inside functions.
3. **Read-only first.** The script graph cannot be edited until the edit code is checked against a graph that has no function node. Then edits are turned on.
4. **Flat languages.** Forth, WebAssembly text and Batch are read with the same generic rule and shown only if they pass the coverage table. Where the result is nonsense, the language stays "No graph". A wrong graph is worse than none.
5. **Order.** This comes before unit D4 (the hard gaps) and before unit F (language-server types).

## What the code does today (from a read-only trace, 2026-12-15)

- `reader/functionGraph.ts`: `buildGraph` returns `undefined` with no function. `buildFunctionGraph` and `readSignature` assume a function node: its body, parameter list, receiver, start index and name.
- `reader/tree.ts`: `collectStatements` and `headerlessStatements` can read statements from any node. `readStatements` is generic.
- `browser/graph/graphEditor.ts`: a graph that is undefined shows `opaqueGraph.noFunction`.
- `fileGraph.ts` skips every node that is not a function or a holder.
- The edit code finds boxes by function node. It was not read in this trace.

## Open for the build

- Box 0 has no parameters. A name that a nested function reads from the top level must still become an inlet of its box.
- The root is not a block in every grammar (Python's `module`, shell's `program`).
- The name and breadcrumb of a script graph: the file's name.
- Edits on the script graph (decision 3).
