# Void: how a large feature is put inside a VS Code fork

Read on 2026-12-08 from the local copy at `C:\Users\Theodor\Desktop\Inspiration\void-main\void-main` (VOID).
Paths below are relative to VOID. Facts come from the files read; guesses are marked as inference.

## 1. Summary

Void is a fork of VS Code that adds an AI chat sidebar, inline edit (Ctrl+K), autocomplete, agents and tools.
Almost all of its own code is one workbench contribution in `src/vs/workbench/contrib/void/`, split into `browser`, `common` and `electron-main`, with a React UI in `browser/react`.
Void is not a built-in extension: its code is compiled into the workbench and registered through VS Code's internal registries and services.
It edits the user's files by writing to the text model, and it shows the change as red/green line decorations and view zones before the user accepts or rejects it.
Its docs describe rebasing on upstream through a separate build repo, not merging each release into a long-lived branch.

## 2. Where Void's code lives

```
src/vs/workbench/contrib/void/
├── browser/                 UI and most services (browser process)
│   ├── void.contribution.ts entry point: imports every module for its side effects
│   ├── sidebarPane.ts       chat view container in the auxiliary bar
│   ├── editCodeService.ts   apply, diff zones, decorations, undo
│   ├── autocompleteService.ts, quickEditActions.ts, toolsService.ts
│   ├── fileService.ts, voidSettingsPane.ts, voidSCMService.ts
│   ├── helpers/findDiffs.ts
│   ├── media/void.css
│   └── react/               React sources, build scripts, compiled out/
├── common/                  code shared by both processes
│   ├── voidSettingsService.ts, voidModelService.ts
│   ├── sendLLMMessageService.ts, editCodeServiceTypes.ts
│   ├── modelCapabilities.ts, prompt/prompts.ts
│   └── helpers/
└── electron-main/           Node side, can import node_modules
    ├── sendLLMMessageChannel.ts, mcpChannel.ts
    ├── voidUpdateMainService.ts, voidSCMMainService.ts
    └── llmMessage/
```

**Registration.** `browser/void.contribution.ts` exports no class. It only imports modules such as `./sidebarPane.js`, `./editCodeService.js`, `./quickEditActions.js` and `./media/void.css`, so their top-level `registerSingleton`, `registerAction2` and registry calls run at load. One line in `src/vs/workbench/workbench.common.main.ts` imports that file.

**What it plugs into.**
- Services: `registerSingleton` from `platform/instantiation` (for example `IEditCodeService`, `IVoidSettingsService`, `ILLMMessageService`, `IVoidModelService`), mostly eager.
- Views: `ViewContainersRegistry.registerViewContainer` and `ViewsRegistry.registerViews` in `sidebarPane.ts`, placed in the auxiliary bar. The pane extends `ViewPane` and mounts React in `renderBody`.
- Commands and keys: `registerAction2` for commands and keybindings, plus a workbench contribution (`registerWorkbenchContribution2`) that opens the sidebar after restore.
- Editor: `ICodeEditorService`, `IModelService` and `ITextModel.applyEdits` for text; `editor.changeViewZones` for inline widgets; model decorations for red/green lines.
- Undo: `IUndoRedoService` (`pushElement`, `undo`).
- Main process: `src/vs/code/electron-main/app.ts` registers Void services and IPC channels (`void-channel-llmMessage`, `void-channel-mcp`, `void-channel-metrics`, `void-channel-update`, `void-channel-scm`).

**Not an extension.** The docs say Void is no longer an extension. Its code is compiled into the workbench, so it has no `package.json` manifest or activation event and does not live under `extensions/`.

## 3. VS Code files Void changed

The grep for `IVoid`, `voidSettings` and `Void` in `src/vs/**/*.ts` found **27 files** outside `contrib/void`. Three are false positives: `ApiCommandResult.Void` is VS Code's own "no result" type, not a Void edit. So 24 files carry a real change.

