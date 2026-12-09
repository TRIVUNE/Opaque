# Cursor: how its look is made and what OPX takes

Studied 2026-12-09 from the installed app (`%LOCALAPPDATA%\Programs\cursor\resources\app`, Cursor 3.33.38 on VS Code 1.147.0): its `product.json`, the built-in theme extension, the setting defaults in `workbench.desktop.main.js` and the design variables in `workbench.desktop.main.css`. REA inventory: evidence `ev_8c68fc6f…`. Layout, colours and settings only; no code copied.

## Where Cursor's look comes from
| Layer | What Cursor does | Can OPX do it without editing VS Code? |
| --- | --- | --- |
| Theme | Built-in `theme-cursor`, 10 themes, 288 colours each. Panels (`#141414`) one shade darker than the editor (`#191919`); borders are white at 8 to 12 % (`#F5F5F514`, `#F5F5F51F`); a soft focus border (`#F5F5F533`). Its repository is not public, so it has no licence: take the idea, not the file. | Yes: tune our own Opaque Classic theme. |
| Setting defaults | Command center off; start screen `none`; tabs sized `fit`; compact menu on Windows. | Partly: window-scoped settings go in an extension's `configurationDefaults`; application-scoped ones (command center, menu) cannot (D21). |
| Design layer | Its own CSS variables over VS Code's: `--cursor-text-primary/secondary/tertiary`, `--cursor-stroke-*`, `--cursor-bg-*`, a spacing scale `--cursor-spacing-1…5`, motion `--cursor-duration-fast/normal`, used across the workbench CSS. | No: it changes VS Code's CSS in many files, which conflicts with every VS Code update. Cursor pays this cost: it is 4 versions behind VS Code (1.147 vs our 1.151). |
| Own panels | Chat, agents and the "glass" window are its own React UI (`react-runtime`, `workbench.glass.main.js`). | Only as webviews in `extensions/opaque-*`, as the graph view is. |

## What OPX takes
1. Opaque Classic: panels one shade darker than the editor, faint white borders, a soft focus border.
2. Defaults in an extension: start screen `none`, tabs sized `fit`.
3. Command center off and compact menu: wait for the Step 2 layout work (application scope).
