# 7. Readability audit of OPX graphs of real code

Date 2026-12-15. A real OPX dev window (Playwright over CDP) opened each piece, put the cursor inside the function (or at top level for scripts), toggled Graph View and waited 4.5 s. Screenshots: `.workers/audit/<name>.png` (raw DOM data: `<name>.json`). Scripts: `.workers/b2-harness/audit-one.js`, `audit-calc.cjs`. No source file was changed.

## How the numbers were made (what is measured, what is approximate)
- Boxes, cords, zoom: counted from the DOM (`g.box`, `path.cord`, zoom % text). Measured.
- Overlap: pairs of box rectangles that intersect, where neither box lies fully inside the other (loop and if boxes contain their children by design, so nesting is not counted). Rectangles come from `getBoundingClientRect` and include the number label to the left of a box. Measured, approximate at the edges.
- Cord crossing a box: the cord's path (read from its `d` attribute, straight segments only, curves ignored) is mapped into screen space and tested against every box that is not its source or target and not a container. Cords without `data-from/data-to` (stubs, cords from container ports) cannot be excluded, so this number is an upper bound. Marked "~".
- Cut labels: boxes whose text contains "…". This also counts cut port labels (for example `g…`). Measured.
- Upward cords: last point of the path above the first. Measured.
- Longest cord: sum of horizontal and vertical segment lengths in graph units (not pixels). Measured.
- Busiest outlet: most cords leaving one point (same start coordinate). Measured.
- "Seen" below means judged from the screenshot only.

## Table

| Piece | Boxes | Cords | Zoom | Overlaps | Cords through a box | Cut labels | Upward cords | Busiest outlet | Longest cord |
|---|---|---|---|---|---|---|---|---|---|
| layoutGraph | 85 | 111 | 75 % | 0 | ~13 | 30 | 0 | 7 | 4253 |
| readStatements | 88 | 100 | 75 % | 0 | ~58 | 15 | 0 | 10 | 3973 |
| markMismatchedCords | 16 | 20 | 75 % | 0 | ~2 | 3 | 0 | 3 | 1319 |
| readDeclaredTypes | 7 | 6 | 90 % | 0 | 0 | 2 | 0 | 3 | 436 |
| _showPortHover | 34 | 58 | 75 % | 0 | 0 | 6 | 0 | 11 | 1940 |
| workspaceGraph | 6 | 7 | 100 % | 0 | 0 | 0 | 0 | 2 | 249 |
| collectStatements | 10 | 14 | 75 % | 0 | 0 | 4 | 0 | 4 | 754 |
| binarySearch (arrays.ts) | 3 | 5 | 100 % | 0 | 0 | 0 | 0 | 2 | 477 |
| createRegExp (strings.ts, 32 lines) | 20 | 16 | 75 % | 0 | ~1 | 6 | 0 | 5 | 1898 |
| validateRange (textModel.ts, 52 lines) | 30 | 27 | 75 % | 0 | ~7 | 17 | 0 | 3 | 2482 |
| patch-dmg.py top level | 12 | 0 | 91 % | 0 | 0 | 0 | 0 | 0 | 0 |
| scripts/test.sh top level | 27 | 13 | 75 % | 0 | ~3 | 6 | 0 | 2 | 1159 |
| update-vscode.ts top level | 9 | 1 | 85 % | 0 | 0 | 2 | 0 | 1 | 113 |

Chosen pieces: strings.ts `createRegExp` (lines 241-272), textModel.ts `validateRange` (1110-1161), Python `build/darwin/patch-dmg.py` (cursor line 66, the `if __name__` block; the only tracked .py under build/ or scripts/), update-vscode.ts cursor on line 193 (the `if (import.meta.main)` block). `binarySearch` is a 3-line wrapper in the current source, so its graph is tiny.

## Pieces

**layoutGraph (85 boxes, 111 cords).** Seen: the graph is taller than the pane at the opening zoom (75 %), with a vertical scrollbar and clipped right edge, so about a fifth of it is visible. Long grey cords sweep down across the page (the 4253-unit cord is `lanePoints`, created near the top and used near the bottom). Many boxes are arrow functions shown as sorted lambdas (`(a, b) => a.id - b.id`) with a number but no hint of when they run. A reader cannot tell the order things happen (only small step numbers), where `rows`/`routes` are changed, or what a lambda box does until it is passed somewhere.

