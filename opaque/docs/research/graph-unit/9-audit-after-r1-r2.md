# 9. Readability audit after R1 and R2

Date 2026-12-15. Same 13 pieces, same method and same scripts as `7-readability-audit.md`, run in a real OPX dev window (Playwright over CDP) on the `out/` build that holds R1 (a box shows its line up to 72 characters, the full line as hover text) and R2 (a call box shows the call as written). Screenshots and raw DOM data: `.workers/audit-after/<name>.png|json` (first audit: `.workers/audit/`, untouched). Scripts: copies of `audit-one.js` and `audit-calc.cjs` with extra measurements, kept in the session scratchpad. No source file, no other report was changed.

## What is measured and what is only seen
- Measured from the DOM, as in audit 7: boxes, cords, zoom, overlaps, cords through boxes (upper bound, straight segments only), cut labels (any box text with "…", also cut port labels), upward cords, busiest outlet, longest cord (graph units).
- New, measured: leaf boxes whose label is longer than 40 characters ("long"; a box with "…" counts as long because R1 cuts at 72). Widest leaf box in px. Graph width = left edge of the leftmost box to the right edge of the rightmost box, in screen px. Pane width = the graph editor element: 673 px in every run. "Fits" = every box lies inside the pane width at the first view (zoom as opened). Audit 7 was recomputed for these new columns from its saved JSON (same window size assumed; the pane width of audit 7 was not saved, so its "fits" is judged against 673 px).
- Seen only: everything on the screenshots (call boxes read as calls, no boxes running into each other, floating cord labels). The hover text was read from the DOM `<title>` of each box; no tooltip popup was seen on screen.
- Caveat: the source files changed after audit 7 (uncommitted edits in `functionGraph.ts`, `tree.ts` and others, and the pieces are measured at the current lines). Box and cord counts differ for `readStatements` (88 to 92 boxes), `readDeclaredTypes` (7 to 11) and `showPortHover` is unchanged. Part of the differences in counts and cords through boxes comes from that, not from R1 and R2.
- Line chosen inside each piece: layout.ts 385, functionGraph.ts 130, mismatch.ts 36, types.ts 36, graphEditor.ts 1270, workspace.ts 196, tree.ts 10, arrays.ts 75, strings.ts 245, textModel.ts 1112, patch-dmg.py 66, test.sh 5, update-vscode.ts 193. (Audit 7 did not record its lines.)

## Side by side (first audit -> second audit)

