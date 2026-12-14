# Bugs

Every bug found goes here with a number and a name, then gets fixed (user, 2026-12-13). Tick a box only when the fix is tested.

- [x] B1. Repo graph dropped whole folders: it read any 5,000 of the files (fixed 2026-12-13: every file is listed, boxes show first, cords after).
- [x] B2. Repo graph is slow. 2026-12-14: the per-file results are kept on disk (`opaque-graph-cache.json.gz`, gzip, 2.5 MB), the final graph build runs in steps of 1,000 files, and the first open reads files with Tree-sitter in up to 3 Web Workers (`importWorker.ts`, `importWorkers.ts`; the window thread parses nothing and falls back to parsing itself if the workers do not start). On the repo root (22,700 files): first open 86 s (was 159–239 s), second open about 25 s on a busy machine, longest freeze 0.4 s (was 1.7 s) except one 0.7 s step when the boxes first appear. The cache was 28 MB.
- [x] B3. Repo graph read stalled when the window was never idle (fixed 2026-12-13, `38815ee2`).
- [x] B4. Escape does not clear a selected box or cord; it only cancels a drag.
- [x] B5. A stubbed port shows its name twice: the port label and the stub. (2026-12-14: a stub that only repeats the label drawn at its port writes no name; the tooltip stays.)
- [x] B6. Box labels are cut at 40 characters with no "…".
- [x] B7. Exit text overlaps a cut label (seen on `layoutGraph`).
- [x] B8. The graph of the folder `vs` is unreadable. (2026-12-14: its folder boxes feed each other one outlet per box, so no outlet looked busy and 52 cords were drawn as full lines. A cord with a folder box at one end is now a stub when the box at either end feeds or is fed by 5 or more boxes: 46 of the 52 are stubs, the layers read top to bottom and the names sit at the ports. Seen in the app. Left: the first view of this graph is cut at 75 % zoom, because `nls.ts` has 7 outlets and is wider than the pane.)
- [x] B9. Dragging a box in a 57-box graph takes 63 ms per move. (2026-12-13: a drag now changes only the attributes that moved instead of building the SVG again. Measured on a 58-box function in the app: handler time per move, median 13.2 ms before, 6.1 ms after; the 63 ms was not reproduced, and paint time is not in these numbers.)
- [x] B10. `loadLanguage` caches a failed grammar load forever. (it was already fixed: `loadCachedLanguage` drops a failed load)
- [x] B11. C# `this` was written but never read, so its cord was missing (fixed 2026-12-13; Ruby `@x` was already read).
- [x] B12. A C loop variable `i` leaks as an outlet: not reproduced on 2026-12-13, on the coverage sample or a new one.
- [x] B13. A folder box with many imported names (`src` at the root) shows a row of unnamed outlet dots, and the cord counts overlap. (2026-12-14: a folder box has one outlet per box it feeds, named after that box, and one cord with a count.)
- [x] B14. A `foreach` box in the Enforce Script sample has an outlet named `foreach`. (2026-12-13: cause is that a `.c` file opens as C, and the C grammar reads `foreach (...) { }` as a function named `foreach`; the Enforce grammar reads it right. The `enforce` language is now registered so it can be picked with Change Language Mode. A `.c` file still opens as C until picked.)
- [x] B15. A file with many functions reads in time that grows with the square of their number: 2,000 functions took 1.4 s and 5,000 took 12 s, so the drop list opened late and any file graph of such a file was slow. (2026-12-14, found by an adversary review: `isInTypeField` asked every parent for its `type` children once per function, which walks all the root's children each time. They are now read once per node and tree: 2,000 functions take 55 ms.)
