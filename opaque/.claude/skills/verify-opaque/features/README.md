# Opaque verification map

This directory is the maintained source for verifying the user-facing behavior of Opaque. Read the index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Start with `scripts\start.ps1 -Label <name>`: a clean throwaway profile and a scratch workspace holding `demo.ts`, `demo.py` and `demo.clj`.
- Run `scripts\doctor.ps1` and require every line OK.
- The build must be current: `pnpm run build-fast --client-only` (or `pnpm run build-fast` after a change under `extensions/opaque-*`).
- Never drive an instance this skill did not start.

## Driving conventions

- Start each recipe from the freshly started state, or say what it needs.
- Use the helpers in `scripts/opaque.ts`. Prefer stable handles: `.opaque-graph-editor`, `g.box`, `.new-box`, `.tab[data-resource-name]`.
- Keys, not commands: open files with Ctrl+P, toggle with Ctrl+Alt+G, add boxes with N.
- Wait for what a user sees. A short settle after typing is the only fixed pause allowed.
- Screenshots come at 2x device pixel ratio.

## Proof and skip reporting

- Capture the action and the resulting state: a screenshot per step.
- Verify side effects on disk with `readWorkspaceFile`.
- Report an unreachable path with the attempted step and the unmet precondition. Do not report a skipped entry point as verified through another path.
- Evidence is kept by `stop.ps1`.

## Feature entry contract

Each feature file starts with an H1 and one paragraph, then four H2 sections in this order: `Sub-features`, `How to get to it (user POV)`, `Driving it with Playwright`, `Gotchas`.

## Features

- [Open the graph](./open-graph.md) toggles the graph of the function at the cursor and back. Journey: `journeys/open-graph.ts`.
- [Code box](./code-box.md) adds a line of code as a box with N. Journey: `journeys/code-box.ts`.
- [Ports](./ports.md) names a box's inputs and outputs with P. No journey yet.
- [Cords](./cords.md) joins boxes by dragging from an outlet to an inlet. No journey yet.
- [Look](./look.md) checks the Opaque Classic colours by sampling pixels. No journey yet.
