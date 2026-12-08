# Changes to VS Code's own files

Every change Opaque makes outside `opaque/` and `extensions/opaque-*` (D16). Check this list when merging a new VS Code release.

| File | Change | Why |
|---|---|---|
| `product.json` | `extensionsGallery` block after `dataFolderName`, pointing at Open VSX | Code - OSS ships without a gallery, so the Extensions view finds nothing (D16, Step 2). |
| `CLAUDE.md` (repo root) | Opaque's notes for Claude | Upstream has no file of this name. |
| `resources/win32/code.ico`, `resources/win32/code_70x70.png`, `resources/win32/code_150x150.png`, `resources/darwin/code.icns`, `resources/linux/code.png`, `resources/server/code-192.png`, `resources/server/code-512.png`, `resources/server/favicon.ico` | Replaced with the Opaque icon (`opaque-x-final`, user, 2026-12-08) | App icon (D16, Step 2). On a merge, keep ours. |
| `resources/win32/inno-big-*.bmp`, `resources/win32/inno-small-*.bmp` | Redrawn with the Opaque mark on white, same sizes | Installer images (D16). On a merge, keep ours. |
| `src/vs/workbench/browser/media/code-icon.svg`, `src/vs/sessions/browser/media/vscode-icon.svg` | The Opaque mark (`opaque-x.svg`) | Title-bar and Agents-window logo (D16). On a merge, keep ours. |
| `src/vs/workbench/browser/parts/editor/media/letterpress-{dark,light,hcDark,hcLight}.svg`, `src/vs/sessions/contrib/chat/browser/media/letterpress-sessions-{dark,light}.svg` | The flat Opaque mark, same colours and opacity as before | Faint logo in an empty editor (D16). On a merge, keep ours. |
