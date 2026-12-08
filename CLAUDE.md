# Opaque — notes for Claude

Opaque is a **fork of Code - OSS (as Cursor is) built for audio and video programming**: code like in VS Code;
patch, play and see it live like in Max (R282–R288 in `opaque/docs/PLAN.md`, 2026-12-08). A box in a patch is a
module source file. The C++ engine (`opq`) is not in this repo: the fork starts it as its own process and talks
to it over a local pipe (R285).
The plan, its decisions and checkboxes: `opaque/docs/PLAN.md` (the only plan). R282–R288 win over older
decisions. Tick a box only when the step is done and tested.

## Map (grep here first)
- `opaque/docs/`: PLAN.md, design notes per topic, `research/` (reference-app findings). They came from the old
  C++ repo: paths like `engine/`, `app/src/` and `cli/` there mean that repo, not this one.
- `extensions/opaque-*`: all Opaque features, as built-in extensions (R284).
- Everything else is upstream VS Code. For its layout and coding rules read `.github/copilot-instructions.md`
  before changing `src/`, `build/` or an upstream extension.
- Skip unless the task needs them: `node_modules/`, `out*/`, `.build/`, `extensions/*/node_modules/`,
  `test/` and `src/` areas the task does not touch.

## Rules
- **Small fork diff (R284).** Change VS Code's own files only for: product name and icons (`product.json`), Open
  VSX as the gallery, no Microsoft telemetry, the bundled engine, default layout and start screen, Max-style top
  menus. List every change outside `extensions/opaque-*` in `OPAQUE_CHANGES.md`. Everything else goes in
  `extensions/opaque-*`.
- **Upstream:** remote `upstream` = microsoft/vscode. Take new VS Code releases by merge only.
- **Base split:** VS Code is the base for code, files, Git, terminal, debugging, settings and keys. **Max 9 and
  plugdata are the base for patching, objects, the inspector, menus and help patches**: every plan, task and
  review states what Max 9 and plugdata do and how Opaque matches it. Max 9: `C:\Program Files\Cycling '74\Max 9`;
  plugdata: `C:\Program Files\plugdata`.
- No Microsoft branding, Marketplace or telemetry: Code - OSS is MIT, the Microsoft product around it is not.
- Never copy code, text or images from Max, Atelier, CDP, plugdata (GPL), SuperCollider (GPL) or Warp. Ideas and
  behaviour only.
- **Always decompile to understand the architecture** of closed reference apps (user rule, 2026-11-20), even
  when nothing is taken. Decompiled output stays in the scratchpad. Findings go to `opaque/docs/research/` as
  architecture descriptions in our own words, never as code. For open-source apps (SuperCollider, plugdata, Pd)
  read the source instead. The user's own projects (Inharmonics, the Trivune site) may be reused.
- Opaque code here is TypeScript. Throwaway scripts go in the scratchpad, not the repo.
- Ask once per session before opening windows (the dev build of Opaque, worker terminals, other apps); a yes
  covers the session.
- Reuse before writing: search for an existing helper, service or type first, in VS Code's `src/` too. Add a
  dependency only when it is really needed.

## Build and test (Windows)
- Node.js from `.nvmrc`; pnpm only (version pinned in `package.json`), never npm or yarn. `pnpm install` once.
- Build: `pnpm run build-fast --client-only` (client only) or `pnpm run build-fast` (with extensions).
- Built-in extensions only: `pnpm run gulp compile-extensions`.
- Run the dev build: `scripts\code.bat`.
- Unit tests: `scripts\test.bat --grep <name>`; integration tests: `scripts\test-integration.bat`.
- Lint changed files: `pnpm run oxlint <files>`. Layer check only when imports between layers change:
  `pnpm run valid-layers-check`.

## Workers (OpenCode)
- Workers write the code; Claude plans, writes the task, reviews the diff and runs the "done when" check.
- Every task names its exact files and says "read only these files": VS Code is too large to explore.
- Every task ends with: no helper files (.bat/.ps1/.js/notes) in the repo. After each worker, check
  `git status` for debris and delete it.
- Known worker failures: it invents VS Code services and APIs (build, then grep); it reports "all tests pass"
  without running them (run them); it loops on "oldString and newString are identical" (stop it).
