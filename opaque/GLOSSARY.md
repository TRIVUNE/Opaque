# Glossary

The words this project uses for the graph view and the terminals. One meaning each.

- **Box:** one statement, one call or one function value, drawn as a rectangle. Box 0 holds the inputs of its graph.
- **Cord:** a line from the box that writes a name (its outlet) to the box that reads it (its inlet).
- **Graph:** the boxes and cords of one piece of code.
- **Function graph:** the graph of one function. The cursor's function is the one drawn. Level 3.
- **Script graph:** the graph of a file's top-level statements, drawn when the cursor is outside every function or the file has none (ADR 0002). It has box 0 with no parameters.
- **File graph:** a file's functions as boxes with call cords, and its imports. Level 2.
- **Repository graph:** a workspace's folders and files as boxes, with import cords. Level 1.
- **Level:** repository, file or function (ADR 0001). Each level is its own editor input.
- **Reader:** the code that turns a Tree-sitter syntax tree into a graph, the same for every language. A language gets a table entry only where its grammar needs one.
- **Coverage table:** `opaque/docs/research/COVERAGE.md`, one row per language, one cell per feature the reader should read.
- **Gap:** a coverage cell that stays MISSING, with its reason written in `expected.json` and printed under Known gaps.

## Products

- **Opaque:** the editor: our VS Code with the graph view and the Multiplexer. Command `opaque`.
- **OPX:** the coding agent: our version of OpenCode, in any terminal. Command `opx`. Before 2026-12-17 "OPX" meant the editor, so older notes, plans and decisions use it that way.

## Terminals

- **Multiplexer:** the mode of the window where the terminals are in the middle and the text editor is below. Not a separate window (ADR 0010).
- **Switch:** the `Code | Multiplexer` control in the title bar. It swaps the terminals and the text editor.
- **Terminal:** one shell or program, in VS Code's terminal, kept running by hc.
- **Pane:** the place on screen where one terminal shows.
- **Group:** the panes seen together. It has a name and is listed in the Terminals view.
- **hc:** the program (herdr-core) that keeps terminals running while Opaque is closed.
