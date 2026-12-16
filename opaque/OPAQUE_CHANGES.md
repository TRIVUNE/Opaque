# Changes to VS Code's own files

Every change Opaque makes outside `opaque/` and `extensions/opaque-*` (D16). Check this list when merging a new VS Code release.

On a merge, `opaque/scripts/update-vscode.ts` rewrites `product.json` from VS Code's file plus `opaque/product-opx.json` and keeps ours for the icon files below.

| File | Change | Why |
|---|---|---|
| `product.json` | `extensionsGallery` block after `dataFolderName`, pointing at Open VSX | Code - OSS ships without a gallery, so the Extensions view finds nothing (D16, Step 2). |
| `product.json` | Product named OPX (user, 2026-12-08): `nameShort`, `nameLong`, `applicationName` (`opx`), data folders (`.opx`, `.opx-shared`, `.opx-server`), Windows mutexes, registry name, `AppUserModelId`, new installer `AppId`s, macOS bundle id `com.trivune.opx`, Linux names, `urlProtocol` `opx`, issue URL | The app's name everywhere it comes from `product.json`. On a merge, keep ours. |
| `CLAUDE.md` (repo root) | Opaque's notes for Claude | Upstream has no file of this name. |
| `resources/win32/code.ico`, `resources/win32/code_70x70.png`, `resources/win32/code_150x150.png`, `resources/darwin/code.icns`, `resources/linux/code.png`, `resources/server/code-192.png`, `resources/server/code-512.png`, `resources/server/favicon.ico` | Replaced with the OPX icon from `opaque/brand/icon/` (user, 2026-12-10): `opx.ico`, `opx.icns`, `opx-icon.png` (also resized to 70, 150 and 192 px) and `linux/opx-512.png` | App icon (D16, Step 2). On a merge, keep ours. |
| `resources/win32/inno-big-*.bmp`, `resources/win32/inno-small-*.bmp` | Redrawn with the OPX icon (`opaque/brand/icon/opx-icon.png`) on white, same sizes (2026-12-10) | Installer images (D16). On a merge, keep ours. |
| `src/vs/workbench/browser/media/code-icon.svg`, `src/vs/sessions/browser/media/vscode-icon.svg` | The OPX icon (`opaque/brand/icon/opx-icon.svg`, 2026-12-10) | Logo of the banner, the update tooltip, the Getting Started page and the Agents window (D16). The title bar draws the mono icon instead, from `look/look.css`. On a merge, keep ours. |
| `src/vs/workbench/browser/parts/editor/media/letterpress-{dark,light,hcDark,hcLight}.svg`, `src/vs/sessions/contrib/chat/browser/media/letterpress-sessions-{dark,light}.svg` | The flat mono OPX mark (`opaque/brand/mono/opx-icon-flat-black.svg`, user 2026-12-10), same colours and opacity as before | Faint logo in an empty editor, as VS Code shows its own (D16). On a merge, keep ours. |
| `src/vs/platform/product/common/product.ts` | Two lines removed: running from sources no longer adds " Dev" to `nameShort` and `nameLong` (data folders keep `-dev`) | The app is named OPX in every build (user, 2026-12-09). |
| `src/vs/workbench/contrib/welcomeOnboarding/browser/onboardingVariationA.ts` | The sign-in title says "Opaque" (user, 2026-12-09); two other strings say the product name (`{0}`) instead of "VS Code" / "Visual Studio Code" | First-launch screen (D16); VS Code's onboarding stays (user, 2026-12-09). |
| `src/vs/workbench/contrib/welcomeOnboarding/browser/media/theme-preview-opaque-classic.svg` (new) | Preview card for Opaque Classic, drawn like the other `theme-preview-*.svg` | The onboarding loads previews only from this folder by theme id (user allowed this one file, 2026-12-09). Upstream has no file of this name, so a merge never conflicts. |
| `src/vs/workbench/workbench.common.main.ts` | One line `import './contrib/opaque/browser/opaque.contribution.js';` after the `files.contribution.js` import | Loads Opaque's built-in features (D22). |
| `build/lib/extensions.ts` | One line in `esbuildMediaScripts`: `opaque-terminal/esbuild.mts` with its `tsconfig.json` (user, 2026-12-11) | The dev build (`build-fast`, `compile-extension-media`) writes `extensions/opaque-terminal/dist`; the `compilations` list only runs `tsc`, which cannot emit this bundled extension. |
| `build/next/index.ts` | One line in `workerEntryPoints`: `vs/workbench/contrib/opaque/browser/graph/importWorkerMain` (2026-12-14) | The graph view reads files with Tree-sitter in workers; a built app bundles a worker only when it is listed here. |
| `src/vs/sessions/sessions.desktop.main.ts` | One line `import '../workbench/contrib/opaque/browser/agentsWindow/agentsWindow.contribution.js';` (2026-12-16) | Loads OPX's look in the Agents window (ADR 0006). |