| Piece | Boxes | Cut labels | Long (>40) | Overlaps | Cords through a box | Zoom at first view | Graph width px (pane 673) | Widest leaf box px | Fits pane |
|---|---|---|---|---|---|---|---|---|---|
| layoutGraph | 85 -> 85 | 30 -> 22 | 29 -> 48 | 0 -> 0 | ~13 -> ~16 | 75 -> 75 % | 657 -> 704 | 302 -> 408 | yes -> no |
| readStatements | 88 -> 92 | 15 -> 16 | 12 -> 32 | 0 -> 0 | ~58 -> ~63 | 75 -> 75 % | 1104 -> 1145 | 282 -> 407 | no -> no |
| markMismatchedCords | 16 -> 16 | 3 -> 0 | 2 -> 2 | 0 -> 0 | ~2 -> ~2 | 75 -> 75 % | 650 -> 643 | 240 -> 330 | yes -> yes |
| readDeclaredTypes | 7 -> 11 | 2 -> 0 | 0 -> 5 | 0 -> 0 | 0 -> 0 | 90 -> 76 % | 630 -> 635 | 213 -> 364 | yes -> yes |
| _showPortHover | 34 -> 34 | 6 -> 9 | 7 -> 17 | 0 -> 0 | 0 -> 0 | 75 -> 75 % | 664 -> 640 | 465 -> 407 | yes -> yes |
| workspaceGraph | 6 -> 6 | 0 -> 0 | 0 -> 1 | 0 -> 0 | 0 -> 0 | 100 -> 100 % | 180 -> 327 | 166 -> 327 | yes -> yes |
| collectStatements | 10 -> 10 | 4 -> 6 | 4 -> 5 | 0 -> 0 | 0 -> 0 | 75 -> 75 % | 755 -> 460 | 755 -> 403 | no -> yes |
| binarySearch | 3 -> 3 | 0 -> 0 | 0 -> 1 | 0 -> 0 | 0 -> 0 | 100 -> 100 % | 243 -> 446 | 243 -> 446 | yes -> yes |
| createRegExp | 20 -> 20 | 6 -> 0 | 2 -> 2 | 0 -> 0 | ~1 -> ~1 | 75 -> 75 % | 649 -> 579 | 272 -> 356 | yes -> yes |
| validateRange | 30 -> 30 | 17 -> 15 | 10 -> 17 | 0 -> 0 | ~7 -> ~4 | 75 -> 75 % | 1043 -> 1036 | 281 -> 444 | no -> no |
| patch-dmg.py top level | 12 -> 12 | 0 -> 0 | 0 -> 2 | 0 -> 0 | 0 -> 0 | 91 -> 75 % | 630 -> 819 | 139 -> 303 | yes -> no |
| test.sh top level | 27 -> 27 | 6 -> 3 | 3 -> 7 | 0 -> 0 | ~3 -> ~2 | 75 -> 75 % | 580 -> 898 | 241 -> 404 | yes -> no |
| update-vscode.ts top level | 9 -> 9 | 2 -> 0 | 2 -> 2 | 0 -> 0 | 0 -> ~1 | 85 -> 83 % | 632 -> 633 | 272 -> 399 | yes -> yes |

Other columns, second audit (first audit in brackets where it is in audit 7): upward cords 0 everywhere (0). Busiest outlet: layoutGraph 7 (7), readStatements 11 (10), markMismatchedCords 3 (3), readDeclaredTypes 3 (3), _showPortHover 11 (11), workspaceGraph 2 (2), collectStatements 4 (4), binarySearch 2 (2), createRegExp 5 (5), validateRange 3 (3), patch-dmg.py 0 (0), test.sh 2 (2), update-vscode.ts 1 (1). Longest cord in graph units: layoutGraph 5133 (4253), readStatements 3953 (3973), markMismatchedCords 1480 (1319), readDeclaredTypes 1303 (436), _showPortHover 2669 (1940), workspaceGraph 263 (249), collectStatements 1076 (754), binarySearch 557 (477), createRegExp 1981 (1898), validateRange 2740 (2482), patch-dmg.py 0, test.sh 1577 (1159), update-vscode.ts 153 (113).

"Fits pane" for audit 7 is derived (graph width <= 673); readStatements (1104) and validateRange (1043) were wider than the pane then and are now. collectStatements was "no" in audit 7 only because its one box was a 755 px container header; its boxes are now cut to 72 characters (403 px).

## Pieces (second audit)

**layoutGraph.** Cut labels fall 30 -> 22 and long labels rise 29 -> 48: the lambdas and statements that were cut near 40 characters now show up to 72. The graph grew from 657 to 704 px and now leaves the 673 px pane on the right (the widest box is 408 px). Still taller than the pane at 75 %. The longest cord grew to 5133 units (a source change could contribute).

**readStatements.** Seen: call boxes now read as written (`portLineComment(statement)`, `bindingForm(statement, table)`, `controlNode(statement, table)`, `orderComponents(calls, functions)`, `parsePortLine(comment.text)`), where audit 7 showed callee names only. 32 long labels (12 before); 16 cut (10 leaf boxes, the rest port labels). Graph 1145 px wide in a 673 px pane: the row of call boxes runs out of the pane on the right (seen: `const funct...`, `state...` cut by the pane edge). Cords through boxes ~63 (an upper bound; audit 7 ~58). Cords still run behind middle boxes; cord labels `calls`, `control`, `freeFunctionResults` still float below boxes (seen).

