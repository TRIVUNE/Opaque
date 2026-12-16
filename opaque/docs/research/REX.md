# Rex (superlogical.com/rex)

Looked at 2026-12-16: a light study. Read in full: "What's Rex" and the home page down to its feature list, with pictures. Read in part: program status (OSC 7501), remote access, key modes, agent skill; only the first lines of session restore. Not read: Lua scripting, server API, configuration, security, and about 30 other pages; the page about Windows was opened but not read. Not installed; its source was not seen. Ideas only.

| What Rex does | What it means for OPX |
| --- | --- |
| A server owns the sessions; apps only show them, so closing one loses nothing | The engine belongs to no window (W1, W3) |
| Programs say what they do with a terminal sequence: idle, working, blocked, done, failed, with a reason. Blocked comes first in the list | W4: a sign on every terminal; no guessing from the screen text |
| Every pane has a title line with split, zoom and close | W4 |
| Key modes: a named set of keys until Escape, for example for resizing panes | W5 |
| After a restart, panes, labels and folders come back, and programs that say how to resume do so | W4 |
| Other machines over SSH (recommended) or Tailscale; the server listens only locally by default | W6, W7 |
| Agents open panes, run commands and read screens through a command line tool | Later |

Before W4: read session restore, program status and the server API in full.

## Under the hood: the Windows server, `rex.exe` (looked at 2026-12-16)

From `rex-windows-amd64.msi` (unpacked with `msiexec /a`, nothing installed): `rex.exe` (53 MB, server and command line in one file), Microsoft's `OpenConsole.exe` (the Windows terminal host) and its licence. Read with REA (Go build info) and the binary's own strings; no code decompiled or copied; no licence text in the binary forbids this. Ideas only.

