# 0011: Our own terminal server replaces hc

Status: accepted 2026-12-19 by the user, after the proof below (including the C attach program, an exception to "Opaque code is TypeScript"). The user decided to drop hc for a server of our own in T3's style (2026-12-19). This record proposes how. When decided, it replaces the "Why hc" part of ADR 0010; the rest of 0010 stays.

## Why not hc

hc keeps a Ghostty screen copy of each terminal. When the grid grows taller, Ghostty pulls old lines into view, but ConPTY keeps its rows and adds blank ones below, so typed text lands on an old row after a reopen (B28). Ghostty has a switch for this case; hc does not set it, and herdr-core 0.1.23 has no fix. A patched hc needs Zig, the Ghostty source and an 8 GB build for every update. hc also changes a terminal to 200x120 when no window shows it.

## What we read

- **T3 Code** (MIT, `apps/server/src/terminal`): node-pty, no screen copy, text history (5,000 lines, 8 MB) saved to disk and replayed. The server is a child of the app and kills every shell when the app quits (`Manager.ts:3889`). Worth taking: its node-pty fixes for Windows (output flushed after 100 ms, not 1 s; leaks closed), the rewrite that keeps the first screen clear from erasing history, and the fast kill of a shell that has not started yet.
- **Rex** (proprietary, decompiled; ideas only): a server that outlives the app, found by its socket or pipe; one Ghostty screen per terminal; attach sends a snapshot of the screen, then the live output; a reconnect replays only the missed bytes (up to 64 KiB); one window owns a terminal's size and the others only watch; the server answers the terminal's queries when no window is attached; output is paused when a window falls behind; screens and folders are saved to disk and shells start again after a reboot.
- **VS Code's own pty host** (in this repo): node-pty plus an xterm.js screen copy (`XtermSerializer`, `ptyService.ts:1058`) that is serialized on reattach. It dies with the app. Its screen copy does not set `windowsPty`, so it would show B28 after a reattach too.

## Decision (proposed)

