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
