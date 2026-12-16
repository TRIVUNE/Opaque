# The agents view: how six programs work, and what OPX should be

Read 2026-12-16 by six read-only readers (Sonnet; Rex's docs by Haiku), from the source in `C:\Users\Rog\Programming\terminals` and Rex's public docs. Each reader read the parts that shape an agents view, not every line; their coverage lists were in their reports. `Vim-master` there is VSCodeVim, not Vim, so Vim itself was not read. Licences: T3 Code, Orca, Ghostty MIT; herdr, Neovim Apache 2.0 (code may be taken with credit); Warp AGPL and Rex closed (ideas only).

## How each one works, in a few lines

**T3 Code** (our page today). A server owns the agents and the terminals; windows only show them, so closing one loses nothing. Chats are in a list at the left with one status pill each, chosen by one function in a strict order: needs approval, needs input, working, failed, done (unseen). The chat is in the middle, a right panel holds diff, files, browser and terminals. Terminals: flat groups of at most 4, one split direction per group, named "Terminal N", or the running command's name. The weak part for us: no free splits, no real names.

**Warp** (ideas only). A window has tabs; a tab is a tree of panes. Every tab and every pane has an automatic name (the agent's prompt or summary, else the program's title, else the shell), and a name you type overrides it; clearing your name brings the automatic one back. Agents report their state themselves (an escape code with JSON: working, blocked with its reason, done, failed). One list shows who needs you; a click jumps to that pane; a new state replaces the old note. A closed pane is hidden for 60 s, so undo brings it back running. A tab can be saved as a layout file.

**herdr**. A server keeps every terminal alive; the window is only a viewer. Space (a project) > tab (a task) > pane (a split terminal). A space is named after its folder until you name it; tabs are numbered until renamed. One status word per agent: working, blocked, done (finished while you looked away), idle; a tab and a space show their most urgent (blocked > done > working > idle). The word comes from the program (OSC 7501), from hooks, or as a last resort from screen patterns (22 files, one per agent). Agents can start other agents (`hc run`), send them text, wait for them and read their screen; a stuck child is reported into its parent.

**Orca** (the closest to us: an "agent IDE"). One task = one git worktree, with its own tabs. A tab is a split tree of terminals (leaf or split with a ratio). Any agent runs as a chat or as its raw terminal, and a conversation moves between the two by its session id (a table of resume commands per agent). Status from hooks Orca installs into each agent, keyed by a pane id in the environment; "needs you" = waiting, blocked or permission. A pane's name: your name, else the agent's conversation name, else the first clause of the prompt (40 characters), else the program's title, else the folder, else "Terminal". It starts Claude with `--dangerously-skip-permissions` by default; OPX must not.

**Ghostty**. A tab is a split tree; split, close, move focus by direction, resize, equalize, zoom (zoom ends when focus moves). A title is your override, else the program's title (OSC 0/2), else the folder (OSC 7). Programs mark each command's start and end with its exit code (OSC 133), so "command finished" and "failed" need no guessing. Quiet defaults: notifications off, a bell only marks the title. Keys: sequences (`ctrl+a>n`) and one-shot key tables (a resize mode).

**Neovim**. A terminal is a buffer; a window only shows it, so hiding a window never stops the program. `CTRL-W` then one letter does one thing: `s`/`v` split, `h j k l` focus, `o` only this one, `=` equalize, `c` close, `x` swap. Two modes: keys go to the program (terminal mode) or to the editor (normal mode, to scroll, search and copy), with one key between them. Output is drawn every 10 ms and only follows the bottom if you are at the bottom.

**Rex** (closed; docs only). Session (project) > window (tab) > block (pane). Every one has a stable id and a label you choose. The server keeps everything and brings every session, tab and pane back after a reboot; a program says how to resume itself (OSC 7577), else a shell in its last folder. The same command line serves people and agents: `rex run --label tests --split=below -- make test`, `rex wait tests`, `rex capture -b tests`, `rex send --submit -b codex '...'`. It wrote the OSC 7501 status code that herdr and Orca read.

## What they all agree on

1. **A server owns the terminals and the agents; a window only shows them.** (T3, herdr, Rex, Orca.) OPX has this already: T3's engine.
2. **Project > tab > split tree of panes.** (Warp, herdr, Ghostty, Rex, Orca.) T3's flat groups of 4 are the gap.
3. **Every pane has a name: an automatic one, and yours over it.** Clearing yours brings the automatic one back. (Warp, Ghostty, Orca, Rex, herdr.)
4. **The agent says its state; nobody guesses.** Working, blocked (permission, question, sign-in), done, idle, error. (Rex's OSC 7501, herdr, Orca's hooks, Warp's escape code.) Screen reading only as a last resort.
5. **"Needs you" comes first, everywhere.** One place lists who needs you; one key or click goes there.
6. **One key prefix, one letter per action.** (Neovim `CTRL-W`, herdr `ctrl+b`, Ghostty sequences.)

## Proposal for OPX's agents view

Keep the page as it is now (chats at the left, the chat in the middle). Add one thing done well: a terminal area with named panes in a free split tree, and one status word on everything.

**The screen**
- **Left: one list of everything that can need you**: chats and agent terminals, each one line: status mark, name, folder or branch. Needs-you rows first. This list is the inbox; nothing else pops up.
- **Middle: the chat** you picked, as today.
- **Terminal area** (right of or below the chat; one key gives it the whole window): tabs at its top, each tab a split tree of panes. Every pane has a one-line header: name, folder, branch, status mark.

**Names** (Orca's order, Warp's override): your name > the agent's conversation name > the first clause of its prompt (40 characters) > the program's title > the folder > "Terminal N". Rename: double-click the header, or `ctrl+w r`. An empty name brings the automatic one back. Tabs: "1", "2"... until named.

**Status**: working, blocked (with why), done (until you look), idle, error. Chats: from the engine's events (T3 has them). Terminals: OSC 7501 (Rex's code, also read by herdr and Orca); for Claude, a `SessionStart`/`Stop`/`Notification` hook that prints it (herdr and Orca do this); screen patterns only if an agent has no hooks. A tab shows its most urgent word.

**Keys** (Neovim's `CTRL-W`, one letter each): `v` split right, `s` split below, `h j k l` focus, `z` zoom, `q` close (`u` undo, within 60 s), `r` rename, `n` new agent terminal, `t` new tab, `1`-`9` go to tab, `=` equalize. The mouse does the same: drag a divider, drag a header onto another pane to split there.

**After a restart**: the layout and names come back; each agent comes back by its session id (Orca's resume table: `claude --resume <id>`, `codex resume <id>`), else a shell in its last folder.

**Left out on purpose**: tab groups, colours per tab, vertical/horizontal tab modes, a separate notification box, layout files, command blocks, bots, other machines. Each can come later if missed.

## Data shapes (for the build)

```ts
type PaneNode = { kind: 'pane'; terminalId: string } | { kind: 'split'; direction: 'right' | 'below'; ratio: number; first: PaneNode; second: PaneNode };
interface TerminalTab { id: string; name?: string; root: PaneNode; focused: string; zoomed?: string }
type Status = { word: 'working' | 'blocked' | 'done' | 'idle' | 'error'; kind?: 'permission' | 'question' | 'auth'; seen: boolean };
```
Replaces T3's `ThreadTerminalGroup { terminalIds, splitDirection }` (old saved groups read as a chain of splits). Split-tree operations from Ghostty's `split_tree.zig` (MIT): split, remove, focus by direction, resize, equalize, zoom.

## What can be taken

- Ghostty (MIT): the split-tree design; the title rule; the "command finished" rule from OSC 133.
- Orca (MIT): the pane-name order and the 40-character prompt rule; the resume table per agent; the hook design (pane id in the environment, silent when absent).
- herdr (Apache 2.0, with credit): the status rules (`status.rs`), the urgency order, the 22 screen-pattern files, the Claude hook script.
- T3 Code (MIT): already ours.
- Warp, Rex: ideas only.
