# Agents space: what the code of the five programs teaches

Read 2026-12-16 in `C:\Users\Rog\Programming\terminals`, after the first design was made from docs and got T3 Code's main idea wrong. For each program: its core idea, the files read, and what it changes in OPX. The programs hold millions of lines; only the files named here were read, most of them by their types and comments, not line by line. Licences: `AGENTS_SPACE.md`. Warp is AGPL: ideas only.

## T3 Code: one place for every subscription

Read: `packages/provider-core/src/server/{driver,ProviderAdapter,auth}.ts`, `src/client.ts`, `packages/contracts/src/orchestrationV2.ts` (abilities), `apps/server/src/provider/{ClaudeAuth,CodexCliAuth,builtInDrivers}.ts`, `apps/web/src/providerInstances.ts`, the model picker's structure, `Sidebar.logic.ts` (status), `checkpointing/CheckpointStore.ts`, parts of `vcs/GitVcsDriver.ts`.

| What the code does | What OPX does |
|---|---|
| The unit is an account of a program, not a company | `AgentInfo.account`; the picker lists accounts (ADR 0004, 5) |
| Screens ask for an ability, never for a name | `AgentInfo.abilities` |
| Sign-in runs the maker's program in the background and shows its link and code in the app | The same, in the pane |
| Status has one fixed order: approval, question, offline, working, connecting, failed and unseen, waiting for background work, plan ready, finished and unseen | AG3 takes this order. "Finished" is shown only until it is seen |
| A finished turn with background work pending is "waiting", not "done" | The same in the list and in notifications |
| Going back uses hidden git snapshots made with a private index, so the user's staged files and branches stay untouched, and it refuses while another agent shares the folder | AG4: the same rules; Claude's own `rewind_files` is tried first |

## Warp: many sessions side by side, and it understands the agents in them

Read: `pane_group/tree.rs`, `tab_configs/tab_config.rs`, `terminal/cli_agent.rs`, `cli_agent_sessions/{mod,event/mod}.rs`, `terminal/model/block.rs` (the block's fields), the comments of `workspace/view/vertical_tabs.rs`, and the CLI agent specs.

| What the code does | What OPX does |
|---|---|
| A closed pane is hidden and kept alive for a while, so undo brings it back running | P8: the agent keeps running for 30 s after its pane closes; then it is resumed by its id |
| Helper agents get a pane that stays hidden until the user opens it | C20: a helper opens as a pane on request, never by itself |
| A layout is a flat list of panes with a type (terminal or agent), a folder, commands, the focused one, and blanks to fill in (branch, repository) | P4: `opaque-terminal`'s layout file gets `type: "agent"`, an account and a focused pane |
| Live status comes from the agent's own hooks; without them Warp shows no precise status instead of guessing | T2: an agent in a plain terminal shows "running" only, until its hooks are connected |
| Review comments go to the agent as `path L10-L14` plus "run git diff", not as pasted code | G7 and G1: places, not text. It saves the plan's limit |
| A block holds command, output, folder, branch, exit code, start and end | T1 shows these from VS Code's shell integration |
| In a tab of several panes, agents with a status come before plain terminals | L2 sorts the same way |

## Ghostty: calm, fast, and keys that can be layered

Read: `datastruct/split_tree.zig` (its documentation and functions), `config/Config.zig` (key sequences, key tables, splits, quick terminal, notifications), `input/Binding.zig` (all actions), `terminal/osc/parsers/semantic_prompt.zig`.

| What the code does | What OPX does |
|---|---|
| A key sequence waits for the next key without a time limit | N1: the Space menu stays open until a key or Escape |
| A named key table can be entered for one key or until left; outer keys keep working | N1 and N3: "resize" and "move" are tables that stay on until Escape |
| Zoom belongs to the tree of splits; resizing ends it, moving can keep it | P2: moving to another pane keeps the zoom and shows that pane |
| Moving goes to the nearest pane by place, not by order | N3 uses VS Code's focus left, right, above and below |
| The split tree never changes in place, so every layout can be undone | P8 covers a closed pane; a full layout history is not planned |

## Neovim: modes, and every key explains itself

Read: `runtime/lua/vim/_core/defaults.lua` (all default keys), `src/nvim/state.c` (the mode loop), `runtime/lua/vim/keymap.lua`, `vim_diff.txt`; the rest of the C code was not read.

| What the code does | What OPX does |
|---|---|
| Every key mapping carries a description beside it | N1: the menu is drawn from one table of key, command and description. No second list to keep in step |
| `]` and `[` always mean next and previous: `]d` problem, `]q` result, `]b` buffer; a capital goes to the last or first | N7 uses the same letters, and adds `]a` for the next agent that needs you |
| One loop for all modes: check, read a key, run it; events wait while keys are there | The pane handles typing before it draws new agent text |
| The interface is a client of the editor, not part of it | As ADR 0004: the conversation lives in the extension, a pane only draws it |

## VSCodeVim: Vim keys inside VS Code

Read: `extensionBase.ts` (activation), `src/configuration/remapper.ts`, `src/statusBar.ts`, the key conditions in `package.json`, `src/actions/plugins/easymotion/markerGenerator.ts`.

| What the code does | What OPX does |
|---|---|
| It takes over VS Code's `type` command, and only one extension can | OPX never takes `type`. In code, Space is a VSCodeVim mapping that runs OPX's menu command; everywhere else it is a normal key binding |
| Its own sequences end after a time limit (`vim.timeout`) | Space maps to the menu at once, and the menu reads the next keys itself, without a limit |
| It sets `vim.mode` as a context key | The status line and OPX's keys follow `vim.mode` |
| Colouring the status bar by mode writes into the user's settings file | That option stays off. OPX colours the mode by its own stylesheet |
| Jump letters: home-row first, one letter while they last, then two | N8 on graph boxes uses the same order of letters (MIT, listed if copied) |

## What was wrong in the first design

1. One pane per company. Now one pane and an account picker.
2. "More agents" was planned for later. Now ACP and Codex follow directly after the first pane.
3. Sign-in in a terminal. Now inside the pane.
4. Space menu as ordinary key sequences: they would have clashed with VSCodeVim's handling of typing.
5. Comments and selections sent as pasted code. Now as places in files.