| File (under `src/vs/`) | What the change does |
|---|---|
| `base/common/product.ts` | Adds optional `voidVersion` and `release` fields to the product type. |
| `code/electron-main/app.ts` | Imports Void services and registers them plus five IPC channels for metrics, update, SCM, LLM and MCP. |
| `editor/common/config/editorOptions.ts` | Turns quick suggestions on inside strings. |
| `editor/contrib/lineSelection/browser/lineSelection.ts` | Rebinds expand-line selection to Ctrl/Cmd+M. |
| `editor/contrib/smartSelect/browser/smartSelect.ts` | Makes smart select skip over inserted whitespace. |
| `platform/encryption/electron-main/encryptionMainService.ts` | Defaults Linux to the basic password store. |
| `platform/keybinding/common/keybindingsRegistry.ts` | Adds a `VoidExtension = 605` keybinding weight, above external extensions. |
| `platform/telemetry/common/telemetryService.ts` | Rewrites the telemetry description, removes Microsoft crash/error/usage sections and adds a line about Void's own metrics. |
| `workbench/api/common/extHostApiCommands.ts` | False positive: `ApiCommandResult.Void` is stock VS Code. |
| `workbench/api/common/extHostCommands.ts` | False positive, same reason. |
| `workbench/api/common/extHostNotebookKernels.ts` | False positive, same reason. |
| `workbench/browser/actions/layoutActions.ts` | Renames the secondary sidebar to "Void Side Bar" in menu labels. |
| `workbench/browser/layout.ts` | Changes the default auxiliary bar width from 200 to 800 and edits a telemetry comment. |
| `workbench/browser/parts/auxiliarybar/auxiliaryBarActions.ts` | Renames labels to "Void Side Bar". |
| `workbench/browser/parts/auxiliarybar/auxiliaryBarPart.ts` | Raises the auxiliary bar minimum width from 170 to 280 and renames labels. |
| `workbench/browser/parts/editor/editorGroupWatermark.ts` | Imports Void action IDs and shows Void shortcuts on the empty editor. |
| `workbench/browser/parts/paneCompositeBar.ts` | Labels the auxiliary bar "Void Side Bar". |
| `workbench/browser/parts/panel/panelActions.ts` | Renames move-panel commands to refer to the Void side bar. |
| `workbench/browser/workbench.contribution.ts` | Updates setting descriptions to mention the Void side bar and lowers the hover delay default to 300 ms. |
| `workbench/contrib/chat/browser/actions/chatActions.ts` | Comments out the Copilot item in the command centre menu. |
| `workbench/contrib/chat/browser/chatParticipant.contribution.ts` | Comments out VS Code's own Chat and Edits view containers. |
| `workbench/contrib/files/browser/fileActions.contribution.ts` | Adds "Open Void Settings" to the File menu. |
| `workbench/contrib/files/browser/views/explorerViewer.ts` | Adds comments and leaves a disabled experiment in the file tree renderer. |
| `workbench/contrib/quickaccess/browser/viewQuickAccess.ts` | Renames the auxiliary bar in quick open. |
| `workbench/electron-sandbox/parts/dialogs/dialogHandler.ts` | Adds "Void Version" to the About dialog. |
| `workbench/services/themes/common/workbenchThemeService.ts` | Makes Dark+ the default dark theme and changes its initial colours. |
| `workbench/workbench.common.main.ts` | Imports `void.contribution.js`, comments out the getting-started contribution and notes the Chat import stays. |

Most edits are labels and defaults, not logic. The structural edits are `workbench.common.main.ts` (loads Void), `electron-main/app.ts` (main-process services and IPC) and the two chat contribution edits.

## 4. React inside the workbench

`browser/react/build.js` runs two tools:

1. `npx scope-tailwind ./src -o src2/ -s void-scope -c styles.css -p "void-"` rewrites the Tailwind class names in `src` into scoped names in `src2`.
2. `npx tsup` follows `tsup.config.js`, which lists seven React entry points (sidebar, editor widgets, settings, tooltip, onboarding, quick edit, diff) and writes ESM bundles to `out/`.

`tsup` bundles React and every non-relative import into each entry (`noExternal` matches everything not starting with `.`). Relative imports stay external so the bundle can call back into workbench code. CSS is injected into the output (`injectStyle`). `tsconfig.json` points only at `src` and is used for type checking.

The workbench loads the bundles like normal modules: `sidebarPane.ts` imports `./react/out/sidebar-tsx/index.js` and mounts it in `renderBody`, and `editCodeService.ts` does the same for the Ctrl+K widget. There is no webview and no message passing for the UI.

**Cost.** This adds a second build pipeline next to VS Code's own: Tailwind scoping, tsup/esbuild, nodemon in watch mode, a separate `tsconfig`, and an `out/` folder that must exist before the workbench builds. `build.js` also rewrites `styles.css` on a timer to force a reload in watch mode. `react/README.md` requires `.js` on external imports and a shallow `src/`. Splitting is off, so React and the styles are repeated in every entry. Void's README says this React setup forced it to extend the build pipeline.

