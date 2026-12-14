# Bugs

Every bug found goes here with a number and a name, then gets fixed (user, 2026-12-13). Tick a box only when the fix is tested.

- [x] B1. Repo graph dropped whole folders: it read any 5,000 of the files (fixed 2026-12-13: every file is listed, boxes show first, cords after).
- [ ] B2. Repo graph is slow. 2026-12-14: the per-file results are kept on disk (workspace storage, `opaque-graph-cache.json.gz`, gzip), and the final graph build runs in steps of 1,000 files with a pause between them. On the repo root (22,700 files) the longest freeze is 0.4 s (was 1.7 s) and the cache is 2.5 MB (was 28 MB); a second open takes about 25 s on a busy machine (the earlier 6 s was a quiet one), the first about 160–240 s. Left: the first open still parses every file on the window thread (a worker would need the Tree-sitter WASM in a worker; go/no-go open).
- [x] B3. Repo graph read stalled when the window was never idle (fixed 2026-12-13, `38815ee2`).
- [x] B4. Escape does not clear a selected box or cord; it only cancels a drag.
- [x] B5. A stubbed port shows its name twice: the port label and the stub. (2026-12-14: a stub that only repeats the label drawn at its port writes no name; the tooltip stays.)
- [x] B6. Box labels are cut at 40 characters with no "…".
- [x] B7. Exit text overlaps a cut label (seen on `layoutGraph`).
- [ ] B8. The graph of the folder `vs` is unreadable.
- [x] B9. Dragging a box in a 57-box graph takes 63 ms per move. (2026-12-13: a drag now changes only the attributes that moved instead of building the SVG again. Measured on a 58-box function in the app: handler time per move, median 13.2 ms before, 6.1 ms after; the 63 ms was not reproduced, and paint time is not in these numbers.)
- [x] B10. `loadLanguage` caches a failed grammar load forever. (it was already fixed: `loadCachedLanguage` drops a failed load)
- [x] B11. C# `this` was written but never read, so its cord was missing (fixed 2026-12-13; Ruby `@x` was already read).
- [x] B12. A C loop variable `i` leaks as an outlet: not reproduced on 2026-12-13, on the coverage sample or a new one.
- [x] B13. A folder box with many imported names (`src` at the root) shows a row of unnamed outlet dots, and the cord counts overlap. (2026-12-14: a folder box has one outlet per box it feeds, named after that box, and one cord with a count.)
- [x] B14. A `foreach` box in the Enforce Script sample has an outlet named `foreach`. (2026-12-13: cause is that a `.c` file opens as C, and the C grammar reads `foreach (...) { }` as a function named `foreach`; the Enforce grammar reads it right. The `enforce` language is now registered so it can be picked with Change Language Mode. A `.c` file still opens as C until picked.)
