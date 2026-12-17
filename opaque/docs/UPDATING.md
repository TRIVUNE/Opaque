# Taking a new VS Code release

One command merges a VS Code release into Opaque and runs the checks. It never commits, never pushes and never deletes a branch.

## Steps

1. Commit or stash your work. The command refuses to start on a dirty tree.
2. Run it with the release branch or tag: `node opaque/scripts/update-vscode.ts upstream/release/1.152` (or `1.152.0`).
3. The command creates the branch `update/<ref>`, starts the merge and resolves the expected conflicts:
   - `product.json` is rewritten from VS Code's file plus `opaque/product-opaque.json`.
   - Icons and logos listed in `opaque/OPAQUE_CHANGES.md` keep Opaque's version.
4. It then runs three checks and prints `ok` or `FAIL: ...` for each:
   - a. Every VS Code command that Opaque uses still exists.
   - b. Every changed file outside `opaque/` and `extensions/opaque-*` is listed in `opaque/OPAQUE_CHANGES.md`.
   - c. `pnpm install`, `pnpm run build-fast`, the type check of `src/` (which covers Opaque's built-in code in `src/vs/workbench/contrib/opaque/`) and the Opaque tests pass.
5. Run `git diff --cached --stat`, start the app with `scripts\code.bat`, then run `git commit`.

## If it stops

- **Other conflicts:** the command lists them and leaves the merge open. Fix them by hand, `git add` them, then run `node opaque/scripts/update-vscode.ts --check`.
- **Check a fails:** VS Code renamed or removed a command. Change the id in the `extensions/opaque-*` code or `package.json`.
- **Check b fails:** add the file to `opaque/OPAQUE_CHANGES.md`, or move the change into `extensions/opaque-*`.
- **Give up:** run `git merge --abort`, then `git switch main`.

## Options

- `--check` runs only the checks. Without a ref it compares against the VS Code commit of the latest merge (the fork commit `517c9036633` before the first one); `--check <ref>` compares against that ref.
- `--skip-build` skips check c.

## Limits

- Check a looks for each id as a quoted string in `src/vs`. An id from a built-in extension (not `src/vs`) fails the check by mistake.
- The first merge moves the `extensionsGallery` block in `product.json` to the end of the file. Only the position changes.
