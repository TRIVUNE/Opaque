# Changes to VS Code's own files

Every change Opaque makes outside `opaque/` and `extensions/opaque-*` (D16). Check this list when merging a new VS Code release.

| File | Change | Why |
|---|---|---|
| `product.json` | `extensionsGallery` block after `dataFolderName`, pointing at Open VSX | Code - OSS ships without a gallery, so the Extensions view finds nothing (D16, Step 2). |
| `CLAUDE.md` (repo root) | Opaque's notes for Claude | Upstream has no file of this name. |
