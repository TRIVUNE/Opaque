---
name: verify-opaque
description: "Prove a change to Opaque (our fork of Code - OSS with a graph view of code) in the running desktop app. Use after any change under src/vs/workbench/contrib/opaque/ or extensions/opaque-*: it launches a clean Opaque, drives it over CDP with Playwright like a user (open a file, toggle the graph, add code boxes), captures screenshots and a result.json, and cleans up."
---

# Verify Opaque

Surface: the Opaque desktop window (Electron). Drive it with Playwright over CDP, in TypeScript. Never drive an instance this skill did not start: the user may run their own dev build.

All commands run from the repo root (`C:\Users\Rog\Programming\Opaque`). Launching, driving and cleaning up need an unsandboxed shell (Bash tool: `dangerouslyDisableSandbox: true`). Use PowerShell for the `.ps1` scripts, or `powershell -ExecutionPolicy Bypass -File <script>` from Git Bash.

The skill sits on the upstream launcher `.agents/skills/launch/` and calls its scripts. It does not copy them.

## Launch

1. Make the build current. Skip only if nothing changed since the last build.
   - `pnpm run build-fast --client-only` after a change under `src/`.
   - `pnpm run build-fast` after a change under `extensions/opaque-*`.
2. Start a clean instance:
   `powershell -ExecutionPolicy Bypass -File opaque\.claude\skills\verify-opaque\scripts\start.ps1 -Label <short-name>`
   From an agent shell tool, start it in its own window and wait for `CDP ready` in its log: `Start-Process powershell -ArgumentList '-ExecutionPolicy','Bypass','-File','opaque\.claude\skills\verify-opaque\scripts\start.ps1','-Label','<short-name>' -RedirectStandardOutput .workers\verify-start.log`. The app inherits the shell's output, so any redirect or pipe in the same shell (`*>`, `| tail`) waits until Opaque closes. Never add `-WindowStyle Hidden`: Opaque is then hidden too and screenshots time out.
3. It prints the evidence folder, and the window is usable when it returns (the launcher waits for CDP). It also writes `<evidence>\run.json` and `.workers\verify\current.json` (`cdpPort`, `runDir`, `userDataDir`, `pid`, `logFile`, `scratch`, `workspace`, `evidence`).

