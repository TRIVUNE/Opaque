# Changes to VS Code's own files

Every change Opaque makes outside `opaque/` and `extensions/opaque-*` (D16). Check this list when merging a new VS Code release.

On a merge, `opaque/scripts/update-vscode.ts` rewrites `product.json` from VS Code's file plus `opaque/product-opx.json` and keeps ours for the icon files below.

| File | Change | Why |
|---|---|---|
| `product.json` | `extensionsGallery` block after `dataFolderName`, pointing at Open VSX | Code - OSS ships without a gallery, so the Extensions view finds nothing (D16, Step 2). |
| `product.json` | Product named OPX (user, 2026-12-08): `nameShort`, `nameLong`, `applicationName` (`opx`), data folders (`.opx`, `.opx-shared`, `.opx-server`), Windows mutexes, registry name, `AppUserModelId`, new installer `AppId`s, macOS bundle id `com.trivune.opx`, Linux names, `urlProtocol` `opx`, issue URL | The app's name everywhere it comes from `product.json`. On a merge, keep ours. |
| `CLAUDE.md` (repo root) | Opaque's notes for Claude | Upstream has no file of this name. |
| `resources/win32/code.ico`, `resources/win32/code_70x70.png`, `resources/win32/code_150x150.png`, `resources/darwin/code.icns`, `resources/linux/code.png`, `resources/server/code-192.png`, `resources/server/code-512.png`, `resources/server/favicon.ico` | Replaced with the Opaque icon (`opaque-brand`, user, 2026-12-08) | App icon (D16, Step 2). On a merge, keep ours. |
| `resources/win32/inno-big-*.bmp`, `resources/win32/inno-small-*.bmp` | Redrawn with the Opaque mark on white, same sizes | Installer images (D16). On a merge, keep ours. |
| `src/vs/workbench/browser/media/code-icon.svg`, `src/vs/sessions/browser/media/vscode-icon.svg` | The Opaque mark (`opaque-x.svg`) | Title-bar and Agents-window logo (D16). On a merge, keep ours. |
| `src/vs/workbench/browser/parts/editor/media/letterpress-{dark,light,hcDark,hcLight}.svg`, `src/vs/sessions/contrib/chat/browser/media/letterpress-sessions-{dark,light}.svg` | The OPX wordmark (`opx-logo-mono`, user 2026-12-09), same colours and opacity as before | Faint logo in an empty editor (D16). On a merge, keep ours. |
| `src/vs/platform/product/common/product.ts` | Two lines removed: running from sources no longer adds " Dev" to `nameShort` and `nameLong` (data folders keep `-dev`) | The app is named OPX in every build (user, 2026-12-09). |
| `src/vs/workbench/contrib/welcomeOnboarding/browser/onboardingVariationA.ts` | The sign-in title says "Opaque" (user, 2026-12-09); two other strings say the product name (`{0}`) instead of "VS Code" / "Visual Studio Code" | First-launch screen (D16); VS Code's onboarding stays (user, 2026-12-09). |
| `src/vs/workbench/contrib/welcomeOnboarding/browser/media/theme-preview-opaque-classic.svg` (new) | Preview card for Opaque Classic, drawn like the other `theme-preview-*.svg` | The onboarding loads previews only from this folder by theme id (user allowed this one file, 2026-12-09). Upstream has no file of this name, so a merge never conflicts. |
| `src/vs/workbench/workbench.common.main.ts` | One line `import './contrib/opaque/browser/opaque.contribution.js';` after the `files.contribution.js` import | Loads Opaque's built-in features (D22). |