## 5. How Void edits the user's code

**Writing.** `EditCodeService._writeURIText` is the only writer. It finds the `ITextModel` through `voidModelService`, builds a range, and calls `model.applyEdits([{ range, text }])`. A `weAreWriting` flag stops the model-change listener from treating Void's own write as a user edit. Because the model is the source of truth, dirty state and saving use VS Code's normal paths; undo uses both the model and a custom element on VS Code's undo stack.

**Showing a change.** A change region is a `DiffZone` with a start line, end line, the original text, an id and stream state. `_startStreamingDiffZone` captures that text and adds a history checkpoint before any write. `_computeDiffsAndAddStylesToURI` runs `findDiffs` (in `helpers/findDiffs.ts`) and turns the result into `Diff` records: added and changed lines get a green line decoration, deleted lines get a red view zone, and each diff gets accept/reject buttons. `_addDiffStylesToURI` builds those decorations and widgets. The Ctrl+K input is an editor view zone added with `changeViewZones`, with React mounted into its DOM node.

**Streaming.** `_writeStreamedDiffZoneLLMText` receives the text so far and the new chunk. It computes diffs against the original, moves a line/column cursor, writes only the new chunk at that cursor, and deletes or re-inserts original lines so the file always shows both the generated text and the text it replaced. `_initializeWriteoverStream` streams a full rewrite; `_initializeSearchAndReplaceStream` asks the model for search/replace blocks and streams those.

**Fast apply.** `instantlyApplySearchReplaceBlocks` calls `_instantlyApplySRBlocks`, which extracts blocks, finds each original text in the file (with a whitespace-insensitive fallback), rejects overlaps, builds the whole new file string from right to left, and writes it once through `_writeURIText`.

**Accept and reject.** `acceptDiff` keeps the text, updates the zone's stored original and drops that diff. `rejectDiff` writes the original lines back through `_writeURIText`. `acceptOrRejectAllDiffAreas` does either action for every zone on a file. `_revertDiffZone` restores a zone's original text. `interruptURIStreaming` calls `_undoHistory` and then stops every streaming zone.

**Undo.** `_addToHistory` pushes one `IUndoRedoElement` of type `Resource` with the label "Void Agent". Its `undo` and `redo` call `_restoreVoidFileSnapshot`, which deletes the zones and rewrites the whole file from a snapshot. `_undoHistory` calls `_undoRedoService.undo(uri)`. So one apply is one undo step, but the step is a whole-file snapshot stored beside VS Code's own text edits, not a normal edit transaction.

## 6. Keeping up with VS Code

**What the files say.**
- `README.md`: Void is a fork of VS Code; the build pipeline is private, so the team copied GitHub Actions to package, sign and auto-update; `void-builder` holds the build.
- `HOW_TO_CONTRIBUTE.md`: the build pipeline is a fork of VSCodium and runs in GitHub Actions. `void-builder` contains notes about auto-updating and rebasing. The required Node version is 20.18.2, and local builds go through VS Code's gulp tasks.
- `product.json`: no `version`, `commit` or `quality` key, so no VS Code base version. It has only Void's own `voidVersion` 1.4.9 and `voidRelease` 0044.

**Inference (not stated in these files).**
- Void tracks upstream by rebasing its branch on a new VS Code release through the build repo. The docs mention rebasing and never mention merging each release.
- Void's base is older than Opaque's. Void's `product.json` lacks keys that Opaque's has (`defaultChatAgent`, `agentsTelemetryAppName`, `onboardingKeymaps`, `onboardingThemes`, `voiceWsUrl`, `webviewContentExternalBaseUrlTemplate`). Opaque's file has them, which makes Opaque's base the newer one.
- The 24 edits to VS Code files are the real rebase cost. Labels and defaults conflict easily; the structural edits in `app.ts` and `workbench.common.main.ts` must be replayed every time.

No file read here gives a VS Code version number or an update interval.

## 7. product.json

| Key | Void | Opaque |
|---|---|---|
| `nameShort`, `nameLong` | `Void` | `Code - OSS` |
| `applicationName` | `void` | `code-oss` |
| `dataFolderName` | `.void-editor` | `.vscode-oss` |
| `serverDataFolderName` | `.void-server` | `.vscode-server-oss` |
| `win32MutexName` | `voideditor` | `vscodeoss` |
| `urlProtocol` | `void` | `code-oss` |
| `extensionsGallery` | VS Marketplace: `serviceUrl` and `itemUrl` only | Open VSX: service, item, control and two template URLs |
| `builtInExtensions` | empty list | three Microsoft debug/profile extensions |
| `voidVersion`, `voidRelease` | `1.4.9`, `0044` | absent |
| `linkProtectionTrustedDomains` | four Void, GitHub and Ollama URLs | absent |
| `updateUrl` | absent | absent |
| telemetry key | absent | absent |

