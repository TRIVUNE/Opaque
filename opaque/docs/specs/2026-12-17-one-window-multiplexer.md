# One Opaque window: the Multiplexer is VS Code's terminal, kept alive by hc

Status: direction approved by the user 2026-12-17, trial done the same day. This is the only task list for the Multiplexer. It replaces the task list of `2026-12-16-multiplexer-design.md`; that file still describes the bar of chips, the inbox and the icons. Decision: ADR 0010.

## Names (user, 2026-12-17)

- **Opaque** is the editor: our VS Code with the graph view and the Multiplexer. Its command is `opaque` (`opaque .` opens a folder).
- **OPX** is the coding agent: our OpenCode, in any terminal, with or without Opaque. Its command is `opx` (`opx --continue`).
- This replaces "the app is named OPX" (2026-12-08). Older files still say OPX for the editor.

## What the user asked for (2026-12-17)

1. One window. The `Code | Multiplexer` switch swaps the middle and the bottom. Code: text editor in the middle, terminals below. Multiplexer: terminals in the middle, text editor below. The button that hides the bottom hides whatever is there.
2. Every option of VS Code's terminal stays: PowerShell, Git Bash and the other shells, the `+` menu, split, kill, the `...` menu, the Problems, Output, Debug Console and Ports tabs.
3. Terminals do not end with Opaque. After closing and opening, the same terminals and groups are there.
4. A Terminals icon at the left, beside Source Control: this project's terminals in groups, usable in both modes, movable like any view. A group is the panes seen together. A click shows the terminal without switching mode.
5. Each terminal can be renamed and given a colour. While an agent runs in it, it shows that agent's icon.
6. Files open in the editor, wherever it is. The user can dock them elsewhere.
7. Source control like GitHub Desktop, one copy for everything: VS Code's own, plus the GitHub Pull Requests extension. T3's right panel goes when that works.
8. VS Code's own terminals (tasks, debugger, extensions) are not hidden.

## What the trial proved (2026-12-17, dev build, throwaway profile, separate hc server)

Code: branch `prototype/terminals-on-hc`. Scripts: `.workers/proto-agents/hc-terminals.cjs` and `hc-speed.cjs`.

| Question | Result |
| --- | --- |
| Do PowerShell and Git Bash run in hc inside VS Code's terminal? | Yes, with VS Code's command marks (OSC 633) |
| Does hc slow down typing? | No: 17.4 ms from key to text, 17.3 ms without hc (median of 60) |
| Does hc slow down output? | 20,000 lines: 3.3 s, 2.9 s without hc (median of 5) |
| Splits to the right and down? | Yes, in VS Code's own grid (`base/browser/ui/grid`) |
| The swap? | Yes, with VS Code's own commands: panel on top, hide the editor |
| Name, colour, Claude icon? | Yes; VS Code has all three, and they are back after Opaque is opened again |
| Opaque closed and opened | All terminals were still running and came back in their group; the split-down shape became side by side, because VS Code saves only the order |
| The hc server stopped and started (what a PC restart does) | A kept terminal came back in its folder, but as PowerShell instead of Git Bash, and without its old text |

Not tried: Claude after a server stop, dragging panes, tasks and the debugger beside hc terminals.

## How it is built

