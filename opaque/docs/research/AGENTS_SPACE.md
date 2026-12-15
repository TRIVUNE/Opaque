# Agents space: research and feature catalogue

Studied 2026-12-16 from source and docs in `C:\Users\Rog\Programming\terminals`: T3 Code (`docs/user`, `docs/internals`), Warp (`specs`, `app/src`), Ghostty (`src/config/Config.zig`, `src/input/Binding.zig`), Neovim (`runtime/doc`), VSCodeVim (`README.md`, `package.json`), and from VS Code's own source in this repository. Docs were read by section, not every page in full. "Partly there" is judged from VS Code's settings and source files, not from using each feature.

## Goal (user, 2026-12-16)

- A friendly way to connect agents and code.
- Many agents and terminals side by side, in as many panes as wanted, as in Warp. The chat is inspired by T3 Code.
- Agents run on the user's subscriptions, not on paid API tokens.
- The feel of Neovim, with the modern look kept: the graph view, and audio later, need it.
- Things are added, VS Code's own chat stays and is called Copilot, and VS Code updates must not bring many conflicts.

## Licences

| Project | Licence | What OPX may take |
|---|---|---|
| T3 Code | MIT; the name and logos are protected (`TRADEMARK.md`) | Code and ideas, under OPX's own name |
| Ghostty | MIT | Code and ideas |
| VSCodeVim | MIT | The extension itself |
| Neovim | Apache 2.0 and the Vim licence | Ideas; VSCodeVim gives the keys |
| Warp | AGPL 3, only its UI framework is MIT | Ideas only |

## Subscriptions

- Anthropic allows a person to sign in to the unmodified Claude Code program with their own plan, also inside another product. It does not allow other products to offer Claude.ai login themselves, to handle the credentials, or to route requests through plan credentials for their users. Products built on the Agent SDK "should use API key authentication". Running Claude Code inside a product requires Anthropic's Commercial Terms. Source: <https://code.claude.com/docs/en/legal-and-compliance>.
- The Agent SDK and `claude -p` draw from the plan's limits when signed in with a plan (help page 15036540 on support.claude.com).
- OpenAI documents `codex app-server` for rich clients, sign-in included. Source: <https://developers.openai.com/codex/app-server>.
- Consequence: OPX starts the agent's own program and never handles a login. Before OPX is given to other people, the use of the Agent SDK with plans has to be cleared with Anthropic.

## What OPX has today

- VS Code ships an agent host (`src/vs/platform/agentHost`) with Claude, Codex and Copilot: sessions, permissions, checkpoints, worktrees. In the dev build the picker offers Claude and Codex, and it found 150 existing Claude Code sessions.
- It does not accept a Claude plan yet. `isClaudeAccountSetUp` (`node/claude/claudeTransportMode.ts`) looks for `tokenSource` or `apiKeySource`. For a plan sign-in the SDK returned only `email`, `organization`, `subscriptionType` and `apiProvider`, so the check says "not set up". Accepting `subscriptionType` should fix it (not tried yet).
- A released OPX also needs `product.agentSdks` or `VSCODE_AGENT_HOST_CLAUDE_SDK_ROOT`; without one, the built app does not register Claude.
- T3 Code's server sends `X-Frame-Options: DENY`, so its page cannot be shown inside an OPX panel without changing it.

## Ways to build it

| Way | For | Against |
|---|---|---|
| A. New OPX panes on VS Code's agent host | The engine exists and is maintained upstream; the look and the link to the graph are ours | VS Code changes this code often: an update can stop our folder compiling, though not cause a merge conflict. Needs the plan check above |
| B. T3 Code's server as the engine, our panes | A complete engine for many agents | A second large app to ship, update and secure; two lists of sessions |
| C. T3 Code's own window inside OPX | Fastest to see | Blocked from panels, its own look, no link to the graph |
| D. Agents only as terminal programs, as Warp does | Plainly within the plan rules | The chat look is limited to what the terminal draws |

Suggested: A, with D in the same grid, so any command-line agent works on day one. First step: a prototype with one Claude pane answering on the plan. If A fails there, B is next.

## Features

### Panes: many agents and terminals side by side