**markMismatchedCords.** Cut labels 3 -> 0; all lines fit in 72 characters. Width unchanged (643 px, fits). Longest cord 1480 (1319).

**readDeclaredTypes.** 11 boxes and 13 cords against 7 and 6 (the function was changed since audit 7, so the pieces are not equal). Zoom 90 -> 76 % because the widest box is now 364 px. Still fits.

**_showPortHover.** Cut labels 6 -> 9 and long labels 7 -> 17: more of the long `localize(...)` calls reach the 72 character limit and are cut there. Fits (640 px). Busiest outlet still 11.

**workspaceGraph, binarySearch.** Fully readable at 100 %. The boxes are wider (327 and 446 px) because the full line is shown (`binarySearch2(array.length, i => comparator(array[i], key))` style lines), and they fit.

**collectStatements.** Cut labels 4 -> 6 but the 755 px box is gone: the graph is 460 px wide (was 755) and now fits. Longest cord 754 -> 1076.

**createRegExp.** Cut labels 6 -> 0 and no overlap; 579 px, fits. One cord (`options`) still crosses a box and the longest cord is 1981 units.

**validateRange.** Seen: the `if (...)` containers now show their whole condition when it fits (`if (validationType === StringOffsetValidationType.SurrogatePairs) {` is cut at 72), the two `this._validatePosition(_range.startLineNumber, ...)` boxes read as calls but are cut at `Stri...` and `StringOf...` (the cut text still carries the argument that matters; the DOM `<title>` holds the full call). 15 cut labels (17 before), 17 long (10 before). Graph is 1036 px wide in a 673 px pane (1043 before): the right half (column of `const startColumn`, `endLineNumber`, the right branch) is outside the first view and needs the horizontal scrollbar. Cords through boxes ~4 (7).

**patch-dmg.py top level.** Still no cords. Boxes are wider (widest 303 px), and the graph grew from 630 to 819 px, so zoom drops 91 -> 75 % and the right side leaves the pane. 0 cut labels.

**test.sh top level.** Seen: command boxes now show their arguments (`node -p "require('./product.json').nameLong"`, `cat .build/electron/version`, `test -d node_modules`, `cd $ROOT`) where audit 7 showed `node`, `cat`, `cd`, `test` only; two `node -p ...` commands are now different boxes. Cut labels 6 -> 3. Graph width 580 -> 898 px, so the first view no longer fits (the `else_clause` branch beside the `if [[ "$OSTYPE" == "darwin"* ]]` branch is clipped at the right; seen).

**update-vscode.ts top level.** Cut labels 2 -> 0, 633 px, fits at 83 %. One cord (`main(...)` still not connected to its declaration, as before).

## Hand checks on screenshots (readStatements, validateRange, test.sh)
- Call boxes read as calls: yes in all three. Seen: `portLineComment(statement)`, `bindingForm(statement, table)`, `parsePortLine(comment.text)`, `collectPropertyWriteInlets(statement, table)`, `this._validatePosition(...)`, `node -p "require('./product.json').nameLong"`, `cat .build/electron/version`. The DOM box text of readStatements contains, for example, `this._buffer.getLineCharCode(startLineNumber, startColumn - 2)`.
- Hover text of a cut label: present. Each box with a cut label has a `<title>` child with the whole line (readStatements 49 titles, validateRange 10, test.sh 2). Examples read from the DOM: validateRange `this._validatePosition(_range.startLineNumber, _range.startColumn, StringOffsetValidationType.Relaxed)`; test.sh `INSTALLED_ELECTRON_VERSION=$(cat .build/electron/version 2>/dev/null || true)` and the whole `if [[ -n "${VSCODE_FORCE_PRELAUNCH:-}" ... ]]; then`. The title of the `for` container in readStatements ends with a carriage return (`...queue.shift()) {\r`), a small flaw of the CRLF source. The 15 cut labels of validateRange are 10 title boxes plus port labels and container headers.
- Boxes overlapping or running into each other: none measured (0 pairs in all 13), none seen in the three screenshots. Boxes of one row sit close together in readStatements (about 10 px between `portLineComment(statement)` and `bindingForm(statement, table)`), but do not touch.

