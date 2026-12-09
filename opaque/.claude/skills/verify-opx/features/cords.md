# Cords

Cords join the outlet of one box to the inlet of another and stand for a value passed between lines of code. Dragging from an empty outlet names the value and writes it into the code.

## Sub-features

- `cords-join` dragging from an outlet to an inlet draws a cord and edits the code to match.
- `cords-name` dragging from an empty outlet names the value, as in `const value1 = a * 0.5;`.

## How to get to it (user POV)

- Drag from a box's outlet (right edge) to another box's inlet (left edge).

## Driving it with Playwright

Preconditions:

- A fresh instance; the graph of `mix` in `demo.ts` is open. In the fixture the line `a * 0.5;` has an empty outlet: its value is not named.

- **Locate.** Read the bounding boxes of the `g.box` for `a * 0.5;` and of the target box. Find the port circles inside the `g.box` elements.
- **Drag.** `page.mouse.move` to the outlet, `mouse.down`, `mouse.move` to the inlet in several steps, `mouse.up`. A cord (path) appears between the boxes.
- **Proof.** Toggle back to text and save. The file holds `const value1 = a * 0.5;`. Screenshot the graph with the cord and the text.

## Gotchas

- No journey exists yet. The first run must record the selectors of the outlet and inlet circles; add them here and write the journey.
- Dragging needs several `mouse.move` steps: one jump does not start the drag.
- The generated name is `value1`, `value2` and so on: check the exact text on disk, not only the cord.
