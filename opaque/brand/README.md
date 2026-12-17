# The brand of Opaque and OPX

The X icon is shared by Opaque (the editor) and OPX (the agent). The OPX wordmark in `logo/` and `mono/` belongs to the agent since 2026-12-17; Opaque shows the X with its name in text. The files Opaque ships are copies or redraws of these. When the brand changes, change it here first, then every place in the table.

<picture><source media="(prefers-color-scheme: dark)" srcset="logo/opx-logo-white.svg"><img src="logo/opx-logo-black.svg" alt="OPX" width="366"></picture>

| File | Where Opaque uses it |
|---|---|
| `icon/opx.ico` | Windows app icon and web favicon: `resources/win32/code.ico`, `resources/server/favicon.ico` |
| `icon/opx.icns` | macOS app icon: `resources/darwin/code.icns` |
| `icon/opx-icon.png` | Linux app icon: `resources/linux/code.png`. Resized for the Windows Start tiles (`resources/win32/code_70x70.png`, `code_150x150.png`) and the web (`resources/server/code-192.png`), and drawn on white for the installer images (`resources/win32/inno-*.bmp`) |
| `icon/linux/opx-512.png` | Web app icon: `resources/server/code-512.png` |
| `icon/opx-icon.svg` | Small logo of the banner, the update tooltip, the Getting Started page and the Agents window: `src/vs/workbench/browser/media/code-icon.svg`, `src/vs/sessions/browser/media/vscode-icon.svg` |
| `mono/opx-icon-flat-white.svg` | Title-bar icon, drawn in the title bar's text colour: `--opx-icon` in `src/vs/workbench/contrib/opaque/browser/look/look.css` |
| `mono/opx-icon-flat-black.svg` | Faint mark in an empty editor, recoloured for each kind of theme: the `letterpress-*.svg` files in `src/vs/workbench/browser/parts/editor/media/` and `src/vs/sessions/contrib/chat/browser/media/` |
| `mono/opx-logo-flat-white.svg` | Nowhere in Opaque now; kept for the OPX agent (task 17 of the multiplexer spec) |
| `logo/*` and the other `mono/*` files | Not in the app: for this page, docs and print |

The resized PNGs and the installer images were made once with high-quality bicubic scaling from `icon/opx-icon.png`, at the sizes the current files have. Make them again the same way after a change.
