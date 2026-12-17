# Ports

Ports name the inputs and outputs of a box. P opens a quick input taking `in(a, b) out(c)`, and the choice is written into the code as a comment line above the box.

## Sub-features

- `ports-set` P on a selected box takes `in(a, b) out(c)` and shows those ports on the box.
- `ports-comment` the file gains `// opaque in(a, b) out(c)` above the box's line.

## How to get to it (user POV)

- Select a box in the graph and press P.
- Run "Set Ports" (`opaqueGraph.setPorts`) from the Command Palette.

## Driving it with Playwright

Preconditions:

- A fresh instance; the graph of `mix` in `demo.ts` is open and a box is selected (click a `g.box`).

- **Open.** Click the box, press P. A quick input (`.quick-input-widget`) appears.
- **Enter.** `page.keyboard.type('in(a, b) out(c)')` then Enter. The box text lists the names `a`, `b` and `c`.
- **Proof.** Toggle back to text and read the line above the box's statement: `// opaque in(a, b) out(c)`. Screenshot the graph and the text.

## Gotchas

- No journey exists yet. The first run must record which box to select and what the box's text shows; add the journey then.
- The quick input takes real key events: use `keyboard.type`, not `fill`.
- The comment is written above the box, so a whole-file compare needs the exact indentation (one tab).