- **Language and engine**: Go 1.27.4, module `go.superlogical.com/rex`, with C linked in (`CGO_ENABLED=1`). The terminal engine is Mitchell Hashimoto's Go binding of Ghostty's library (`go.mitchellh.com/libghostty`): the same engine as T3's renderer and herdr-core.
- **Remote access built in**: the whole Tailscale client is inside (`tailscale.com`, WireGuard, gVisor's network stack, `wintun`), plus its own SSH server (`gliderssh`) and SFTP (`pkg/sftp`). So a new machine needs only `rex.exe`, no separate Tailscale or SSH install. A QR code library is there for pairing a phone.
- **Protocol**: WebSocket (`coder/websocket`) carrying the `rex.data.terminal.v1` and `rex.data.bytes.v1` streams, binary messages in CBOR, a JSON API described by JSON Schema (`google/jsonschema-go`), Windows named pipes (`go-winio`).
- **State**: SQLite (`go-sqlite3`). Tables: `sessions` (id, position, label, label_is_default, revision, active_window_id, layout as text) and `blocks` (id, session_id, creator_name, flavor, label, host_id, placement, options (stored encrypted, `options_cipher`), state_gen, state_written_at).
- **Blocks are typed**: flavors seen in the strings: `com.superlogical.terminal`, `superlogical.fs` (files), `superlogical.onboarding`, `superlogical.tunnel`. A block is a terminal today, but the design already has other kinds.
- **API names in the binary** match the documented API: `session.attach/bootstrap/new_split/new_window/zoom_block/swap_blocks/float_block/view/...` (47), `block.call/event/method/close`, terminal methods `write/format/title/ports/program_resume_records/upload/download`, client actions `client.mode.enter/key.forward/undo_close/tab.goto/sidebar.toggle`.
- **Escape codes it reads**: OSC 7 (folder), 9 and 777 (notifications), 52 (clipboard), 1337, 3008, 7501 (program status), 7577 (program resume).
- **Config and command line**: Lua (`gopher-lua`), `cobra` commands, Charm's libraries for styled terminal output, Markdown rendering (`goldmark`).

What it means for OPX: Rex is one Go program that is server, command line and remote access together, on Ghostty's engine. herdr-core (`hc`) is the open-source program closest to it: also one server binary on Ghostty's engine, with labels, status (OSC 7501), keep-alive and agent commands; it lacks the built-in Tailscale and SSH.

## Under the hood: the Mac app, `Rex.app` 1.0.1 (looked at 2026-12-16)

From `C:\Users\Rog\Programming\terminals\rex\Rex-1.0.1-2429.dmg`, unpacked with our own small readers (the DMG's LZMA chunks, then the HFS+ catalog), nothing installed, nothing run. Read: the bundle's file list, the Swift class names in `Contents/MacOS/Rex` (376), and the Markdown migration guides. Swift structs (most SwiftUI views) leave no class names, so views are not listed. No code was decompiled or copied. Ideas only.

- **Two programs in one bundle**: the Swift app (`MacOS/Rex`, 78 MB) and the Go server (`Helpers/Rex Server.rex/Contents/MacOS/rex`, 100 MB, the same program as on Windows), plus a Dock tile plug-in, a virtual microphone driver, Sparkle for updates, AppleScript (`Rex.sdef`) and Shortcuts (`Metadata.appintents`).
- **The client mirrors the server** (module `RexSync`): `Hub`, `HubEngine`, `Server`, `Session`, `Window`, `Block`, `SnapshotStore`, `BlockOpenScheduler`, `Demand`, `ColdContentBudget`, `BlockResumeCoordinator`. The server holds the truth, including each session's layout (its `sessions.layout` column); the app keeps a copy and opens a terminal's stream only when it is needed on screen.
- **Two kinds of connection** (module `RexAPI`): a `ControlClient` (JSON over WebSocket) and a `DataStream` per terminal, reached through `UnixWebSocketConnector`, `SSHWebSocketConnector`, `TailnetWebSocketConnector` or a `PipeTransport`; `KeepaliveMonitor`; the layout arrives as `LayoutNode`/`LayoutSplit`.
- **Each terminal is replayed in the app** (`RexSyncTerminal`: `TerminalReplica`, `LiveTerminal`, `TerminalSizeReporter`) on Ghostty's engine (`GhosttyVT`, `GhosttyTerminal`), drawn by its own Metal renderer (`GhosttyRender`: glyph atlas, text shaper, Kitty images).
- **Its own split view** (`SuperSplit`): dividers, a drag preview and a drop indicator (drop a pane onto another to split), a focus border and glow, a "quiet" layer that dims the inactive panes, glass backgrounds.
- **Typed blocks**: icons per block kind (`SuperBlockIcons`); the server names `terminal`, `fs` (files), `onboarding`, `tunnel`.
- **Design tokens**: `SuperUI_SuperDesignTokens.bundle/themes.json` (2.5 MB of themes).
- **Sounds are synthesized** (module `Monoh`: engine, mixer, voices), not sound files.
- **Migration guides** for tmux, zellij, herdr, wezterm, kitty, iTerm2, Alacritty, Ghostty: Rex reads their config files and writes the matching `rex.bind` lines; herdr's prefix becomes a key sequence, its resize mode a Rex mode.

What it means for OPX: Rex's app is a client that mirrors a server and replays each visible terminal on Ghostty's engine. The same shape with open source: herdr-core (`hc`) as the server (JSON control channel, raw terminal streams, `doc.get/doc.set` to keep the layout on the server), T3's Ghostty renderer as the replica, and our own split view with Rex's pieces (drop to split, focus edge, dimmed inactive panes).

## Under the hood: the server's packages and its agent hook (2026-12-16)

Read from the Go server's own function and package names (Go keeps them in the binary) and the text templates in it. No code copied. Ideas only.

- **Packages** (symbol counts): `blocks/terminal` 1929 (its own multiplexer `mux`: park, pause, suspend, queue, compress, chunk; resume detection and store; program status; port watching; uploads and downloads; Kitty images; an encrypted saved-state file `sealfile`), `blocks/filesystem` 243 (file transfer: upload and download, not a file viewer), `blocks/tunnel` 102, `blocks/onboarding` 49, `internal/server` 1936, `internal/session` 930, `internal/layout` 231, `internal/undoredo` 77, `internal/overlay` 360, `internal/keymap` 93, `internal/script` 917 (Lua), `internal/programresume` 350, `internal/agentharness` 179 (per agent: claude, codex, copilot, crush, gemini, opencode, pi, vibe), `internal/rexskill` 72, `internal/pairing` 352, `internal/tailscale` 128, `internal/sshtunnel` 190, `internal/cli` 1299, `sdk` 5344 and `internal/blockplugin` 77 (a block kind is a plug-in on an SDK).
- **Layout**: `layout.Layered` holds a `Tiled` split tree (`Node`, `Leaf`, `Split` with a `SplitDirection` and a `SplitID`, `PaneRef`) and floating layers (`Layer`, `FloatingRect`, `LayerState`); `ResizeSplitResult`. Undo is a manager with entries that expire (`undoredo.ExpiresAfter`).
- **Agent set-up** (`rex skill setup`, `agentharness`): for each installed agent it plans and applies changes: a hook (`Hook`, `HookFormat`, `JSONHooks`), a skill file, and resume support (`Resume.Command`, `CanReportFromHook`); it knows Claude's command-line flags so it can rebuild a resume command.
- **The SessionStart hook** prints, into the agent's context: "You're running in a Rex terminal", `REX_SERVER` and `REX_BLOCK`, how to use `rex` (split, run, read output, `rex whoami --json`), and, when "Let agents name sessions" is on: "Name the session as part of handling the first request that identifies the work. Run `rex session rename <label>` without waiting for the user to ask … two to four lowercase words joined by hyphens, such as `fix-login-redirect`." It says when it cannot tell which pane it runs in (a shared background process) and then names none.
- **Skill file**: a stub `SKILL.md` that runs `rex __internal skill` and follows the guide the installed version prints, so the guide always matches the installed program.

What it means for OPX: names come from the agent itself (a hook asks it to name its session), not from guessing; one hook gives the agent its pane id and the commands to arrange panes; the guide comes from the installed program so it never goes stale.

## Under the hood: decompiling the server (2026-12-16)

Ghidra analysed `rex.exe` in full on the second try (51,293 functions; the first run stopped at 40 minutes). It did not use Go's own name table, so a small script read that table (54,720 names) and matched names to addresses. Decompiled code of Go programs is close to unreadable and adds little; the names are the useful part, so it stopped there. No code copied.

- The terminal multiplexer (`blocks/terminal/internal/mux`) treats terminals by how they are used: a viewer that falls behind is **paused** (`pauseOutputLocked`, `checkPausedClientsBehindLocked`) and caught up with a repaint (`resumeOutputIfCaughtUpLocked`); a terminal nobody looks at is **parked** and later **suspended** (`idleTimerFired`, `suspendLocked`: its screen is kept as a compressed snapshot and its caches dropped, `dropIdleCachesLocked`) and comes back from the snapshot (`resumeFromSnapshotLocked`). So many idle terminals cost little memory.
- `Sessions.Activity` is only a count used for shutting an idle server down (`activityTracker.enableIdleShutdown`), not the "needs you" order.

For OPX: hc already repaints a viewer that is more than 4 MiB behind; if many idle agent terminals ever cost too much memory, Rex's suspend-to-snapshot is the idea to copy.

## Rex's screen, from the Mac app's own files (2026-12-16)

Read: the design-token file (`themes.json`: 41 themes, 73 tokens each), the interface texts and the names of the screen parts in the app binary, and one screenshot. No image, icon, theme or code copied. Exact sizes (gaps, radii) are not in these files.

- **Surfaces are steps of one dark colour**, not boxes drawn with lines. In a near-black theme: window 10, pane 14, sidebar 16, raised 25, border 44, strong border 64 (of 255); text 237, secondary 129, tertiary 101; hover and selection are the text colour at about 5 and 8 %.
- **Panes** (comfortable or compact): small gap, thin border, "ambient light at the edge of tabs, panes and windows". The active pane has an edge highlight with its own colour and opacity that fades or glides to the next pane; inactive panes dim their content and their surface separately. A header with a small icon, a bold title and the folder, shown always, on hover or never; its buttons appear on hover.
- **State** sits in small capsules: in a pane's corner ("Exited"), in a tab (`TabStateCapsule`, `TabActivityMessageCapsule`: the tab carries the waiting program's message), with per-state switches for tab mark, notification, Dock badge and sound.
- **Tabs** above or below the panes, or in a sidebar (sessions with their tabs, `PaneRow`, filter by activity). Motion is "Snappy", "Natural" or off, and off with Reduce Motion.
- "Autobalance": panes even out when one opens or closes, but a divider the user dragged stays.

For OPX: layered surfaces instead of lines; focus by a lighter edge and surface, not a red box; red only for "needs you"; state capsules; both tab places prototyped in `.workers/proto-agents/rex.html`.

## How Rex works in use: docs, videos, the Mac app's types (2026-12-16)

Ideas only: no Rex code, text or art enters OPX.

Sources: Rex's complete docs (`superlogical.com/rex/docs`), the type and field names in the Mac app 1.0.1 (5,328 types), pictures in [A deep dive into Rex](https://flaviocopes.com/rex/), and written summaries of two video reviews: [AICodeKing](https://youtube.com/watch?v=8GtOKXm1meU) ([summary](https://openclawdatabase.com/news/videos/2026-11-16-rex-terminal-ghostty-creator-persistent-sessions-cli-agent-skill-setup/)) and [Drucial](https://youtube.com/watch?v=VYPiYvgz3Vw) ([summary](https://youtubesummary.com/summary/VYPiYvgz3Vw)). Later the same day stills of two videos were looked at: Drucial's, at seven moments, and [Rex: Unapologetically Stunning Terminal](https://youtube.com/watch?v=KDG_PVjlFEc), at four. No video was watched from start to end. The Mac app's code was not decompiled: names and fields show what exists, not how it behaves.

**Places for the same things.** The tabs sit above, below, left or right of the panes. Hiding the sidebar (`cmd+/`) and moving the tabs to the top (`shift+cmd+s`) are two separate commands in Rex. OPX joins them: hiding the sidebar moves its content to the top bar (user, 2026-12-16).

**Sidebar.** Host, then session (a project), then tabs. The title row holds the sidebar toggle, activity, command palette and new tab. The foot holds the filter, new session and add host. The activity view replaces the list and groups by session or by priority: blocked, failed, done, working, idle.

**Top bar.** Tabs share one long track. A tab shows a small stack of its panes' icons (up to five), its name, and a dot when it wants you. While a program is blocked, its message scrolls through the tab in place of the name. At the right: activity, commands, new tab.

**Activity popup.** One row per program: icon, name, session, age. A blocked row also shows the reason ("Waiting for permission") and the question itself. It has a filter field.

**Pane.** The header has an icon, name and folder at the left, and five buttons at the right: split right, split below, float, zoom, close. Headers can show always, on hover or never. Unfocused panes fade in text and in surface, each adjustable. The focus edge fades, glides or switches at once.

**Splits.** "Best fit" splits along the longer side. Panes even out on open and close, but a divider that the user dragged stays. Back and forward walk through the panes visited, as in a browser.

**Status.** Rex reads the open signal OSC 7501: idle, working (with a percentage), blocked (permission, question or sign-in, with a message), done, error. "Done" stays until the user looks. Each state has its own switches for tab mark, system notification, badge and sound.

**After a restart of the server.** Tabs, panes and names return. Claude Code returns in the same conversation, because its hook reports the command that resumes it. Other programs return as a shell in the same folder, unless a rule covers them.

**What reviewers missed:** default layouts per project, git worktrees that carry ignored files along, and floating panes that toggle with one key.

### What OPX takes

| Idea | Where | Already there |
| --- | --- | --- |
| One key: sidebar, or the same content as top tabs | Look task | Tabs, splits, names |
| Icons of a tab's panes, dot, header buttons, two-part fade, focus edge | Look task | Dimming, rename, zoom, close |
| Split best fit; even out, but keep dragged dividers; back and forward | Look task or after | Split tree |
| Status on panes and tabs, blocked message in the tab, activity list by priority | Plan 2 | `hc` reads OSC 7501 |
| Agents name their pane; a short skill teaches them to split, run and read | Plan 2 | `hc run`, `send`, `read`, `wait`, `label` |
| Claude Code returns to its conversation after a restart | Plan 3 | `hc keep`, parked terminals |
| Keyboard copy mode with Neovim's motions | Later | |
| Floating panes, default layout per project | Later | |

Left out: other hosts, themes, Lua, cursor effects, sounds.

### Seen in the videos, and what OPX does about it

- With many shells open, Rex's sidebar is a column of rows that all read "zsh ~". OPX shows program, folder and state on every row, and numbers names that repeat.
- Unlabelled projects get random two-word names ("misty-sierra"), which say nothing. OPX numbers its tabs until they have a name.
- A row's program icon is coloured, its close button shows only on hover, and one thin edge marks the focused pane.

### Tried on our server

Claude Code 2.1.348, started in an `hc` terminal, reports its status by itself: `hc get` gave `{"app": "claude-code", "state": "idle"}`. Only the idle state was seen.