What start.ps1 does, so you know the state you get:
- Makes `$env:TEMP\opaque-verify-<stamp>\` with a `workspace\` (a copy of `fixtures\`: `demo.ts`, `demo.py`, `demo.clj`) and a `seed\User\settings.json`. The seed turns off the start page, walkthroughs, tips, update checks, extension recommendations and the first-run onboarding dialog. It is NOT seeded from `~/.vscode-oss-dev`.
- Starts the app with `launch.ps1 --skip-prelaunch --disable-workspace-trust --source-user-data-dir <seed> -- <workspace>`. `--skip-prelaunch` means the build is whatever `out/` holds: build first.
- Only one run at a time: start.ps1 refuses while `current.json` exists. Run stop.ps1 first.

## Doctor

Read-only. Run it first, and whenever a journey behaves oddly:

`powershell -ExecutionPolicy Bypass -File opaque\.claude\skills\verify-opaque\scripts\doctor.ps1`

It prints one line per check (OK or FAIL) and exits 1 if any fails: the profile is a throwaway under TEMP (not `~/.vscode-oss-dev`); an `Opaque.exe` (or `Code - OSS.exe`) process has our `runDir` in its command line; CDP answers on our port; `out\vs\workbench\contrib\opaque\` is not older than `src\vs\workbench\contrib\opaque\` (otherwise: `stale build: run pnpm run build-fast --client-only`).

## Drive

Journeys are TypeScript on `playwright-core` (resolved from the repo `node_modules`). Node 24 runs `.ts` directly:

- `node opaque/.claude/skills/verify-opaque/journeys/open-graph.ts`
- `node opaque/.claude/skills/verify-opaque/journeys/code-box.ts`
- `node opaque/.claude/skills/verify-opaque/journeys/code-box-languages.ts`
- `node opaque/.claude/skills/verify-opaque/journeys/drag-box.ts` (drags a box; checks 1:1 follow, kept place, Escape; ends in the text editor)
- `node opaque/.claude/skills/verify-opaque/journeys/context-menu.ts` (right-click menus; Add Code Box Here keeps the box at the click; Delete; double-click edits a box; Ctrl+S in the graph; Alt+Enter; ends in the text editor)
- `node opaque/.claude/skills/verify-opaque/journeys/pan.ts` (the graph's look; panning 1:1 and gliding after a flick; a still click clears the selection)
- `node opaque/.claude/skills/verify-opaque/journeys/zoom.ts` (the zoom card, Ctrl+wheel around the pointer, the keys = - 0, a code box at 200 %, Show Code)
- `node opaque/.claude/skills/verify-opaque/journeys/group-boxes.ts` (a loop and an if/else drawn inside their boxes)
- `node opaque/.claude/skills/verify-opaque/journeys/plan-graph.ts` (a Markdown plan as a read-only graph: headings as group boxes, ticked items faded, N adds nothing; then the real `PLAN.md`)
- `node opaque/.claude/skills/verify-opaque/journeys/workspace-graph.ts` (Show Workspace Graph: folders as group boxes, imports as cords; double-click a folder, then a file opens as text)
- `node opaque/.claude/skills/verify-opaque/journeys/terminals.ts` (four PowerShell terminals in a 2 by 2 grid; `pnpm run build-fast` builds the extension)
- `node opaque/.claude/skills/verify-opaque/journeys/panel-terminals.ts` (the panel's terminal: Ctrl+Shift+D and Ctrl+Shift+E split it into a 2 by 2 grid, Ctrl+Alt+Left moves focus, Ctrl+Shift+Enter zooms one pane and back to the same grid; start the app with `OPAQUE_TERMINAL_SESSION=opxtrial`)
- `node opaque/.claude/skills/verify-opaque/journeys/terminal-reopen-size.ts` (a kept PowerShell after Opaque closes and opens: the typed line sits right after the prompt; `B28_VARIANT` = `panel`, `multiplexer`, `window` or `hidden`; starts its own Opaque runs on session `opxtrial`)
- `node opaque/.claude/skills/verify-opaque/journeys/terminal-reboot.ts` (a PC restart, faked by stopping the `opxtrial` server: PowerShell and Git Bash come back in the folder they moved to, under their old screen; starts its own Opaque runs)
- `node opaque/.claude/skills/verify-opaque/journeys/terminal-keep-switch.ts` (the switch for kept terminals: off keeps no shell and stays off after a reopen; on keeps the next one; the list shows it with folder and memory, and its stop button ends it; starts its own Opaque runs on session `opxtrial`)
- `node opaque/.claude/skills/verify-opaque/journeys/brand.ts`
- `node opaque/.claude/skills/verify-opaque/journeys/look.ts`
- `node opaque/.claude/skills/verify-opaque/journeys/recommended.ts` (downloads 3 extensions from Open VSX; a few minutes)

Each journey attaches to the instance in `current.json`, runs, writes screenshots and `<name>.result.json` to the evidence folder, prints the result, and exits non-zero on failure. Run them in the unsandboxed shell.

Shared steps live in `scripts/opaque.ts`: `connect`, `dismissFirstRun`, `runCommand`, `openFile`, `toggleGraph`, `readBoxes`, `addCodeBox`, `saveFile`, `readWorkspaceFile`, `shot`, `check`, `runJourney`. A new journey is a file in `journeys/` that calls `runJourney(name, async (page, result) => { ... })`.

Stable handles (a selector may change upstream: if one fails, look at a screenshot, not at old notes):
- Open a file: Ctrl+P, type the name, Enter. Tab: `.tab[data-resource-name="demo.ts"]`.
- Toggle graph: Ctrl+Alt+G with the cursor inside a function (click a `.monaco-editor .view-line` in it). Graph root `.opaque-graph-editor` (focusable), boxes `g.box`.
- Graph keys: N adds a code box (`.new-box`), P sets ports, Ctrl+Enter or Escape closes the code box.
- Type into the code box with one `keyboard.press` per character (`Space` for a space). `fill` does not work in Monaco.
- Wait for what a user sees (a tab, a box count, an element). No fixed pauses.

The feature map is the recipe book: read `features/README.md`, then the file of the feature you changed. A proof that drives one entry point is incomplete when the map lists others. Journeys exist for `open-graph`, `code-box`, `brand` and `look`; the other features (`ports`, `cords`) are mapped but have no journey yet: drive them by hand with the same helpers.

## Evidence

Evidence goes in `.workers\verify\<stamp>-<label>\` (git ignores `.workers/`). It survives cleanup. It holds `run.json`, `*.png` screenshots (2x device pixel ratio), and `<journey>.result.json` (steps done, what was seen, passed or failed, failure text).

Proof standards:
- Use the real user path: keys and clicks, not internal commands or setters.
- Capture the action and the state after it, not only the final screen: a screenshot per step.
- Check side effects on disk: `readWorkspaceFile` compares the saved file with the exact expected text.
- Open at least one screenshot and look at it before you claim a pass.
- A failed check is a failure. Never loosen a journey to make it pass; write the reason in the feature's Gotchas.

## Cleanup

`powershell -ExecutionPolicy Bypass -File opaque\.claude\skills\verify-opaque\scripts\stop.ps1`

It stops every process whose command line holds this run's `runDir` (Opaque's processes are `Opaque.exe`), then calls the launcher's `cleanup.ps1 -RunDir <runDir>` to remove the run folder. It deletes the scratch folder, removes `current.json`, keeps the evidence and prints its path. Run it after every attempt, failed or not. Never stop processes by name.

## Helpers

| Script | Use |
| --- | --- |
| `scripts/start.ps1 -Label <name>` | Clean launch, prints the evidence path. |
| `scripts/doctor.ps1` | Read-only health check, exit 1 on a failure. |
| `scripts/stop.ps1` | Stop this run, delete scratch, keep evidence. |
| `scripts/opaque.ts` | Shared Playwright steps for journeys. |
| `journeys/*.ts` | One command each, see Drive. |
| `fixtures/` | Files copied into the scratch workspace at start. |

Reused from the launcher (called, never copied): `launch.ps1`, `cleanup\cleanup.ps1`.

## Known traps

- The app's process is `Opaque.exe`, not `Code - OSS.exe`. The launcher's `cleanup.ps1` only stops `Code - OSS.exe`, so `stop.ps1` first stops every process whose command line holds this run's unique `runDir`, then calls `cleanup.ps1` to remove the run folder.
- Keys typed into the new code box before it has focus are lost: `addCodeBox` waits for `.new-box .monaco-editor.focused`.
- `current.json` is written by PowerShell 5.1 with a BOM; `opaque.ts` strips it.
- The first-run onboarding dialog ("Continue without Signing In", "Get Started") should not show with the seed settings. `dismissFirstRun` still clicks them with short timeouts, then presses Escape twice.
- Code OSS cannot start in a sandboxed shell on Windows.
- The window title shows `Opaque verify <label>` (the launcher's session title).
- Screenshots can hang ("page.screenshot: Timeout") while scripts still run: the GPU shows no frames, for example when the display sleeps. `Page.captureScreenshot` with `fromSurface: false` still returns. Wake the display and run again; do not drop the screenshots.
- Installing an extension may open a file of the workspace (Python opened `demo.py`), which hides the start page: click the Start tab again.