| Id | Feature | What it does | From | OPX today | Suggested |
|---|---|---|---|---|---|
| P1 | Agents space | One full window split into as many panes as you want, side by side or stacked. Each pane is an agent chat or a terminal. Drag panes to move them. OPX already splits terminals this way. Agent panes are new. | Warp | partly there | yes |
| P2 | Zoom one pane | One key makes a pane fill the window, the same key puts it back. VS Code has it for editors. Needs one good key. | Ghostty | OPX has it | yes |
| P3 | Dim the panes you are not in | The pane you type in is bright, the others are a little darker. A VS Code setting, off today. | Ghostty | OPX has it | yes |
| P4 | Saved layouts | Save "3 agents and 1 terminal" under a name and open it again in one step. Works for terminals today. | Warp | partly there | yes |
| P5 | One prompt, several agents | Send the same task to Claude and Codex at once and compare the results. | T3 Code | new | later |
| P6 | Pane in its own window | Move an agent to a second screen. VS Code has it for editors. | T3 Code | OPX has it | yes |
| P7 | Drop-down terminal | One key slides a terminal over what you are doing, the same key hides it. | Ghostty | new | later |

### Agent list

| Id | Feature | What it does | From | OPX today | Suggested |
|---|---|---|---|---|---|
| L1 | List with live status | Every agent in one list: working, needs you, done. VS Code has a plain list in its chat. | T3 Code, Warp | partly there | yes |
| L2 | Rich rows | Each row shows the agent, its folder and branch, and how many lines it changed. | Warp | partly there | yes |
| L3 | Continue old sessions | Your existing Claude Code sessions appear and can be continued. OPX found 150 of yours in the test today. | T3 Code | OPX has it | yes |
| L4 | Tell me when an agent needs me | A notification when an agent asks something or finishes. | T3 Code, Warp | partly there | yes |
| L5 | Put aside: settle, snooze, archive | Finished work leaves the list by itself. Snoozed work comes back when you want. VS Code has "done" and archive. | T3 Code | partly there | yes |
| L6 | Pin, sort and group | Drag agents into the order you want, or into named groups. | T3 Code | partly there | later |
| L7 | Search in all chats | Find any chat by its words, branch or folder. | T3 Code | partly there | later |
| L8 | Details on hover | Hover a row to see the full information without opening it. | Warp | partly there | no |

### The chat itself

| Id | Feature | What it does | From | OPX today | Suggested |
|---|---|---|---|---|---|
| C1 | T3-style message box | One clean box. Agent, model, effort and permissions sit under it as small buttons. | T3 Code | partly there | yes |
| C2 | Queue or steer | Write while the agent works. The message waits for its turn, or goes in at once. | T3 Code, Warp | partly there | yes |
| C3 | Permission modes | Ask for everything, accept edits, automatic, or full access. Set per agent. | T3 Code | partly there | yes |
| C4 | Add files with @ | Type @ to add a file, folder or function to the message. | T3 Code, Warp | partly there | yes |
| C5 | Commands and skills with / | Your Claude skills and commands in one menu. | T3 Code, Warp | partly there | yes |
| C6 | Quiet work log | Commands and edits are folded into one line. A Zen mode shows only the final answer. | T3 Code | partly there | yes |
| C7 | Go back to an earlier message | Edit an old message and restore the files to that moment. VS Code has checkpoints. | T3 Code | partly there | yes |
| C8 | Side question | Ask something quick without disturbing the main chat. VS Code has /btw. | T3 Code | partly there | later |
| C9 | Keep a draft for later | One key puts the unfinished message away, the same key brings it back. | T3 Code | new | later |
| C10 | Paste images | Paste or drop a screenshot into the message. | T3 Code, Warp | partly there | yes |
| C11 | Goals | The agent keeps going until a goal is met, such as "all tests pass". | T3 Code | new | later |
| C12 | Change agent in the middle | Start with Claude, continue the same chat with Codex. | T3 Code | new | later |
| C13 | Charts and drawings in answers | The agent can answer with a live chart or mock-up. | T3 Code | partly there | later |
| C14 | Dictate | Speak the message. VS Code has it. | T3 Code | OPX has it | no |
| C15 | Read answers aloud |  | T3 Code | partly there | no |

### Your subscriptions

