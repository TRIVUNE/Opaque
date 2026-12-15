# 10. Readability audit after R3, with a corrected metric

Date 2026-12-15. Same 13 pieces, same method as `9-audit-after-r1-r2.md`, run in a real OPX dev window (Playwright over CDP) on the `out/` build that holds R3 (a cord is also drawn as two short stubs when its two rows are more than 450 units apart). Raw data and screenshots: `.workers/audit-r3/` (previous run: `.workers/audit-after/`, untouched). No source file and no other report was changed.

## The correction, stated plainly
**Audits 7 and 9 counted hidden cords.** A cord whose class contains `stubbed` or `type-only` is not drawn until its box is lit. The earlier counts of "cords through a box" and "longest cord" included those cords, so they were too high, and R3 (which turns more long cords into stubs) could not show its effect in them. In this report every length and crossing figure uses only visible cords (class without `stubbed` and `type-only`). The previous state (the `audit-after` JSON files) was recomputed with the same rules, so "previous" below is NOT the number printed in audit 9.

## What is measured and what is only seen
Measured from the DOM, same rules for both states:
- Cords: total, visible, hidden stubs (class `stubbed`; no `type-only` cord occurred).
- Tallest visible cord: each cubic Bezier of the `d` path sampled at 40 points per segment; height = max y minus min y, times the zoom (screen px). "Over 600 px" counts visible cords whose sampled extent is taller than 600 px.
- Crossing: a visible cord counts once if a sampled point lies inside a box rectangle (shrunk by 2 units) other than the boxes at its two ends (a box is "at an end" when the cord's first or last point is within 3 units of it) and other than a box that contains the whole cord. Box rectangles come from the DOM (`g.box`), mapped to graph units with the zoom and the offset of the cord paths.
- Overlaps of boxes (not nested): 0 in all pieces, before and now.
- Cut labels: boxes whose text contains `…` (the audit 9 rule, comparable with before) and, for now only, `<text class=label>` elements ending in `…` (in brackets in the table note below).
- Fits: graph width <= 658 px and height <= 587 px (the pane without scrollbars; the pane is 673 x 602 px). For the new run the real scrollbars of `.opaque-graph-editor` were also read (scrollWidth > clientWidth).
Seen only: the screenshots of readStatements and validateRange (cords running behind boxes, floating cord labels, the right half outside the first view).

Caveats:
- The source changed since audit 9 (R3 edited `layout.ts`, and the file lines moved). The cursor lines of audit 9 were kept, except `layoutGraph`: line 385 now falls in another function (19 boxes), so line 400, inside `layoutGraph`, was used (now 92 boxes, before 85, `layoutGraph` itself grew with R3). `test.sh` was opened at line 4 (line 5 is inside the function `realpath()` and the graph would not open); the graph is the same top-level graph (27 boxes, 13 cords). A screenshot of `test.sh` could not be taken (Playwright and CDP screenshots hung with that graph open); its numbers come from the DOM.
- Crossing counts are an estimate: boxes next to a cord's end are excluded, so a cord that runs through a neighbour of its own end box is not counted. The old audit 9 figure "~63" for readStatements was an upper bound on straight segments and is not comparable with these.
- Graph units: the zoom is 75 % in most pieces, so 600 px is 800 units.

## Side by side (previous recomputed -> now)

| Piece | Cords total (vis / hidden) | Visible cords over 600 px | Tallest visible cord px | Visible cords crossing a box | Hidden stubs | Fits the pane (width x height px) |
|---|---|---|---|---|---|---|
| layoutGraph | 111 (75/36) -> 121 (70/51) | 1 -> 1 | 776 -> 714 | 3 -> 3 | 36 -> 51 | no (704x3984) -> no (693x4239, h and v scrollbar) |
| readStatements | 106 (76/30) -> 106 (70/36) | 5 -> 3 | 1047 -> 714 | 32 -> 28 | 30 -> 36 | no (1145x2702) -> no (same, h and v scrollbar) |
| markMismatchedCords | 20 (19/1) -> 20 (13/7) | 0 -> 0 | 596 -> 279 | 0 -> 1 | 1 -> 7 | no (643x772) -> no (595x772, v scrollbar) |
| readDeclaredTypes | 13 (10/3) -> 13 (10/3) | 0 -> 0 | 108 -> 107 | 0 -> 0 | 3 -> 3 | yes -> yes (635x392) |
| _showPortHover | 58 (29/29) -> 58 (29/29) | 1 -> 1 | 641 -> 641 | 0 -> 0 | 29 -> 29 | no (640x1562) -> no (v scrollbar) |
| workspaceGraph | 7 (7/0) -> 7 (7/0) | 0 -> 0 | 142 -> 142 | 0 -> 0 | 0 -> 0 | yes -> yes (327x438) |
| collectStatements | 14 (13/1) -> 14 (13/1) | 0 -> 0 | 291 -> 291 | 0 -> 0 | 1 -> 1 | yes -> yes (460x513) |
| binarySearch | 5 (5/0) -> 5 (5/0) | 0 -> 0 | 142 -> 142 | 0 -> 0 | 0 -> 0 | yes -> yes (446x186) |
| createRegExp | 16 (10/6) -> 16 (10/6) | 0 -> 0 | 222 -> 222 | 1 -> 1 | 6 -> 6 | no (579x1037) -> no (v scrollbar) |
| validateRange | 27 (27/0) -> 27 (27/0) | 4 -> 4 | 723 -> 723 | 2 -> 2 | 0 -> 0 | no (1036x1212) -> no (h and v scrollbar) |
| patch-dmg.py (top level) | 0 -> 0 | 0 -> 0 | 0 -> 0 | 0 -> 0 | 0 -> 0 | no (819x272) -> no (h scrollbar) |
| test.sh (top level) | 13 (13/0) -> 13 (13/0) | 0 -> 0 | 534 -> 534 | 0 -> 0 | 0 -> 0 | no (898x899) -> no (h and v scrollbar) |
| update-vscode.ts (top level) | 1 (1/0) -> 1 (1/0) | 0 -> 0 | 50 -> 50 | 0 -> 0 | 0 -> 0 | yes -> yes (633x367, 83 %) |

Totals (visible cords only): over 600 px 11 -> 9; crossings 38 -> 35; hidden stubs 106 -> 133 (the 27 added stubs sit in layoutGraph +15, markMismatchedCords +6, readStatements +6). Overlaps 0 -> 0. Cut labels (boxes with `…`): 71 -> 71 (unchanged: layoutGraph 22, readStatements 16, validateRange 15, showPortHover 9, collectStatements 6, test.sh 3; the others 0). `text.label` ending in `…` now: layoutGraph 19, readStatements 11, validateRange 10, showPortHover 9, collectStatements 6, test.sh 2.

## Pieces
**layoutGraph.** R3 hid 15 more cords (51 stubs); visible cords 75 -> 70. The tallest visible cord is 714 px (was 776) and one cord still crosses over 600 px. 3 crossings (as before). The graph (693 px wide, 4239 px tall at 75 %) needs both scrollbars. Not fixed by R3.
**readStatements.** Over 600 px: 5 -> 3; tallest 1047 -> 714 px; crossings 32 -> 28. Seen: the right half (`const funct...`, `exitKind(statement, ...`) is outside the pane, cords run behind boxes in the `for` body, cord labels `control`, `freeFunctionResults`, `calls` still float under boxes. Still the worst piece.
**markMismatchedCords.** Tallest visible cord 596 -> 279 px, 6 more stubs, graph narrower (595 px; no horizontal scrollbar now). One crossing appears (was 0); cause not investigated. Still a vertical scrollbar.
**readDeclaredTypes.** Unchanged. Fits (635x392 at 76 %).
**_showPortHover.** Unchanged: 29 visible, 29 hidden, one visible cord of 641 px (barely over 600). 9 cut labels. Vertical scrollbar.
**workspaceGraph, binarySearch.** Unchanged and fully readable at 100 %.
**collectStatements.** Unchanged, fits (460x513). 6 cut labels.
**createRegExp.** Unchanged: one crossing cord; 6 hidden stubs; 1037 px tall, so a vertical scrollbar. No horizontal one.
**validateRange.** Unchanged: 0 hidden stubs, 4 visible cords over 600 px (tallest 723), 2 crossings, 15 cut labels. 1036x1212: both scrollbars. R3 changed nothing here (cause not investigated).
**patch-dmg.py.** No cords; 819 px wide, the right side leaves the pane.
**test.sh.** 13 visible cords, none over 600 px, tallest 534; 898x899 so both scrollbars; 3 cut labels.
**update-vscode.ts.** Fits (83 %); one cord, 50 px.

## What improved (measured)
- Visible cords over 600 px: 11 -> 9 (readStatements 5 -> 3).
- Tallest visible cord: readStatements 1047 -> 714 px, markMismatchedCords 596 -> 279 px, layoutGraph 776 -> 714 px.
- Crossings of visible cords: readStatements 32 -> 28.
- 27 more cords turned into stubs (hidden until lit): 106 -> 133 hidden in total.
- markMismatchedCords loses its horizontal scrollbar need (643 -> 595 px; it still has a vertical scrollbar).

## What got worse (measured)
- markMismatchedCords: crossings 0 -> 1 (one visible cord now crosses a box).
- layoutGraph: hidden cords 36 -> 51 and the graph is 4239 px tall (was 3984). Part of this comes from the source change of `layoutGraph` itself (92 boxes against 85).
- Nothing else got worse; the other 9 pieces are numerically equal.
- Not improved at all: fit. 8 of 13 first views still need a scrollbar and 5 fit (readDeclaredTypes, workspaceGraph, collectStatements, binarySearch, update-vscode.ts). Cut labels did not change (71).

## The 5 most common reading failures now
1. **The first view does not fit the pane.** 8 of 13 pieces need a scrollbar (layoutGraph, readStatements, markMismatchedCords, _showPortHover, createRegExp, validateRange, patch-dmg.py, test.sh). Seven need the vertical one, five the horizontal one. Measured.
2. **Hidden cords hide the flow.** 133 cords across the pieces are hidden stubs until a box is lit (layoutGraph 51, readStatements 36, _showPortHover 29). The reader cannot see where a value goes without hovering. Measured; the reading effect is inferred.
3. **Labels still cut at 72 characters in 6 pieces** (71 boxes). The cut part is often the condition or the last argument (validateRange `this._validatePosition(..., Stri...`, `if (...)`). Full text only on hover. Measured and seen.
4. **Long visible cords and cords behind boxes in the big graphs.** 9 visible cords over 600 px (validateRange 4, readStatements 3) and 35 crossings (readStatements 28). Measured; seen in readStatements and validateRange screenshots.
5. **Order and cord labels.** Only step numbers show order; cord labels (`calls`, `control`, `freeFunctionResults`) float under boxes and a fan-out is one bundle (busiest outlets of audit 9 unchanged). Seen only, not re-measured in this audit.
