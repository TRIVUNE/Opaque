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

## How Cursor is built (REA, 2026-12-09)

Cursor 3.33.38 (VS Code 1.147.0, Electron, pnpm). REA evidence: `ev_1b37fc8d…` (directory inventory, 6280 files, no Electron candidate flagged, so the app was read by hand), `ev_58550e3f…` (Electron fuses). The workbench bundles are minified and bundled with module names removed; their source map points to an internal address, so the module paths below come from asset paths and string ids inside the bundles. Findings marked "inferred" are not proven by a source map.

| Question | Finding | Evidence |
| --- | --- | --- |
| Which bundles? | `out/vs/workbench/` holds `workbench.desktop.main.js` (33 MB, the normal workbench), `workbench.glass.main.js` (40 MB, the agents window), `workbench.anysphere-ui.js` (10 MB, a shared chunk both import), plus two small ones (`anysphere-ui-automations`, a prepaid-commerce chunk). The main window and the glass window are two workbenches over one shared UI package. | file list |
| Own code vs VS Code's | Own extensions: 21 `extensions/cursor-*` folders (agent host, agent exec, retrieval, MCP, shadow workspace, browser automation, checkout, deeplink, ...) next to 117 extensions in total. They are normal extensions that use private API proposals (`cursor`, `cursorAgentHost`, `cursorTracing`, `cursorPseudoterminal`, `control`) added to the extension host. The big features (chat, composer, agents) are not extensions: they sit inside the workbench. | package.json files of 5 cursor extensions |
| Patch or add? | Both, mostly add inside upstream folders. Asset paths show Cursor's code lives under upstream-named folders: `vs/workbench/contrib/composer/`, `vs/workbench/contrib/agents/`, `vs/workbench/contrib/onboarding/`, `vs/workbench/services/ai/`, `vs/workbench/services/agentData/`. It has no `contrib/cursor` folder. Cursor adds new contrib folders and changes upstream ones in place (it must, for the extension API proposals), then merges VS Code releases: it trails upstream by 4 versions. Inferred. | asset paths |
| AI chat and agent panel | "Composer" (`composer.*` commands, about 100 ids, plus the older `aichat.*`). Built in as a workbench contribution with its own React UI from the shared chunk; transcripts render in an iframe (`visualizationFrame.html`) and a webview preload. | command ids, asset paths |
| Inline edit (Ctrl+K) | Built-in editor contribution with `aipopup.action.*` commands (focus edit, generate, follow-up). Not an extension. | command ids |
| Tab completion | Built into the editor; its extension side is `cursor-retrieval` (index, text search provider). | package.json |
| Glass / agents window | A second window type that loads `workbench.glass.main.js` instead of the desktop workbench; the same `contrib/composer` and `contrib/agents` folders appear in it. | bundle paths |
| Settings UI | VS Code's own settings editor with Cursor's settings registered in its configuration registry; the Cursor Settings page is a React page from the shared chunk. Inferred. | bundle strings |
| Hardening | Fuses: `RunAsNode` on, ASAR integrity off, load from ASAR off. The app is a plain folder of files, so it is easy to read and patch. | `ev_58550e3f…` |

## What OPX takes (how Cursor is built)
1. Keep the graph editor in `src/vs/workbench/contrib/opaque/` as Cursor keeps `contrib/composer`: a new folder that upstream does not have, loaded by one import line. It is the same shape as D22.
2. Put anything that needs the extension host (file reading, Tree-sitter indexing, language reading) in `extensions/opaque-*`, as Cursor does with `cursor-retrieval` and `cursor-agent-exec`. Keep the graph view out of the extension host: a webview there cannot be a real editor tab.
3. If an extension needs a private API, add one API proposal name in a small `opaque` proposal file instead of patching many files. Cursor does this with `cursor*` proposals. Record it in `opaque/OPAQUE_CHANGES.md`.
4. Share the graph UI code through one shared module (Cursor's `anysphere-ui` chunk) so a second window, for example a detached graph window, reuses it without a second copy.
5. Restyle through a stylesheet loaded from the opaque contrib folder (D23) and Opaque Classic variables, not by editing VS Code CSS: Cursor edits CSS in place and pays with merge work, as the table above shows.
6. Do not copy the glass-window idea now: a second workbench entry point doubles the upstream files to track. Revisit it only if a detached graph window is needed.
