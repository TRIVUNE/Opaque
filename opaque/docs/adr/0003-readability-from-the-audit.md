# 0003: Readability fixes chosen from an audit of real graphs

Status: accepted (2026-12-15), from a grill with the user after the research in `opaque/docs/research/GRAPH_UNIT.md`.

## Evidence

`opaque/docs/research/graph-unit/7-readability-audit.md` drew 13 pieces of real code in OPX (7 OPX functions, 3 VS Code functions, 3 scripts). Small functions read well. Big ones fail in five ways: the first view does not fit, labels are cut, a call box names only the function, long cords cross the page and run behind boxes, and the order of events cannot be read.

## Decisions

1. **Labels in full (R1).** A box grows to show its whole first line up to a maximum width; past that, the full text shows on hover. Max shows an object's whole text.
2. **A call box shows the call as written (R2),** with its arguments, like a Max object `[+ 5]`.
3. **Long cords become stubs (R3).** A cord that spans many rows is drawn as two short named stubs, as busy outlets already are (B8), like Max's send and receive.
4. **Big graphs start closed (R4).** When a graph has more than about 50 boxes, its `if` and loop boxes start closed, showing only their ports, and open on double-click. Every visual tool nests this way; 50 is the Deutsch limit, a rule of thumb, to be tuned.
5. **An order line is prototyped first (R5).** A second kind of line for "then", like Blueprints' white execution wires (confirmed in the UE 5.5 source), drawn only between statements with side effects, in 2 or 3 versions on the same functions. The user chooses from screenshots before anything is built.

## Not built

- A reader led by Tree-sitter query files: measured no better than today's reader. Kept as an idea for a second-opinion test.
- Blocks in place of boxes: the evidence covers beginners only.
- State as Get and Set boxes: not seen as a failure in the audit.

## Check

Each unit ends with the 13-piece audit run again, before and after, in the same table.