## What improved
- Cut labels: total over the 13 pieces 91 -> 71 in the "…" count (layoutGraph 30 -> 22, createRegExp 6 -> 0, validateRange 17 -> 15, test.sh 6 -> 3, markMismatchedCords 3 -> 0, update-vscode.ts 2 -> 0, readDeclaredTypes 2 -> 0). Increases: _showPortHover 6 -> 9, collectStatements 4 -> 6, readStatements 15 -> 16 (in part from changes of the source).
- Reading a call: call boxes show the arguments, shell commands show their arguments (measured in the DOM text, seen in the screenshots). This removes audit 7 failure 5 for call boxes and shell commands.
- Overlaps stay at 0 in all pieces; upward cords stay at 0.
- A full line is always available as hover text for a cut box (DOM title).
- Smaller graphs: collectStatements 755 -> 460 px; markMismatchedCords, createRegExp and _showPortHover are slightly narrower.

## What got worse
- Wider boxes push graphs out of the pane. Three pieces that fitted in the 673 px pane no longer do: layoutGraph (657 -> 704), patch-dmg.py (630 -> 819), test.sh (580 -> 898). readStatements (1145) and validateRange (1036) were already out and are a little wider or equal. 5 of 13 first views have boxes outside the pane (audit 7: 3 of 13 by the same measure, one of them only because of a single 755 px box).
- Zoom at first view falls where the width grows: patch-dmg.py 91 -> 75 %, readDeclaredTypes 90 -> 76 %. No piece with more than 16 boxes reaches more than 75 % (as before).
- Long labels rise in every piece with long lines (total 71 -> 141 leaf boxes longer than 40 characters, i.e. more text per box); the widest leaf box per piece is 303 to 446 px in the second audit against 139 to 755 before.
- Cords through boxes in the big graphs stay about the same or rise (~16, ~63) because boxes are wider and sit closer in the horizontal direction; the number is an upper bound.
- Longest cords grew in 11 of 13 pieces (layoutGraph 4253 -> 5133, readDeclaredTypes 436 -> 1303 with a changed source).
- Cut labels still cut the part that matters in validateRange (`..., StringOffsetValidationType.Relaxed)` and the `if` conditions at 72 characters) and rise in _showPortHover and collectStatements.

## The 5 most common reading failures now
1. **The first view does not fit the pane, now for more pieces and with wider boxes.** Seen and measured in layoutGraph, readStatements, validateRange, test.sh, patch-dmg.py (5 of 13 with boxes outside the pane; audit 7 counted the rest at 75 % too). The horizontal scrollbar is needed to see the right branch (`else_clause`, the second column of statements).
2. **Long cords cross the page and run through boxes.** Measured: readStatements ~63, layoutGraph ~16, validateRange ~4, test.sh ~2, markMismatchedCords ~2; longest cords 1500 to 5100 units. Unchanged by R1 and R2.
3. **Labels still cut at 72 characters, in 6 pieces (71 cut labels, port labels included).** The remaining cuts are long calls with nested arguments and `if` conditions (validateRange, layoutGraph, _showPortHover, readStatements). The full text appears only after a hover.
4. **Order of events is not readable.** Seen in layoutGraph, readStatements, validateRange, test.sh, patch-dmg.py (0 cords), update-vscode.ts (1 cord). Only the step numbers show order.
5. **Cord labels float and fan-outs are one bundle.** Seen: `calls`, `control`, `freeFunctionResults` under boxes in readStatements; busiest outlets 11 in readStatements and _showPortHover. A value that changes (assignment to an existing variable) still looks like a read.

(Failure "A box does not say what it does" of audit 7 drops out of the top five: calls and commands are now readable. Lambdas and a call to a function whose body is elsewhere, such as `binarySearch2`, `patch_dmg_icon`, `main`, remain unexplained by the picture.)