Updates are not configured in either `product.json`. Void has its own update services (`voidUpdateService` in the browser, `voidUpdateMainService` in electron-main); the release feed comes from the build pipeline (inference). Telemetry is also not a product key: Void edits the telemetry text and records its own metrics in `metricsService`.

## 8. What Opaque should take

| Idea | VOID path | Decision | Reason |
|---|---|---|---|
| Workbench contribution instead of a built-in extension | `browser/void.contribution.ts`, `workbench.common.main.ts` | Do not take | It needs an edit to a VS Code entry file and gives full internal access. Opaque's rule is own code only in `extensions/opaque-*`; the extension API is enough for a custom editor and text edits. |
| React mounted inside the workbench | `browser/react/build.js`, `tsup.config.js` | Do not take | It adds a second build pipeline and a generated `out/` folder. Opaque's graph already lives in a webview, which can bundle React with its own normal build. |
| React in the webview for graph UI | `browser/react/` | Take later | Only if the graph view outgrows plain DOM. Keep the build inside `extensions/opaque-graph`, not in the workbench. |
| Text model as the only writer | `editCodeService.ts`, `_writeURIText` | Take now (as a rule) | Opaque already edits the document, so VS Code owns dirty state, saving and undo. Never keep a second copy of the code. |
| One undo element per change | `_addToHistory` | Take later, adapted | The idea is right: one graph gesture must be one undo step. Use the extension edit API, which already gives that. Add an explicit undo stop only if one gesture is split into several edits. |
| Whole-file snapshots for undo | `_getCurrentVoidFileSnapshot`, `_restoreVoidFileSnapshot` | Do not take | Snapshots duplicate memory and bypass normal edit coalescing. Undo should come from the text model. |
| Diff zones and decorations for preview | `_startStreamingDiffZone`, `_addDiffStylesToURI` | Take later | Useful if the text editor should preview a graph change. The webview can draw its own preview first. |
| Line-range realignment after user typing | `_realignAllDiffAreasLines` | Take later | Graph nodes map to line ranges that must survive edits above them. This is a small pure function; reimplement it in `extensions/opaque-graph`. |
| Search/replace fuzzy apply | `_instantlyApplySRBlocks`, `findTextInCode` | Do not take | The graph knows the exact ranges it owns. Matching code by text invites wrong edits. |
| High-priority keybinding weight | `keybindingsRegistry.ts`, `VoidExtension = 605` | Do not take | It needs a VS Code edit. Extension keybindings are enough for Opaque. |
| Own settings service and settings pane | `voidSettingsService`, `voidSettingsPane.ts` | Do not take | Extension `contributes.configuration` already gives settings, storage and a UI. |
| Main-process services and IPC channels | `code/electron-main/app.ts`, `electron-main/` | Do not take | Needed for node modules and local LLM calls. Opaque has no such need. |
| Branding and data-folder keys | `product.json` | Take later | Only when Opaque ships branded builds. The gallery key is already done and listed in `opaque/OPAQUE_CHANGES.md`. |
| Trusted link domains | `product.json`, `linkProtectionTrustedDomains` | Do not take | Opaque has no own domain to trust yet. |
| `findDiffs` helper | `browser/helpers/findDiffs.ts` | Take later | A small diff routine could show which graph lines changed. Reimplement rather than copy; it is Apache-2.0 code, not MIT. |

## 9. Licence

- Void's own files carry a header saying "Copyright 2025 Glass Devtools, Inc." and Apache License 2.0. `LICENSE.txt` is the Apache 2.0 text.
- The VS Code base stays MIT; `LICENSE-VS-Code.txt` repeats Microsoft's MIT licence.
- There is no `NOTICE` file at the repo root.
- If Opaque copies a Void file, keep its copyright header and the Apache 2.0 notice, add the file and copyright to Opaque's third-party notices, and mark the file as modified. Apache 2.0 code can ship inside an MIT project, but the copied file stays Apache 2.0.
- Prefer reimplementing the idea. The patterns above are small, and a rewrite avoids both the licence bookkeeping and Void's heavy machinery.
