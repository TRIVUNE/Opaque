# herdr: what it does and what OPX takes from it

Source: `C:\Users\Rog\Programming\terminals\herdr` (user, 2026-12-16), three repos, all **Apache 2.0**: code and data may be taken with their headers, listed in `opaque/THIRD_PARTY.md`.

- `herdr-master`: the first herdr, a terminal program (Rust, one binary) that splits panes and marks each agent working, blocked or idle.
- `herdr-core-master` (`hc`): a server that runs terminals and agents and keeps them alive when the window closes. It draws nothing. Windows x64 is supported.
- `herdr-app-master`: a desktop window (Rust, GPUI) over `hc`: spaces, tabs, panes, an agents sidebar, mods written in TypeScript.

What was read (about 800 lines of about 198,000 outside `vendor/`): the three READMEs; `herdr-core/src/status.rs` lines 1 to 140; `notes.rs` lines 1 to 200; `herdr-master/src/detect/mod.rs` lines 1 to 60; `detect/manifests/claude.toml` lines 1 to 80; `integration/assets/claude/herdr-agent-state.sh` lines 1 to 80; the hook list in `integration/claude_settings.rs`; `herdr-app/defaults/AGENTS.md` lines 98 to 215. Not read: the rest, including the GPUI window code, the network code and the tests.

## The core idea: every agent has one status word, and the user never hunts for the stuck one

1. **Four words** (`status.rs`, app `AGENTS.md`): `working`, `blocked`, `idle`, `done`. `done` means it finished while the user looked elsewhere; it turns `idle` once they look. `blocked` may say why: `permission`, `question` or `auth`. A working or blocked agent may give a progress from 0 to 100.
2. **Groups take the most urgent word**: blocked > done > working > idle, for a tab and for a space.
3. **Where the word comes from**, in this order:
   - The program says it, with the escape code OSC 7501 (`state=…:kind=…:progress=…:app=…:title=…:msg=…`, title and message in base64). A report replaces the last one. Child records (a trust dialog before the session starts) count when they are `blocked`.
   - Otherwise herdr reads the bottom of the screen and matches one pattern file per agent: `herdr-master/src/detect/manifests/*.toml`, 22 agents (Claude, Codex, OpenCode, Cursor, Gemini, Copilot, Grok, Kiro, Kimi, Antigravity, Muse, Pi and others). Each rule has a region (`osc_title`, `bottom_non_empty_lines(12)`, `last_non_empty_above_prompt_box`), regexes, `not` guards and a priority. Example: Claude is working when the window title starts with its spinner.
   - Terminal output activity is the main sign of `working`; the screen patterns decide `blocked` and `idle`.
4. **Hooks only for resume**: herdr writes a hook into Claude's `settings.json` at `SessionStart`. The hook sends the agent's session id and transcript path to herdr over its socket, so after a restart herdr can start `claude` again on the same session. Programs that support OSC 7577 (Rex's resume code) say how to resume them.

## Other ideas

- **Terminals outlive the window** (`hc`): closing the window leaves them running; after a reboot the layout comes back, and agents that can resume do; others get a shell in their last folder. The original command is never run again.
- **Agents start agents**: `hc run` records the parent. When a child is blocked, errors or ends, `hc` types a short note into the parent (`<hc>t7 reviewer is blocked (permission). See: hc read t7</hc>`), only when the parent is live and not blocked itself, so typing cannot answer a dialog (`notes.rs`).
- **Names**: an unnamed space is named after its first terminal's repo or folder and follows it; a tab is named by its place (1, 2, …) until renamed. A tab can be put away ("settled") and comes back when an agent in it needs the user.
- **Peek**: a sub-agent with no pane opens over the current tab; Keep gives it a pane.
- **Several machines in one window**: one agent list for this computer and saved SSH machines, addresses like `vps/t7`.
- **No status row**: the agent count sits in the Agents heading; pane headers show the git branch.

## For OPX

- **S4 (status)**: take herdr's four words, the urgency order and the `done` → `idle` rule. Chats in the Agents window get the word from the engine's own events (no screen reading). Agent terminals (`newAgentTerminal`) need the screen patterns: the 22 TOML files are data under Apache 2.0 and can be taken as they are, with credit.
- **S2 (terminals)**: names by place, rename, settle, pane header with the branch.
- **Restart**: VS Code's persistent terminals keep the process while OPX runs; herdr's `SessionStart` hook idea gives resume after a reboot (`claude --resume <id>`).
- **S7 (machines)**: one agent list across machines.
- **Open choice**: use `hc` itself as OPX's terminal server (it is made for other apps, Apache 2.0, Windows x64) instead of copying its ideas. It would be an outside program to install, as T3 Code was.
