# Bugs

Every bug found goes here with a number and a name, then gets fixed (user, 2026-12-13). Tick a box only when the fix is tested.

- [ ] B1. Repo graph drops whole folders. It reads any 5,000 of the files, so `src/` can be missing and the result changes between runs (`workspaceGraphReader.ts`, `MAX_FILES`).
- [ ] B2. Repo graph is slow: 109 s for 5,000 files on this repository, with nothing drawn until the end.
- [x] B3. Repo graph read stalled when the window was never idle (fixed 2026-12-13, `38815ee2`).
- [ ] B4. Escape does not clear a selected box or cord; it only cancels a drag.
- [ ] B5. A stubbed port shows its name twice: the port label and the stub.
- [ ] B6. Box labels are cut at 40 characters with no "…".
- [ ] B7. Exit text overlaps a cut label (seen on `layoutGraph`).
- [ ] B8. The graph of the folder `vs` is unreadable.
- [ ] B9. Dragging a box in a 57-box graph takes 63 ms per move.
- [ ] B10. `loadLanguage` caches a failed grammar load forever.
- [ ] B11. C# `this` and Ruby `@x` are not read.
- [ ] B12. A C loop variable `i` leaks as an outlet.