| Id | Feature | What it does | From | OPX today | Suggested |
|---|---|---|---|---|---|
| S1 | Use my own plan | Claude and Codex run on your subscription. OPX never asks for an API key and never sees your password. Tested today: your Claude Pro plan and its models are visible without a key. No message was sent yet. VS Code’s own check misses the plan. | T3 Code | partly there | yes |
| S2 | Show what is left | A small bar with your 5-hour and weekly limits. | T3 Code | new | yes |
| S3 | Continue after a limit | When a limit stops the agent, it can start again by itself after the reset. | T3 Code | new | yes |
| S4 | Guided set-up | Installs the agent’s own program and opens its own sign-in page. You do not have Codex installed yet. | T3 Code | partly there | yes |
| S5 | Work and personal accounts | Two accounts of the same company side by side. | T3 Code | new | later |
| S6 | More agents | OpenCode, Grok Build and others that speak the open agent protocol (ACP). | T3 Code | new | later |

### Agents and code connected (what only OPX can do)

| Id | Feature | What it does | From | OPX today | Suggested |
|---|---|---|---|---|---|
| G1 | The agent knows where I am | It gets the file, the selected lines and the function you have open. | all | partly there | yes |
| G2 | Send a box to an agent | Right-click a box or a group of boxes in the graph and ask about it. | OPX | new | yes |
| G3 | See the agent’s changes in the graph | Boxes the agent added or changed are marked, so you see what it did without reading every line. | OPX | new | yes |
| G4 | Click a function in an answer | It opens as code or as a graph beside the chat. | OPX | new | yes |
| G5 | Agents can read the graph | An agent can ask OPX which functions call which, instead of searching all files. | OPX | new | later |
| G6 | Changes per message | See only what one message changed. Keep or undo it. | T3 Code, Warp | partly there | yes |
| G7 | Comment on lines | Write notes on several changed lines, then send them all to the agent. | T3 Code, Warp | partly there | yes |
| G8 | A separate copy per agent | Each agent works on its own branch and folder, so agents do not overwrite each other. | T3 Code, Warp | partly there | yes |
| G9 | Commit and pull request buttons | Always a button you press, never automatic. | T3 Code, Warp | partly there | later |
| G10 | Browser beside the chat | Point at something on a web page and send it to the agent. VS Code has it. | T3 Code | OPX has it | later |
| G11 | Agent workflows as a graph | Draw the steps "plan, build, review" as boxes and cords, and run them. Fits the graph view very well. Large. | Warp Factory, T3 Code | new | later |

### Terminal

| Id | Feature | What it does | From | OPX today | Suggested |
|---|---|---|---|---|---|
| T1 | Commands as blocks | Each command and its output is one block that you can fold, copy or send to an agent. VS Code marks commands. The block look is new. | Warp | partly there | yes |
| T2 | Know the agents in a terminal | Run claude or opencode in a normal terminal and it gets its icon and status in the list. | Warp | partly there | yes |
| T3 | Big message box over a terminal agent | Write long messages in a real editor, with @ and images, and send them to the terminal. | Warp | new | later |
| T4 | Tell me when a long command ends |  | Ghostty | partly there | yes |
| T5 | Saved commands with blanks | Store a command and fill in the changing parts when you run it. | Warp | new | no |
| T6 | Hide secrets | Keys and passwords in the output are covered. | Warp | new | later |

### Neovim feel

| Id | Feature | What it does | From | OPX today | Suggested |
|---|---|---|---|---|---|
| N1 | Space key menu | Press Space and a small menu shows what each next key does. It teaches you the keys as you work. | Neovim | new | yes |
| N2 | Vim keys in the code | On or off with one switch. Uses VSCodeVim, the project in your folder (MIT). Installed from Open VSX. | Neovim | new | yes |
| N3 | Move everywhere by keyboard | The same keys (h j k l) move between panes, the list and the code. | Neovim | partly there | yes |
| N4 | Vim keys in the graph | Walk from box to box with h j k l. Enter opens, Escape goes back out. | OPX | new | yes |
| N5 | One calm status line | Mode, branch, agents at work and limits in one line. Everything else is gone. | Neovim | partly there | yes |
| N6 | Command line with : | Type : to run any command, in the middle of the screen. VS Code’s command palette does this. | Neovim | partly there | later |

Left out on purpose: phone app, remote machines, guest links, 1Password, company policy, cloud agents, Warp Drive, transparent windows, custom shaders.
