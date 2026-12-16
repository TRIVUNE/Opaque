# Agents space: coverage of the five programs

Made 2026-12-16 by a script that extracts the inventory from the source in `C:\Users\Rog\Programming\terminals` and requires a decision for every item. Decisions are patterns written by hand; the rejected groups were then read by eye. The programs were not run: this proves that no listed item was skipped, not how each feature feels in use.

What counts as an item: T3 Code's command ids and the headings of its user guide; Warp's feature switches and product specs; Ghostty's settings and key actions; the chapters of Neovim's manual and its list of additions to Vim; VSCodeVim's settings.

| Source | Items | In OPX | Later | Not for OPX |
|---|---|---|---|---|
| T3 Code: commands | 79 | 47 | 21 | 11 |
| T3 Code: user guide sections | 408 | 110 | 85 | 213 |
| Warp: feature switches | 312 | 109 | 45 | 158 |
| Warp: product specs | 194 | 68 | 36 | 90 |
| Ghostty: settings | 214 | 24 | 7 | 183 |
| Ghostty: actions | 89 | 26 | 1 | 62 |
| Neovim: manual chapters | 139 | 15 | 2 | 122 |
| Neovim: what it adds to Vim | 308 | 53 | 8 | 247 |
| VSCodeVim: settings | 113 | 113 | 0 | 0 |
| All | 1856 | 565 | 205 | 1086 |

## Each feature and its place in the source