**readStatements (88 boxes, 100 cords).** Seen: a large `for` container whose children are one row of call boxes with unrelated names (`portLineComment`, `bindingForm`, `controlNode`); cords from the `in` box fan out to the right beyond the pane. The ~58 crossings are an upper bound (many cords come from the container's own ports), but the screenshot shows several cords passing straight behind boxes in the middle rows. Cord labels (`calls`, `portLine`) float in empty space. Cannot tell: which call happens first inside the loop, which branch of the nested `if` runs, what a call returns.

**markMismatchedCords (16 / 20).** Moderately readable; one cord (`graph`) runs the whole height (1319). Cut labels are mostly long lambdas. A reader cannot tell why the function exists or what "mismatch" means from the picture.

**readDeclaredTypes (7 / 6).** Small and clear at 90 %. Two cut labels. Reader cannot tell what the `Record` returned holds.

**_showPortHover (34 / 58).** Fewer boxes but more cords than boxes: one outlet (a `localize(...)` result or the event) feeds 11 cords, so the fan-out fans across the page. Reader cannot tell which hover text is shown for which case.

**workspaceGraph (6 / 7), collectStatements (10 / 14).** Both readable at once (workspaceGraph at 100 %). collectStatements has 4 cut labels and a cord of 754 from `body` to the last box. Reader cannot see the loop condition or that it is a queue.

**binarySearch (3 / 5).** Fully readable. The picture hides that `binarySearch2` is another function and what it does; the lambda box `i => comparator(array[i], key)` shows code but its role (passed as a callback) is only visible from the cord into `binarySearch2`. Two cords cross each other near the bottom.

**createRegExp (20 / 16).** Readable in parts; 6 cut labels, one cord (`options`, 1898) runs from the top to the box 8 and crosses another box. `if` containers hide that they return early. Reader cannot tell which path ends the function.

**validateRange (30 / 27).** Seen: container boxes for the nested `if`s with a small orange `return` tag, cords from the `in` box drawn behind containers, 17 cut labels (the `if (...)` headlines are all truncated, the condition text the reader needs is cut). Reader cannot tell which condition leads to which return, because the cut text is exactly the condition.

**patch-dmg.py top level (12 / 0).** Seen: the five `import` boxes sit in a row with no cord; `if __name__ == "__main__"` is a container with `import sys`, a nested `if` and `patch_dmg_icon(...)`. No cords at all, so the only order information is the numbers 1-5 and the left-to-right position. The `def patch_dmg_icon` body (which holds most of the file) is not part of this graph, and neither is `sys.argv` flowing into the call.

**scripts/test.sh top level (27 / 13).** Seen: command boxes show only the command name (`node`, `cat`, `cd`, `test`, `pnpm`) and drop the arguments, so `node -p ...` and `node ...` look identical. Containers for `if [[ ... ]]` have cut headers, and cords run past the boxes (right edge, bottom). Reader cannot tell what each command does or what variable it sets, apart from assignment boxes such as `CODE=...`.

**update-vscode.ts top level (9 / 1).** Seen: one cord only; the function declarations at the top level become boxes with no body, and the `main(...)` call at the bottom is not connected to them. Reader cannot tell that `main` is defined above and what it does.

## The 5 most common reading failures

1. **The first view does not fit the pane and long cords leave it.** Seen in layoutGraph, readStatements, validateRange, test.sh, markMismatchedCords, createRegExp (all open at 75 % with scrollbars; longest cords 1900-4250 graph units). A reader sees part of the function and cannot follow a cord to its end. Zoom was never above 75 % for a graph of more than 16 boxes.
2. **Labels cut with "…", often the part that matters.** Measured in 11 of 13 pieces (30 in layoutGraph, 17 in validateRange, 15 in readStatements, 6 each in _showPortHover, createRegExp and test.sh). The cut falls on `if` conditions and lambda bodies.
3. **Order of events is not readable.** Seen in layoutGraph, readStatements, validateRange, test.sh, patch-dmg.py, update-vscode.ts. Cords show data, not time; only small step numbers give order, and scripts with zero or one cord (patch-dmg.py: 0 cords, update-vscode.ts: 1) show nothing else.
4. **Cords run behind or through boxes and long cords cross the whole page.** Measured (upper bound) in readStatements (~58), layoutGraph (~13), validateRange (~7), test.sh (~3), markMismatchedCords (~2), createRegExp (~1); seen in the screenshots for the first four. No cord runs upward, and no boxes overlap each other, so the layout rules hold; the failure is cords taking the straight path through occupied rows.
5. **A box does not say what it does or where a value changes.** Seen in all pieces with lambdas or commands: lambda boxes (layoutGraph, binarySearch), call boxes with only the callee name (readStatements), shell commands without arguments (test.sh), a call to a function whose body is elsewhere (binarySearch2, patch_dmg_icon, main). Assignments to existing variables (rows, routes, top) are not visibly different from reads.

Also noted (not in the top five): outlets with many cords (11 in _showPortHover, 10 in readStatements) fan out into a bundle where single cords cannot be followed.
