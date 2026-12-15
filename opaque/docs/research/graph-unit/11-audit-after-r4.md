# Audit after R4: big graphs draw control boxes closed

2026-12-16, dev build, pane 673 px wide. R4 changes only graphs of more than 50 boxes, so only the two of the 13 pieces that are that big were measured again. "Before" is audit 10.

| Piece | Boxes drawn | Graph height at 75% | Closed boxes with a marker | Fits without a scrollbar |
| --- | --- | --- | --- | --- |
| `readStatements` | 92 -> 47 | 2702 -> 1545 px (43% shorter) | 7 | no -> no |
| `layoutGraph` | 92 -> 65 | 4239 -> 2753 px (35% shorter) | 23 | no -> no |

Checked in the app: a double-click on a closed `if` inside the `for` of `readStatements` opened it (11 boxes at 84%, breadcrumb `readStatements › for › if (binding)`). The unit tests passed before this worked, twice: inner boxes took no pointer events. Check this gesture in the app when the drawing of group boxes changes.

Limits:
- Only a box with one branch closes, because opening a box shows its first branch only (B18). That is why `layoutGraph` stays at 65 boxes.
- R4's check asked for no scrollbar. Not reached.