| Id | Feature | Decision | Source |
|---|---|---|---|
| P1 | Agents space | in | warp: app/src/pane_group/focus_state.rs:10 |
| P2 | Zoom one pane | in | ghostty: src/input/Binding.zig:661 |
| P3 | Dim the panes you are not in | in | ghostty: src/config/Config.zig:1068 |
| P4 | Saved layouts | in | warp: app/src/tab_configs/params_modal.rs:114 |
| P5 | One prompt, several agents | later | t3: apps/web/src/components/chat/useMultipleModelSend.ts:69 |
| P6 | Pane in its own window | in | t3: apps/web/src/threadPopoutActions.ts:11 |
| P7 | Drop-down terminal | later | ghostty: src/input/Binding.zig:882 |
| P8 | Bring back a closed pane | in | warp: app/src/undo_close/mod.rs:13 |
| P9 | Resize panes by key | in | ghostty: src/input/Binding.zig:679 |
| P10 | Colour per folder | later | warp: crates/warp_features/src/lib.rs:767 |
| L1 | List with live status | in | t3: apps/web/src/components/Sidebar.logic.ts:4 |
| L2 | Rich rows | in | warp: specs/APP-3742/PRODUCT.md:9 |
| L3 | Continue old sessions | in | t3: apps/server/src/claudeHistoryWorker.ts:1 |
| L4 | Tell me when an agent needs me | in | t3: apps/web/src/threadNotifications.ts:9 |
| L5 | Put aside: settle, snooze, archive | in | t3: apps/web/src/components/Sidebar.snooze.ts:18 |
| L6 | Pin, sort and group | later | t3: apps/web/src/components/Sidebar.drag.ts:74 |
| L7 | Search in all chats | later | t3: docs/user/thread-sidebar.md:110 |
| L8 | Details on hover | no | warp: specs/APP-3832/PRODUCT.md:5 |
| L9 | Jump to the next one that needs me | in | t3: packages/contracts/src/keybindings.ts:46 |
| L10 | Keep the PC awake while agents work | later | t3: packages/contracts/src/settings.ts:1507 |
| C1 | T3-style message box | in | t3: apps/web/src/components/chat/ChatComposer.tsx:377 |
| C2 | Queue or steer | in | t3: packages/contracts/src/keybindings.ts:39 |
| C3 | Permission modes | in | t3: apps/web/src/components/chat/runtimeModeConfig.ts:20 |
| C4 | Add files with @ | in | t3: apps/web/src/composer-editor-mentions.ts:12 |
| C5 | Commands and skills with / | in | t3: apps/web/src/components/chat/ComposerCommandMenu.tsx:42 |
| C6 | Quiet work log | in | t3: packages/contracts/src/settings.ts:577 |
| C7 | Go back to an earlier message | in | t3: apps/web/src/components/chat/useTimelineRewind.ts:63 |
| C8 | Side question | later | t3: apps/web/src/components/chat/useSideChat.ts:35 |
| C9 | Keep a draft for later | later | t3: apps/web/src/promptStashStore.ts:16 |
| C10 | Paste images | in | warp: specs/APP-3891/PRODUCT.md:1 |
| C11 | Goals | later | t3: docs/user/composer.md:179 |
| C12 | Change agent in the middle | later | t3: apps/web/src/components/chat/ThreadHandoffDialog.tsx:34 |
| C13 | Charts and drawings in answers | later | t3: apps/web/src/components/chat/HtmlRenderFrame.tsx:38 |
| C14 | Dictate | no | t3: docs/user/voice-input.md:3 |
| C15 | Read answers aloud | no | t3: apps/web/src/components/chat/ReadAloudButton.tsx:12 |
| C16 | Questions you answer by clicking | in | t3: apps/web/src/components/chat/ComposerPendingUserInputPanel.tsx:44 |
| C17 | How full the chat is | in | warp: crates/warp_features/src/lib.rs:528 |
| C18 | Warning before an expensive message | in | warp: crates/warp_features/src/lib.rs:945 |
| C19 | Plan first | in | t3: apps/web/src/components/chat/ProposedPlanCard.tsx:45 |
| C20 | See the helpers | in | t3: apps/web/src/components/chat/ThreadSubagentsPanel.tsx:820 |
| C21 | Find in the chat | in | t3: apps/web/src/components/chat/ThreadFindBar.tsx:34 |
| C22 | Suggested next message | later | t3: apps/web/src/components/chat/usePromptSuggestion.ts:25 |
| C23 | Split a chat in two | in | warp: crates/warp_features/src/lib.rs:525 |
| C24 | Run a command from the message box | later | warp: specs/CODE-1805/PRODUCT.md:1 |
| S1 | Use my own plan | in | t3: apps/server/src/provider/ClaudeAuth.ts:25 |
| S2 | Show what is left | in | t3: apps/web/src/components/chat/ComposerUsageLimits.tsx:50 |
| S3 | Continue after a limit | in | t3: packages/contracts/src/settings.ts:1586 |
| S4 | Guided set-up | in | t3: docs/user/welcome-page.md:16 |
| S5 | Work and personal accounts | later | t3: docs/user/providers-claude.md:16 |
| S6 | More agents | later | t3: packages/provider-acp/package.json:5 |
| S7 | Usage over time | later | t3: docs/user/usage.md:3 |
| G1 | The agent knows where I am | in | t3: apps/web/src/composerDraftStore.ts:12 |
| G2 | Send a box to an agent | in | our own idea |
| G3 | See the agent’s changes in the graph | in | our own idea |
| G4 | Click a function in an answer | in | our own idea |
| G5 | Agents can read the graph | later | our own idea |
| G6 | Changes per message | in | t3: docs/user/diffs.md:9 |
| G7 | Comment on lines | in | t3: apps/web/src/reviewCommentContext.ts:28 |
| G8 | A separate copy per agent | in | t3: apps/web/src/components/chat/useWorktreeSetup.ts:32 |
| G9 | Commit and pull request buttons | later | t3: apps/web/src/components/GitActionsControl.tsx:146 |
| G10 | Browser beside the chat | later | t3: docs/user/browser.md:22 |
| G11 | Agent workflows as a graph | later | t3: docs/user/workflows.md:3 |
| G12 | Run buttons | later | t3: apps/web/src/components/ProjectScriptsControl.tsx:62 |
| G13 | Agents that start agents | later | t3: docs/user/subagents.md:9 |
| G14 | Timed tasks | later | t3: docs/user/project-settings.md:53 |
| T1 | Commands as blocks | in | warp: app/src/terminal/model/block.rs:291 |
| T2 | Know the agents in a terminal | in | warp: app/src/terminal/cli_agent.rs:162 |
| T3 | Big message box over a terminal agent | later | warp: crates/warp_features/src/lib.rs:718 |
| T4 | Tell me when a long command ends | in | ghostty: src/config/Config.zig:1214 |
| T5 | Saved commands with blanks | no | warp: app/src/workflows/aliases.rs:30 |
| T6 | Hide secrets | later | warp: crates/secret_redaction/src/lib.rs:18 |
| T7 | Jump from command to command | in | ghostty: src/input/Binding.zig:515 |
| T8 | Terminal output as a file | in | ghostty: src/input/Binding.zig:537 |
| N1 | Space key menu | in | ghostty: src/input/Binding.zig:959 |
| N2 | Vim keys in the code | in | vim: package.json:15 |
| N3 | Move everywhere by keyboard | in | nvim: runtime/doc/windows.txt:436 |
| N4 | Vim keys in the graph | in | our own idea |
| N5 | One calm status line | in | nvim: runtime/doc/options.txt:2957 |
| N6 | Command line with : | later | nvim: runtime/lua/vim/_core/ui2.lua:3 |
| N7 | Next problem, change, result | in | nvim: runtime/doc/vim_diff.txt:159 |
| N8 | Jump anywhere with two letters | in | vim: src/actions/plugins/easymotion/easymotion.cmd.ts:31 |
| N9 | See a replacement while you type it | in | vim: package.json:779 |
| N10 | Relative line numbers and a cursor that shows the mode | in | vim: package.json:692 |
| N11 | Undo tree | later | nvim: runtime/pack/dist/opt/nvim.undotree/lua/undotree.lua:1 |

## Why the rest is not in OPX

| Reason | Items |
|---|---|
| needs the maker’s cloud, account, billing or team | 101 |
| phone, tablet or remote machine | 75 |
| only macOS, Linux or window decorations of their own app | 47 |
| inner workings, tests, logs, start-up or update of their app | 189 |
| VS Code already does it well | 237 |
| comes whole with VSCodeVim (N2), nothing to build | 66 |
| Vim scripting, plugins or options; VS Code has extensions and settings | 167 |
| fonts, colours and effects; OPX has its own look and theme | 123 |
| a fix or detail of their own screen, no feature | 26 |
| looked at and not chosen | 42 |
