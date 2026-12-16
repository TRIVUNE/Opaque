# The agents view: a Rex-style terminal workspace in OPX

Status: approved by the user 2026-12-16 ("let's go"), after the builder check. Replaces the S1 to S7 plan of PLAN.md Step 5.d and ADR 0008. Research behind it: `research/AGENTS_VIEW.md`, `research/REX.md`, `research/HERDR.md`.

**Changed later the same day (user):** T3 Code stays, as a chat face on each agent pane and as the tools at the right; its chats are not deleted; the view is called Multiplexer. See `2026-12-16-multiplexer-design.md`, which wins where the two differ.

## Intent

OPX's agents view is a terminal tool first, like Rex: the user runs their own agent programs (Claude Code, Codex, OpenCode...) in named terminals, many side by side, sees at once which one needs them, and nothing is lost when a window closes. Simple: few features, each done well. Why: the user found Rex the most frictionless for their workflow, without Orca's bloat; T3's chat-first page and the S1 attempt drifted toward VS Code's look.

## Goals

1. Many terminals side by side in a free split tree, in tabs, each with a name.
2. Names that need no typing: the agent names its own pane (Rex's hook); the user can rename.
3. One status word on every pane, tab and list row: working, blocked (with why), done (until seen), idle; "needs you" first.
4. Terminals keep running when the window closes; after a restart the layout and names come back and agents resume.
5. Neovim-style keys: the prefix `Alt+W` (user, 2026-12-16: not `Ctrl+W`, which deletes a word in shells and agents' input), then one letter.
6. Copy and assemble existing code; write new code only where nothing exists.

## Non-goals (for now)

Chat UI (agents run as their own programs), projects/spaces, tab groups, colours per tab, layout files, command blocks, bots, other machines (S7 comes later on the same server), editing code inside the agents view (files are read-only there; editing opens the IDE).

## Anti-goals

A second VS Code (S1's mistake: VS Code's panels and terminal around the page). Many half-features. Code that has not run being built upon. Guessing an agent's state from its screen when it can report it.

## Constraints

- OPX is a VS Code fork; Opaque code goes in `extensions/opaque-*`, `src/vs/workbench/contrib/opaque/` or `opaque/` (CLAUDE.md, D16). Windows first.
- Licences: herdr, Neovim Apache 2.0 and T3, Ghostty MIT may be copied with credit (`opaque/THIRD_PARTY.md`); Rex and Warp ideas only.
- B21: the current page must be built with `VITE_HOSTED_APP_URL=http://127.0.0.1:3775` (only while T3's page is still in use).

## Approaches

| | A. herdr's server + T3's renderer + a Rex-style screen (chosen) | B. VS Code's terminals + our screen | C. Extend T3's terminals |
|---|---|---|---|
| Copied | `hc` server unchanged (terminals kept alive, labels, status OSC 7501, `run/send/wait/read`, layout storage), T3's Ghostty renderer, Ghostty's split tree | VS Code's terminals | T3's terminals and renderer |
| New | a TypeScript client for `hc`'s protocol (port of herdr-app's `hc.rs`), the screen | status, keep-alive, agent commands, the screen | splits, names, status, agent commands |
| Risk | ships one outside program (`hc`, Apache, with its notices) | most new code | T3's terminals belong to chat threads |

Chosen: A (user, 2026-12-16), because it copies the most and has Rex's shape: a server that holds the truth, a client that mirrors it and replays each visible terminal on Ghostty's engine.

## The design, as decided

**Parts**
- **Server**: herdr-core `hc` (Windows x64 release binary with ConPTY and its notices), started by OPX in the background and stopped when no OPX window uses it (as the agents engine is today). Terminals live in it.
- **Client**: a TypeScript client for `hc`'s protocol (`schema/hc.openrpc.json`, `schema/README.md`): JSON-RPC on channel 0, raw terminal bytes on the other channels, `events.subscribe` for status, title, labels and size; `doc.get/doc.set` keeps the layout on the server, so every window shows the same layout.
- **Renderer**: T3's Ghostty renderer (`apps/web/src/terminal/ghostty/`, MIT): bytes in, canvas out, keys and mouse back. A terminal's stream is opened only while it is on screen (Rex's "demand").
- **Split view**: a TypeScript port of Ghostty's `split_tree.zig` (MIT): split, close, focus by direction, resize, equalize, zoom. Rex's touches: drop a pane onto another to split there, a lit edge on the focused pane, inactive panes dimmed.

**Screen**
- Left: one list, one line per pane that runs an agent and per tab: status mark, name, folder or branch; "needs you" on top (Rex's activity view: working, waiting on you, done).
- Right: tabs ("1", "2"... until named), each a split tree of panes; each pane has a thin header (name, folder, status), shown always or on hover.
- OPX's title bar and the `Agents | IDE` switch; nothing else of VS Code's around it.

**Pane kinds, all in the first version** (user, 2026-12-16): terminal; file (code with colours, Markdown rendered, images; read-only, "Open in IDE" to edit); Changes (the repository's diff, with a comment on lines sent to an agent's pane as `path L10-L14`); browser. Each is a pane like a terminal: same splitting, naming, keys and zoom. T3's file view, Markdown and diff code (MIT) are the base.

**The IDE's left pane** shows the same view in the first version, replacing T3's page there (user, 2026-12-16).

**Names** (first that exists wins): the name the user typed > the name the agent gave itself > the program's title (OSC 0/2) > the folder > "Terminal N". Clearing the user's name brings the automatic one back. Rename: double-click the header, or `Alt+W r`.

**Agent hook** (Rex's idea, our text): with the user's yes, OPX adds a `SessionStart` hook to each installed agent (herdr's per-agent hook scripts are the base). The hook tells the agent which pane it is in and asks it to name its pane in two to four words and to use `hc` to split, run and read panes. It also reports the session id so the agent can resume.

**Status**: from `hc`'s status events (OSC 7501 from the program or its hook). Words: working, blocked (permission, question, sign-in), done (until the user looks), idle, error. A tab and the list show the most urgent: blocked > done > working > idle.

**Keys** (`Alt+W`, then): `v` split right, `s` split below, `h j k l` focus, `z` zoom, `q` close (`u` undoes within 60 s), `r` rename, `n` new agent pane, `t` new tab, `1`-`9` go to tab, `=` equalize. The mouse does the same (drag a divider, drag a header onto a pane).

**After OPX quits** (user, 2026-12-16): `hc` keeps running, so agents keep working and OPX finds them again; it never starts with Windows; a command "Stop Agents Server" stops it.

**Restart**: layout and names from `doc.get`; terminals `hc` kept are still running; lost ones come back as a shell in their folder, agents by their session id (`claude --resume <id>`).

## Order of work (each step ends with a picture of the real window)

1. Spike: `hc` on this PC, one terminal drawn by T3's renderer in an OPX webview, typing works (checks the Windows key format, win32-input-mode).
2. Client and split view: tabs, splits, focus, zoom, close and undo, layout kept on the server.
3. Names and status: headers, the list, the agent hook for Claude Code.
4. File, Changes and browser panes.
5. The IDE's left pane on the same view; T3's page and engine removed, and the old T3 chats deleted for good with their data in `~/.opx/agents` (user, 2026-12-16).
6. Restart and resume. Then the other agents' hooks.

## Builder check (2026-12-16), settled

- The extension holds the connection to `hc` and relays terminal data to the view (binary messages); one server for all windows through the keeper from before S1; `hc`'s pipe is limited to the user's account.
- T3's prebuilt WASM is copied in with its MIT notice; if step 1 fails, VS Code's xterm.js is the fallback.
- If T3's renderer cannot send Windows' key format (win32-input-mode), porting that encoder is part of step 1.
- File, Changes and browser panes use T3's React code inside the view. The browser pane shows pages that allow it (local dev servers); others open in OPX's own browser tab.
- The IDE's left pane is a second viewer on the same server; the window being typed in leads a terminal's size.
- A pane gets its id through an environment variable at `terminal.run`; the agent's session id is kept as an `hc` label for resume; the layout document is written with `doc.set`'s version check.

## Left to the builder

- Where the screen lives: a webview in the Agents window (as the page is today) is assumed.
- How a hook hands status to `hc` (OSC 7501 written to the pane, or an `hc` call): read herdr's Claude hook and `hc`'s status code.
- Bundling `hc`: download per release or build with Rust and Zig; ship its notices.
- How the file and Changes panes read files and the diff (through `hc`'s `file.read` and `machine.exec`, or the extension).
