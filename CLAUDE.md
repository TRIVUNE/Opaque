# Opaque — notes for Claude

Opaque is a **fork of Code - OSS (as Cursor is) that adds a graph view of code**: any function can be seen and
edited as boxes joined by cords, beside the normal text editor, for any kind of project. The code is the only
truth; the graph is drawn from it and graph edits are text edits. The editor is named
**Opaque** (command `opaque`). **OPX** (command `opx`) is the coding agent, our version of OpenCode, not built yet
(user, 2026-12-17; older notes say OPX for the editor). No audio, video, engine or the earlier, separate "opx" idea for now
(user, 2026-12-08): do not bring them into plans, tasks or reviews. Later: an audio engine (its notes are kept
in `opaque/docs/`) and a visual engine (reference: TouchDesigner).
The plan, its decisions (D1–D18) and checkboxes: `opaque/docs/PLAN.md` (the only plan). Tick a box only when the
step is done and tested.

## Map (grep here first)
- `opaque/docs/PLAN.md`: the plan. The other files in `opaque/docs/` are kept for the later audio engine: do
  not use them for the graph view.
- `extensions/opaque-*`: all Opaque features, as built-in extensions (`extensions/opaque-graph` first).
- `C:\Users\Theodor\Desktop\Inspiration\`: `vscodium-master` (MIT) and `void-main` (Apache 2.0), forks to learn
  from (Step 2.b). Their code may be taken: keep its headers and list it in `opaque/THIRD_PARTY.md`.
- Everything else is upstream VS Code. For its layout and coding rules read `.github/copilot-instructions.md`
  before changing `src/`, `build/` or an upstream extension.
- Skip unless the task needs them: `node_modules/`, `out*/`, `.build/`, `extensions/*/node_modules/`,
  `test/` and `src/` areas the task does not touch.

## Rules
- **Small fork diff (D16).** Change VS Code's own files only for: product name and icons (`product.json`), Open
  VSX as the gallery, no Microsoft telemetry, default layout and start screen. List every change outside
  `extensions/opaque-*` and `src/vs/workbench/contrib/opaque/` in `opaque/OPAQUE_CHANGES.md`. Everything else goes in
  `extensions/opaque-*`, or in `src/vs/workbench/contrib/opaque/` when it must be built in (D22: the graph editor; D23:
  the Opaque stylesheet), loaded by one import line.
- **No merge conflicts with VS Code releases.** New Opaque files go only in `opaque/`, `extensions/opaque-*` or
  `src/vs/workbench/contrib/opaque/` (upstream has none of them), never at the repo root or in upstream folders. Before editing an upstream file, prefer
  an extension API or a contribution point; if the edit is unavoidable, keep it to a few lines.
- **Upstream:** remote `upstream` = microsoft/vscode. Take new VS Code releases by merge only.
- No Microsoft branding, Marketplace or telemetry: Code - OSS is MIT, the Microsoft product around it is not.
- Only permissive code (MIT, BSD, Apache, ISC, Unlicense, CC0; user, 2026-12-08) enters the repo.
- Opaque code here is TypeScript. Throwaway scripts go in the scratchpad, not the repo.
- Ask once per session before opening windows (the dev build of Opaque, worker terminals, other apps); a yes
  covers the session.
- Reuse before writing: search for an existing helper, service or type first, in VS Code's `src/` too. Add a
  dependency only when it is really needed. The graph view reads every language through Tree-sitter
  (`@vscode/tree-sitter-wasm` is already a dependency); never add a reader that works for one language only.

## Build and test (Windows)
- Node.js from `.nvmrc`; pnpm only (version pinned in `package.json`), never npm or yarn. `pnpm install` once.
- Build: `pnpm run build-fast --client-only` (client only) or `pnpm run build-fast` (with extensions).
- Built-in extensions only: `pnpm run gulp compile-extensions`.
- Run the dev build: `scripts\code.bat`.
- Prove a change in the running app with the `verify-opaque` skill: `opaque/.claude/skills/verify-opaque/SKILL.md`.
- Unit tests: `scripts\test.bat --grep <name>`; integration tests: `scripts\test-integration.bat`.
- Lint changed files: `pnpm run oxlint <files>`. Layer check only when imports between layers change:
  `pnpm run valid-layers-check`.

## Agent skills

### Issue tracker

GitHub Issues on `TRIVUNE/Opaque` (never `microsoft/vscode`), through `gh`. See `opaque/docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `opaque/docs/agents/triage-labels.md`.

### Domain docs

Single-context: `opaque/GLOSSARY.md` and `opaque/docs/adr/`. See `opaque/docs/agents/domain.md`.

## t_stack is how we build and ship (user, 2026-12-15)
- Take every feature, bug fix, refactor and speed task through the seven t_stack workflows: Plan, Design, Build,
  Test, Review, Deploy, Maintain. Load the `t_stack` skill and follow the t_stack section of the global CLAUDE.md.
- A change of a few lines skips them: make the change in the session, run the check, commit. No agents.
- Opaque's own tools in those workflows. Plan: `opaque/docs/PLAN.md`, `opaque/GLOSSARY.md`, `opaque/docs/adr/`.
  Test: the `verify-opaque` skill. Deploy: a local commit; nothing is pushed unless the user asks.
- Before any t_stack agent starts, send one line per agent: role, task, model, effort, why. Mark your suggestion.
  Start only after the user says yes or names other models. A yes covers that task only.
- Suggested models (start from these, change one when the task needs it, and say why):

| Role | Model, effort |
| --- | --- |
| Code: feature, refactor, bug fix, speed | Sonnet, medium |
| Measured loop (hillclimb) | Sonnet, low |
| Judgment and prose | Sonnet, medium |
| Reading and wide search (swarm) | Haiku, low |
| Competing designs (arena), and their judge | Sonnet, low |
| Review (interrogate): routine change | Sonnet, medium |
| Review: security, data loss, bug across layers | Opus, medium |
| Driving the app to verify | Sonnet, low |

## Workers (OpenCode)
- Workers write the code; Claude plans, writes the task, reviews the diff and runs the "done when" check.
- Every task names its exact files and says "read only these files": VS Code is too large to explore.
- Every task ends with: no helper files (.bat/.ps1/.js/notes) in the repo. After each worker, check
  `git status` for debris and delete it.
- Known worker failures: it invents VS Code services and APIs (build, then grep); it reports "all tests pass"
  without running them (run them); it loops on "oldString and newString are identical" (stop it).