- **hc under the terminal.** `AliveTerminalInstanceService` (ours, registered after VS Code's `TerminalInstanceService`, which it extends) changes what a normal terminal starts: `cmd /c "<start program> & hc attach <name>"`. The start program asks hc for the shell with Opaque's whole environment (`terminal.run`; the command `hc run` would use the server's old environment). If the name is taken, the shell is still alive, and it only clears the old text that VS Code put back. So one launch line starts, reattaches, and starts again after a PC restart. The name is VS Code's own shell integration nonce, which VS Code already saves with each terminal. Tasks, the debugger, hidden and extension terminals stay on VS Code's own runner; without hc, all do.
- **The shell's start options** (VS Code's command marks) are added by the start program, because VS Code adds them only to a shell that it starts itself.
- **Ending.** Killing a terminal ends its program in hc; closing the window or Opaque does not. The launch line is for Windows; on Mac and Linux terminals are VS Code's own until someone can test them.
- **Splits.** Our tiles replace `SplitPaneContainer`, on VS Code's grid. This needs about 3 lines in `terminalGroup.ts`, listed in `OPAQUE_CHANGES.md`. The shape is saved beside VS Code's own terminal layout.
- **After a PC restart** Opaque starts the shell again itself, from its saved profile and folder. `hc keep` is not enough on Windows.
- `extensions/opaque-terminal` opens terminals as editor tabs by default (2026-12-08). The default becomes the terminal panel.

## Tasks

Each ends with a check in the real app, a local commit, and a stop for the user's input. The old number is in brackets.

**Built earlier:** one T3 source (1), names and look (2). **Removed:** chat in a pane (3). **Being replaced:** T3's right panel (4).

1. **Terminals that stay alive** (7). Every shell of the `+` menu runs on hc. *Check:* PowerShell, Git Bash and a running `claude` go on after Opaque is closed and opened; a task and a debug session work as before; killing a terminal ends its program.
   **Done 2026-12-17.** In the real app: PowerShell, Git Bash and `claude` go on after closing and opening; split, kill, relaunch, a task and a debug session work; settings reach the shell. A new terminal takes about 1.4 s, 1.0 s without hc (median of 5). Already there for task 5: after the hc server was stopped, Git Bash came back as Git Bash; its old text did not. Windows only; elsewhere VS Code's own terminals are used. Open: B28.
1b. **The names** (new, user, 2026-12-17). The editor becomes Opaque everywhere: `product.json` (name, command, data folders, link protocol, Windows, macOS and Linux names), `update-vscode.ts`, our own texts, the check scripts, the glossary and `CLAUDE.md`. T3's copy in `opaque/agents` is not renamed: task 7 removes it. Settings already made under the old name move along. *Check:* the window, the taskbar, the installed-programs name and `opaque .` say Opaque; `opx` is free for task 17; the settings are still there.
   **Done 2026-12-17.** Window title, start page, command names and `Opaque.exe` say Opaque; no OPX on the screen. The settings were copied to the new folders (`~/.opaque*`); the old ones stay. Kept under the old name until task 7 removes T3: `~/.opx/agents`, `opx:` messages and labels. A port comment is written `opaque in(...) out(...)`; `opx in(...)` is still read. `opaque .` and the installed-programs name are set in `product.json` but not tried: they need an installer build.
2. **Splits in both directions** (7). Split Down beside Split, drag a pane, zoom a pane; the shape is saved. *Check:* a shape of 4 panes is the same after closing and opening.
   **Done 2026-12-17.** The panel's terminal groups sit on VS Code's grid (`src/vs/workbench/contrib/opaque/browser/terminal/`, 3 lines in `terminalGroup.ts`). In the real app: Ctrl+Shift+D and Ctrl+Shift+E split right and down, Ctrl+Alt+arrows move focus, Ctrl+Alt+Shift+arrows resize, Ctrl+Shift+Enter zooms, a pane dragged to any side lands there, a shape of 4 panes is the same after closing and opening, a killed pane closes its gap (journey `panel-terminals.ts`). Terminals in the editor keep the keys of the opaque-terminal extension. Not tried: the panel on the side of the window, the Split Down icon in its title.
3. **The switch in one window** (11). *Check:* both ways in under 100 ms, with a file open; the bottom button hides the editor in one mode and the terminals in the other; the mode is remembered for each project.
   **Done 2026-12-18.** The switch is the panel's move between bottom and top: the panel and the editor swap places and heights in one layout, and the part at the bottom stays shown or hidden. The 100 ms target became "at most 3 frames slower than VS Code's own Move Panel" (user, 2026-12-18): both do the same work, and 86 ms of it is the terminal's forced reflow. Measured: switch 145 ms against 120 ms for Move Panel (median), first run of each side 150-600 ms while VS Code waits for the extension host. In the real app: Ctrl+J and the bottom button hide the editor in the Multiplexer and the panel in Code, with the right icon; the mode and the heights are kept per project (B33); a side panel, a justify, left or right alignment, a hidden bottom with a focused terminal and 10 fast clicks work (B34-B36; journeys `mode-switch.ts`, `mode-switch-edges.ts`). A top panel always sits above the editor, also with another alignment. Not covered: a project closed with the editor hidden in the Multiplexer saves the full height.
4. **Terminals icon at the left** (2, 9). Groups with names, drag between groups, rename, colour, agent icon while it runs, and the state of the agent: working, waiting for you, done. *Check:* three agents show three icons and states in both modes; names and colours are there after opening again.
5. **After a PC restart** (7). The same shells in the same folders and groups; Claude goes on with its last chat. *Check:* hc stopped and started with PowerShell, Git Bash and Claude; then one real restart by the user.
6. **Source control like GitHub Desktop** (4b). Branch list on; the GitHub Pull Requests extension, tried first in a test profile. *Check:* change branch with open changes, stash, commit, undo, push and open a pull request on a test repository. The user signs in.
7. **Remove what is replaced** (4b). The second window, our own terminal page, T3's right panel. The agents pane in the IDE stays. *Check:* Opaque starts without the T3 engine; search finds no leftover.
8. **History** (4c). Past chats with Claude, Codex and the others by folder and date, with search; a click continues one in a terminal. *Check:* an old Claude chat goes on with its memory.
9. **Bar of chips** (5). VS Code's status bar, following the active terminal. *Check:* right for two panes on two branches; a chip moved and removed stays so.
10. **Inbox** (6). *Check:* one message each for a question, an end, a failure and a program that died; none for the pane in view; a Windows message while Opaque is behind.
11. **Look: Warp's terminal, icons, the rest of the Warp list** (8, 11, 14). *Check:* PowerShell and Claude beside the same two in Warp.
12. **Command input at the bottom**, if possible (15). *Check:* three commands in PowerShell; a full-screen program still works.
13. **One agents panel in the IDE** for Claude, Codex and the others; Copilot stays separate (10). *Check:* a message answered by each agent.
14. **Notes**, with ideas from Inkdrop and Obsidian (12). Own design first.
15. **The server, then the phone** (13). *Check:* the server stopped by the described way; a terminal opened from the user's phone.
16. **Neovim's text in the code and the terminals** (new, user, 2026-12-17). Opaque already has Neovim's colours, the block cursor and relative line numbers. What is missing is the text itself: the editor spaces its lines at 1.35 and the terminal at 1.0, and the terminal changes some colours for contrast (`minimumContrastRatio` 4.5). Make both the same: one font, size, weight and line height, and the theme's exact colours. Settings in `look.contribution.ts` only. First pictures of the same file in Opaque and in real Neovim, with 3 choices of font and line height (Cascadia Mono, JetBrains Mono, one more); the user picks. Real Neovim in a terminal pane is not a feature: `nvim` works in any terminal when it is installed, with no work from us (user, 2026-12-17). Opaque gives its own editor what people like in Neovim instead: its look (this task), its keys (vscode-neovim, off by default; W5/AG6 in `PLAN.md`) and its speed (task 20). Vim keys are not part of this task. *Check:* the same file in the editor, in a terminal and in Neovim, side by side in one picture.
17. **OpenCode in OPX, with our own look** (new, user, 2026-12-17). Built in, so it starts from the `+` menu and from the agents panel without its own installation. Licence checked 2026-12-17: MIT, Copyright (c) 2025 opencode, https://github.com/anomalyco/opencode, so changing, embedding and selling it is allowed; its licence text goes with OPX and it is listed in `THIRD_PARTY.md`. The name and logo are trademarks of Anomaly (https://opencode.ai/brand): OPX names it only as "Built with OpenCode", never as if they made or support OPX, and does not recolour the logo. First the user shows what must look different. Then the smallest way that gives it: (a) OpenCode's own theme files, plugins and server, no changed source; (b) only if that is not enough, our fork in its own repository, because OpenCode's is about 1 GB, with few changes, each one listed. *Check:* a chat in OPX's look beside the original; the licence is in the built app.
    **What the user wants changed** (2026-12-17): OPX's logo, OPX's red (`#e0201b`) and no OpenCode name on the screen; started in any terminal with `opx`, with the same options (`opx --continue`, `opx --session`, ...). Read in OpenCode 2.6.0: the colours are a theme file; the logo is text in `packages/tui/src/logo.ts`, drawn by `routes/home.tsx` with no place for a plugin to replace it. So the source must change in four places: logo, name on the screen, default theme, program name. The licence text and "based on OpenCode" stay in the about text and in `THIRD_PARTY.md`. Keep settings and sessions apart from a normal OpenCode on the same PC.
    **How: a recipe, not a copy** (user, 2026-12-17: our own, no conflicts, updates by itself, not the whole repository in here). OPX's repository holds only `opaque/opx-agent/`: our logo, our theme, the few replacements, the OpenCode version, and one script. The script takes the packages it needs at that version (the whole source is 301 MB, half of it the desktop app and website) into a build folder outside the repository, makes the changes, builds one `opx.exe` and tests it. There is no merge, so no merge conflict: a replacement that no longer fits stops the script with the name of the file, and the old `opx.exe` stays. OpenCode's own updater is switched off in ours, or it would put the original back. Needs the build program Bun 1.4.4.
    **The command** `opx` is free since task 1b. The agent keeps its own settings folder, apart from the editor's.
    **Risk:** OpenCode is moving its terminal program to Rust (`packages/cli-rs`, previews in December 2026), so the fork's changes may have to be made again there. Start this task when that is settled, or keep the changes to the four named above.
    **Claude Code beside it** (https://github.com/anthropics/claude-code, user, 2026-12-17; terms read the same day at https://code.claude.com/docs/en/legal-and-compliance): not open source ("All rights reserved"), and its repository holds plugins, mods and examples, not the program. No fork and no changed program. OPX runs the user's own installation unchanged in a terminal; each user signs in through Claude Code's own sign-in, never through OPX. Its look is changed only with what it offers for that: themes, the status line, plugins and mods. Shipping it inside OPX needs Anthropic's Commercial Terms, so OPX offers to install it instead. Before a public release: ask Anthropic about the Claude icon on terminals (task 4), since use of the logo needs written permission.
18. **Updates for VS Code and OpenCode** (new, user, 2026-12-17). Claude Code updates itself. For the other two, one command shows new releases and takes them in: VS Code with `opaque/scripts/update-vscode.ts` (exists; its weekly run is AU1 in `PLAN.md`), OpenCode by running the recipe of task 17 on the new version, once a week by itself; the new `opx.exe` replaces the old one only when its checks pass. VS Code on its own branch, with the tests and the terminal journey of task 2; nothing is pushed. *Check:* one real release of each taken in, all checks passed.
19. **Review and full check of 1 to 18** (16), then a commit. Task 20 comes after it.
20. **Speed: Opaque beside Neovim, OPX beside OpenCode** (new, user, 2026-12-17; the last task). Neovim is built from the source in `C:\Users\Rog\Programming\terminals\neovim-master` (Apache 2.0; ideas and measurements only, no code copied). Measured on this PC, 5 runs each, median: start time to a usable window or prompt, memory with the same 3 files open, typing delay (key to screen), opening a 10 MB file, scrolling it; then OPX against the OpenCode it is built from: start time, memory, time to the first answer shown. Why Neovim is fast, read in its source: one native program on one event loop (`event/loop.c`), a grid of cells where only changed cells are sent (`grid_line`), text in blocks backed by a swap file (`memline.c`), plugins loaded only when asked. Opaque cannot remove Chromium, so each gap gets its cause (with a profile or trace) and the smallest fix, kept readable: our extensions activated only when needed, nothing of ours on the typing path, less work at start. *Check:* a table of all numbers before and after the fixes; each gap closed, or its cause named and why it stays.

Tasks 1 to 7 are the new Multiplexer. Tasks 8 to 18 can change order; 16 needs nothing from the others.

## Risks

- VS Code's terminal code changes between releases; our tiles depend on it. Task 2 writes a journey test for them, to run after each merge of a VS Code release.
- The GitHub extension asks for VS Code functions that only some extensions may use. A packaged Opaque must allow it in `product-opx.json`.
- A program in hc uses memory until it is killed, also while Opaque is closed. Task 15 adds the way to see and stop them.