1. **A server process of our own**, started by Opaque and left running when Opaque closes. It runs on Opaque's own Electron as Node (`ELECTRON_RUN_AS_NODE`), so the node-pty already built for Opaque works. One server per user and session name, found by a named pipe (`\\.\pipe\opaque-terminals-<user>-<session>`). Windows' default rights let other accounts read a pipe, so the first message must carry a random key from a file in the user's own data folder. The pipe name is the start lock: when two attach programs start a server at once, the second server cannot listen and exits (code 3) before it writes `server.json`. The attach program sends the key only to the process that `server.json` names as the pipe's owner (`GetNamedPipeServerProcessId`), so a program that took the pipe name first gets nothing. The server gets NUL as its stdio, or Electron run as Node would join the console of the terminal that started it and end with it (B38).
2. **Each terminal** is node-pty plus `@xterm/headless` with `windowsPty: { backend: 'conpty', buildNumber }` set, so a taller grid only adds blank rows, as ConPTY does. This is the xterm.js behaviour that passed B28. Scrollback: 10,000 lines (Rex keeps 64 MB; that is too much for many terminals).
3. **Attach:** the screen and the asked lines of history, serialized by `@xterm/addon-serialize`, then the live output. One window shows a terminal at a time; a new attach takes it over. No byte-counted resume (Rex's 64 KiB): on one computer the pipe only drops when the attach program ends, and a new attach gets the whole screen anyway. It comes back with remote access (task 15).
4. **Size:** the window that last typed in or focused a terminal owns its size; other windows watch. With no window the size stays as it was (no 200x120).
5. **Queries** (cursor position, colours) are answered by the screen copy only while no window is attached, so a shell never hangs waiting.
6. **After a reboot** (step 3, 2026-12-19): VS Code already saves each terminal when Opaque closes (its launch line, screen and folder, `ptyService.ts:231`) and runs the launch line again at the next start (`ptyService.ts:285`). For a kept terminal that is the attach program with the same name, which starts a new server, which starts a new shell. VS Code shows the saved screen above it ("History restored"). On Windows VS Code saves only the folder the terminal started in (`terminalProcess.ts:673`), so the server keeps each terminal's latest folder, read from shell integration (`OSC 633;P;Cwd`), in `<state>\terminals.json` (debounced, written atomically) and starts the shell there. An entry goes when the user kills the terminal, not when the shell exits by itself: Windows kills the shells first when it shuts down. Entries older than 30 days are dropped. The server saves no screen of its own: output that came while Opaque was closed is not shown after a reboot (it would mean large writes and a screen shown twice). Claude going on with its last chat stays in task 5.
7. **In Opaque, the same shape as task 1.** `aliveTerminals.contribution.ts` keeps changing the launch line: `hc attach <name>` becomes our own small attach program, run by VS Code's pty host like any shell, started directly (no `cmd`: it costs 50 to 60 ms). The attach program is a native Windows console program in C (about 200 lines, Windows API only, 147 KB): it cannot be Opaque.exe, which is a GUI program (PE subsystem 2) and gets no console inside a ConPTY, and Opaque ships no node.exe. It strips `CSI ?9001h/l` from the shell's output, reads NUL (Ctrl+Space) and sends every key to the shell, Ctrl+\\ too: closing Opaque is the only detach (hc's detach key left a shell running that no window knew, review of step 2). Tasks, the debugger and extension terminals stay on VS Code's own runner, as now.
8. **Code:** server in `extensions/opaque-agents/src/terminalServer/`, with `shellStart.ts` (moved there from `hc/` in step 5), plain TypeScript run by Electron as Node; the attach program's C file beside it, built with MSVC by the extension build, tested with `node --test` like the other 180 tests. It loads node-pty and `@xterm/headless` from Opaque's own `node_modules`. Its key input reuses the existing Windows key code (`view/ghostty/win32Input.ts`: `Win32ModeTracker`, `encodeWin32Input`), moved before task 7 removes that folder. No Effect library. T3's node-pty fixes are copied with their MIT header and listed in `opaque/THIRD_PARTY.md`.

## Other ways, and why not

- **Patched hc:** works (B28 patch), but every hc update needs Zig, the Ghostty source and an 8 GB build, and the 200x120 size stays. The user chose our own server.
- **VS Code's pty host, left running:** the most reuse (reconnect, revive, flow control are there), but it starts as a child of Opaque's main process (`electronPtyHostStarter.ts`); keeping it alive and reconnecting means many lines in upstream main-process files, against D16. Its screen copy also lacks `windowsPty`.
- **Extension pseudoterminals** (`vscode.window.createTerminal({ pty })`), measured in the real Opaque: keys pass, B28 grow passes, the `+` menu can make them, and a new one starts 110 ms faster than the attach program. But every key goes through the extension host: with the host busy 50 ms in every 100 ms, typing went from 15.7 to 46.6 ms (median of 200, rerun by hand). VS Code closes them on reload and reopen; the extension must remember and reattach them itself, it loses splits and tab order, it cannot tell a kill from a shutdown, and a stray plain terminal appears at start.
- **T3's server as is:** it stops every shell when the app quits and has no screen copy; about 300 Effect calls to strip.

## Risks

- Two ConPTYs, as with hc: a resize goes through both. Covered by B28's grow test and the reopen journey.
- A C file is new for Opaque (its code is TypeScript). It builds with MSVC, which node-pty's native build already needs.
- Ctrl+Space was not sent by the Playwright keyboard in the real Opaque, for any terminal, plain PowerShell too; the harness proved NUL arrives. Checked 2026-12-19 in step 2 with a real key: a kept terminal gets the same as a plain VS Code terminal (NUL, read as Ctrl+Shift+2), and in both VS Code's own terminal suggestions take Ctrl+Space by default.

## Proof (2026-12-19)

**Theorem.** Of A patched hc, B VS Code's pty host kept alive, C extension pseudoterminals, D T3's server and E our server with a native attach program, E is the only one that meets all of: B28 passes after a grow and after a reattach; shells outlive Opaque; reload keeps terminals and their layout; typing does not depend on the extension host; no upstream main-process edits (D16); no 8 GB build per update.

**Premises.** Windows 11 build 26300, one machine, Opaque's Electron as Node, node-pty with `useConptyDll` (proved: typing is 31 ms without it). Assumed: E inside Opaque keeps reload and layout because it uses task 1's launch line, only with another program (checked in build step 3).

**Cases, with evidence.**
- D fails "shells outlive Opaque": T3 kills them on quit (`Manager.ts:3889`). By code.
- B fails D16: its starter lives in the main process (`electronPtyHostStarter.ts:51-68`), and its screen copy lacks `windowsPty`. By code.
- A fails "no 8 GB build". Installed hc fails B28: 0/5 after a reattach, 0/5 on its inner screen.
- C fails "reload keeps layout" and "typing does not depend on the extension host". Measured in the real Opaque: a busy host adds 31 ms per key; splits come back flat after reload and reopen.
- E, harness (outer ConPTY plus headless xterm, 5 to 300 runs per cell), native attach against hc. B28 grow 5/5 and reattach 5/5 against hc's 0/5. Keys 21/21 against 21/21. Typing 15.8 ms median idle and 15.7 under load, the same as hc and plain PowerShell. Reattach 112 ms against 110. New terminal 559 ms against 520.
- E, real Opaque (200 keys, 10 starts). Typing 15.5 ms idle and 15.7 ms with a busy host. Arrows, Ctrl+C, Ctrl+Backspace and paste pass. B28 grow passes. A new terminal starts in 860 ms against 776 for plain PowerShell: the 84 ms are the attach start and the server spawning the shell.

**Verdict: Proved** for the six criteria above. Two cases stay open; neither can make another design win:
- Ctrl+Space by hand. It failed the same way for plain PowerShell.
- E's restore after reload. Checked 2026-12-19 in build step 2: after a window reload the same shell answers (a PowerShell variable kept its value).

Prototype code and logs: `.workers/proto-3b`, `.workers/proto-3b-e2`, `.workers/proto-3b-c` (git-ignored).

## Not now

Remote and phone access (task 15), program resume for Claude (task 5), images, encrypted saves, Linux and macOS.

## Checks

- A unit test: 40 lines, grow 98x24 to 98x31, type: the text is right after the prompt (B28's hc test, on our server).
- `terminal-reopen-size.ts` without hc: panel, Multiplexer, window and baseline pass.
- Task 1's checks without hc: PowerShell, Git Bash and `claude` go on after Opaque closes and opens; split, kill, a task and a debug session work.
- Typing delay and a new terminal's start time not worse than with hc (1.4 s median today).

## Cost

About 800 to 1,200 lines of TypeScript plus about 200 lines of C, with tests, in 5 steps: the server core; the Opaque side (attach program and launch line); saving and restart; a switch to turn the server on or off (user, 2026-12-19, as Rex and Claude's remote control have); removing hc. hc, its setting and `startTerminal.js` go once the checks pass.
