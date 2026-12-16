# Agents view, plan 1 of 3: the server, the client, the terminal and the splits

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Agents window shows herdr's `hc` terminals, drawn by Ghostty's engine, in tabs of freely split panes with names and `Alt+W` keys; the layout lives on the server.

**Architecture:** `hc` runs the terminals. The `opaque-agents` extension holds one framed connection to it (`hc connect` over stdio) and relays frames to a webview. The webview draws each visible terminal with T3's Ghostty renderer (copied, MIT) and arranges panes with a TypeScript port of Ghostty's split tree (MIT).

**Tech Stack:** TypeScript; VS Code extension API and webviews; esbuild (`extensions/opaque-agents/esbuild.mts`); `node --test` for pure modules; libghostty-vt WASM; herdr-core 0.1.x (`hc`).

**Spec:** `opaque/docs/specs/2026-12-16-agents-view-design.md`. Plans 2 (names from the agent, status, the list, the agent hook; file, Changes and browser panes) and 3 (the IDE's pane, T3 removed with its chats, restart and resume) are written after this plan's pictures.

## Global Constraints

- New files only in `extensions/opaque-agents/`; copied code keeps its licence header and is listed in `opaque/THIRD_PARTY.md` (Ghostty MIT, T3 Code MIT "Copyright (c) 2026 T3 Tools Inc.", herdr Apache 2.0).
- Windows x64 first. `hc` never starts with Windows; it keeps running after OPX quits; command "Stop Agents Server" stops it.
- Prefix `Alt+W`, then: `v` split right, `s` split below, `h j k l` focus, `z` zoom, `q` close (`u` undo within 60 s), `r` rename, `t` new tab, `1`-`9` go to tab, `=` equalize.
- A pane's name: the user's > the program's title > the folder > `Terminal N`; an empty user name clears it.
- Never type into OPX while an agent or chat has focus in tests (`.workers/HANDOFF.md` test rule); pictures through `.workers/b2-harness` (looks and clicks only).
- Each task ends with its check run and its output shown; tasks 4, 6 and 7 end with a picture of the real window.

## Review Focus

1. A program printing very fast (`yes`, a big build log): the view keeps up or repaints; the extension sends CREDIT; nothing freezes. Owner: Task 3 test `credit is returned as bytes are consumed`.
2. A pane resized or split while its program runs: the program gets the new size once, after the drag ends. Owner: Task 6 step "resize is sent once per settle".
3. `hc` missing, not running, or killed: the view says so in one line with a Retry, and reconnects. Owner: Task 1 test `reports a missing binary` and Task 3 test `a closed connection rejects pending calls`.
4. Wide characters, emoji and IME typing (Chinese, accents): drawn at the right width and sent as typed. Owner: Task 4 picture with `echo 漢字 🙂 é`.
5. Closing the last pane of a tab while its agent runs: the tab closes, `Alt+W u` within 60 s brings it back still running. Owner: Task 6 test `closing the last pane can be undone`.

---

### Task 1: Find and start `hc`

**Files:**
- Create: `extensions/opaque-agents/src/hc/server.ts`
- Modify: `extensions/opaque-agents/src/extension.ts` (start on activation of the Agents window; register `opaqueAgents.stopServer`), `extensions/opaque-agents/package.json` (command "Stop Agents Server"), `package.nls.json`
- Test: `extensions/opaque-agents/src/test/hcServer.test.ts`

**Interfaces:**
- Produces: `findHc(env: NodeJS.ProcessEnv, exists: (path: string) => boolean): string | undefined` (order: setting `opaqueAgents.hcPath`, `%LOCALAPPDATA%\Programs\herdr-core\hc.exe`, `PATH`); `ensureHcRunning(hcPath: string): Promise<void>` (runs `hc server start` when `hc server status` reports none); `stopHc(hcPath: string): Promise<void>` (`hc server stop`).

- [ ] **Step 1:** Install herdr-core on this PC with its own installer (`distribution/install.ps1` from the herdr-core release, after the user's yes) and record `hc --version` in this plan.
- [ ] **Step 2:** Write tests `finds hc in LOCALAPPDATA`, `prefers the setting`, `reports a missing binary` (returns `undefined`).
- [ ] **Step 3:** Run `node --test extensions/opaque-agents/src/test/hcServer.test.ts`: FAIL.
- [ ] **Step 4:** Implement the three functions; no process is killed by name, only through `hc server stop`.
- [ ] **Step 5:** Run the tests: PASS. Run `hc run --bg --name probe -- powershell`, `hc read probe --lines 5`, `hc kill probe`: shows the prompt.
- [ ] **Step 6:** Commit.

### Task 2: Frames

**Files:**
- Create: `extensions/opaque-agents/src/hc/frames.ts`
- Test: `extensions/opaque-agents/src/test/hcFrames.test.ts`

**Interfaces:**
- Produces: `enum FrameKind { Data = 0, Credit = 1, Close = 2, Resize = 3, Focus = 4, Facts = 5, AutomaticInput = 6, SizeControl = 7 }`; `interface Frame { channel: number; kind: FrameKind; payload: Uint8Array }`; `encodeFrame(frame: Frame): Uint8Array` (`[channel u32 LE][kind u8][len u32 LE][payload]`); `class FrameReader { push(chunk: Uint8Array): Frame[] }` (handles frames split across chunks and several frames in one chunk).

- [ ] **Step 1:** Tests: `round-trips every kind`, `reads a frame split over three chunks`, `reads two frames from one chunk`, `rejects a length over 16 MiB`.
- [ ] **Step 2:** Run: FAIL. **Step 3:** Implement. **Step 4:** Run: PASS. **Step 5:** Commit.

### Task 3: The connection

**Files:**
- Create: `extensions/opaque-agents/src/hc/connection.ts`
- Test: `extensions/opaque-agents/src/test/hcConnection.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces: `class HcConnection` with `static open(hcPath: string): Promise<HcConnection>` (spawns `hc connect`, sends `hello {framed: true}`, switches to frames after the reply); `call<T>(method: string, params?: object): Promise<T>`; `onEvent(listener: (method: string, params: unknown) => void): Disposable`; `attach(address: string, cols: number, rows: number): Promise<HcStream>`; `close(): void`. `interface HcStream { readonly channel: number; onData(listener: (bytes: Uint8Array) => void): Disposable; consumed(byteCount: number): void /* sends CREDIT */; send(bytes: Uint8Array): void; reply(bytes: Uint8Array): void /* AUTOMATIC_INPUT */; resize(cols: number, rows: number): void; focus(gained: boolean): void; onClose(listener: (reason: string) => void): Disposable }`. A constructor taking a `Duplex` makes it testable without `hc`.

- [ ] **Step 1:** Tests with a fake duplex: `matches replies to calls by id`, `delivers events in order`, `credit is returned as bytes are consumed`, `a closed connection rejects pending calls`, `sends AUTOMATIC_INPUT only when hello.features has automatic_input`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement (attach asks `size_control: true` when `hello.features` has it; `events.subscribe` once after hello). **Step 4:** PASS.
- [ ] **Step 5:** Against the real `hc`: a 20-line script in the scratchpad (not the repo) opens a connection, runs `terminal.list` and attaches to `probe`; paste its output. **Step 6:** Commit.

### Task 4: One terminal in the Agents window (the spike)

**Files:**
- Create: `extensions/opaque-agents/view/ghostty/` (copy of `.build/t3-page/apps/web/src/terminal/ghostty/{core,surface,renderer,runtime,keyCodes}.ts`, `vendor/`, `fonts/`, with their MIT header; replace the `@t3tools/shared/keybindingMatching` and `gt-react` imports with local equivalents), `extensions/opaque-agents/view/main.ts`, `extensions/opaque-agents/src/bridge.ts`
- Modify: `extensions/opaque-agents/esbuild.mts` (bundle `view/main.ts` and copy the WASM and fonts), `extensions/opaque-agents/src/extension.ts` (the Agents window shows the new view instead of T3's page; the IDE's pane is unchanged in this plan), `opaque/THIRD_PARTY.md`

**Interfaces:**
- Consumes: Task 3.
- Produces: bridge messages, webview to extension: `{type: 'attach', paneId, address, cols, rows}`, `{type: 'input', paneId, bytes: ArrayBuffer}`, `{type: 'reply', paneId, bytes}`, `{type: 'resize', paneId, cols, rows}`, `{type: 'consumed', paneId, count}`, `{type: 'call', id, method, params}`; extension to webview: `{type: 'output', paneId, bytes: ArrayBuffer}`, `{type: 'closed', paneId, reason}`, `{type: 'event', method, params}`, `{type: 'result', id, value | error}`. Output bytes go through a streaming `TextDecoder` before `surface.write`.

- [ ] **Step 1:** Build and open the Agents window with one pane attached to a new `hc` terminal (PowerShell).
- [ ] **Step 2:** Check by clicks only and a scratch script that writes to the terminal through `hc send` (never by typing into OPX): `echo 漢字 🙂 é`, colours (`Write-Host -ForegroundColor Red red`), a full-screen program (`hc send probe 'vim' --submit` if installed, else `less`).
- [ ] **Step 3:** Keys: confirm whether the attach paint contains `CSI ?9001h` and whether `keyCodes.ts` encodes win32-input-mode. If not, port the encoding of a key event to a win32-input-mode sequence (Microsoft's documented format `CSI Vk;Sc;Uc;Kd;Cs;Rc _`) into `view/ghostty/win32Input.ts` with tests `encodes a with shift`, `encodes Enter`, `encodes a key release`.
- [ ] **Step 4:** Picture of the Agents window with the coloured, wide and emoji text. If the renderer cannot run in the webview, stop and report: the fallback (VS Code's xterm.js) needs the user's yes.
- [ ] **Step 5:** Commit.

### Task 5: The split tree

**Files:**
- Create: `extensions/opaque-agents/view/splitTree.ts` (port of Ghostty `src/datastruct/split_tree.zig`, MIT, header kept)
- Test: `extensions/opaque-agents/src/test/splitTree.test.ts` (the module is pure TypeScript and also runs under `node --test`)

**Interfaces:**
- Produces: `type PaneNode = { kind: 'pane'; paneId: string } | { kind: 'split'; direction: 'right' | 'below'; ratio: number; first: PaneNode; second: PaneNode }`; `interface TerminalTab { id: string; name?: string; root: PaneNode; focused: string; zoomed?: string }`; pure functions returning new values: `split(tab, paneId, direction, newPaneId): TerminalTab`, `remove(tab, paneId): TerminalTab | undefined` (undefined when it was the last), `focusDirection(tab, from, 'left' | 'right' | 'up' | 'down', bounds): string`, `resize(tab, paneId, axis: 'x' | 'y', delta: number): TerminalTab` (ratio clamped to [0.1, 0.9]), `equalize(tab): TerminalTab` (weights by same-axis leaves, as Ghostty), `toggleZoom(tab, paneId): TerminalTab`, `layoutRects(tab, width, height): Map<string, Rect>`.

- [ ] **Step 1:** Tests: `split right then below gives three rects that tile the tab`, `remove collapses the parent split`, `focus left from the right pane`, `resize clamps`, `equalize three in a row gives thirds`, `zoom is cleared by split`, `closing the last pane can be undone` (via Task 6's undo stack: here only `remove` returns undefined).
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit.

### Task 6: Tabs, panes, keys and names

**Files:**
- Create: `extensions/opaque-agents/view/workspace.ts` (tabs, pane headers, the drag of dividers and headers), `extensions/opaque-agents/view/keys.ts` (the `Alt+W` prefix), `extensions/opaque-agents/view/names.ts`, `extensions/opaque-agents/view/undo.ts`
- Test: `extensions/opaque-agents/src/test/names.test.ts`, `src/test/keys.test.ts`, `src/test/undo.test.ts`

**Interfaces:**
- Consumes: Tasks 4 and 5.
- Produces: `paneName(p: { userName?: string; title?: string; folder?: string; number: number }): string`; `class PrefixKeys { constructor(bindings: Record<string, ActionName>); handle(e: KeyboardEvent): ActionName | 'pass' | 'swallow' }` (after `Alt+W`, an unbound key is passed on and the prefix dropped, as Ghostty); `class UndoStack { push(item: ClosedItem, now: number): void; pop(now: number): ClosedItem | undefined }` (items older than 60 000 ms are dropped and their `hc` terminal killed).

- [ ] **Step 1:** Tests: `user name wins`, `empty user name falls back to the title`, `folder when there is no title`, `Terminal 3 when nothing else`; `Alt+W then v splits right`, `Alt+W then x passes x on`, `a key without the prefix passes`; `undo returns the last closed pane within 60 s`, `nothing after 60 s`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. New panes run `terminal.run` with the default shell in the focused pane's folder. A pane's title comes from the `title` event; its folder from `terminal.get` (`cwd`). Rename: double-click the header or `Alt+W r`, saved as an `hc` label `opx.name`. Resize is sent once per settle (when the drag ends). **Step 4:** PASS.
- [ ] **Step 5:** Picture: two tabs, three panes split right and below, one renamed, one zoomed. **Step 6:** Commit.

### Task 7: The layout lives on the server

**Files:**
- Create: `extensions/opaque-agents/view/layoutStore.ts`
- Test: `extensions/opaque-agents/src/test/layoutStore.test.ts`

**Interfaces:**
- Consumes: Tasks 3, 5, 6.
- Produces: `interface LayoutDoc { version: 1; tabs: TerminalTab[]; activeTab: string; panes: Record<string, { address: string }> }`; `load(conn): Promise<LayoutDoc | undefined>` (`doc.get`); `save(conn, doc, expectedRevision): Promise<number>` (`doc.set` with its version check; on conflict, reload and reapply the one change).

- [ ] **Step 1:** Tests with a fake connection: `saves and loads the same tabs`, `a pane whose hc terminal is gone is dropped on load`, `a conflict reloads and reapplies`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement; save after each layout change, at most every 500 ms. **Step 4:** PASS.
- [ ] **Step 5:** Picture after closing and reopening the Agents window: same tabs, panes and names, programs still running. **Step 6:** Commit.

## Execution check

The whole plan is done when the three pictures (Tasks 4, 6, 7) show it, `node --test extensions/opaque-agents/src/test/*.test.ts` passes, and the extension type-checks (`npx tsc -p extensions/opaque-agents/tsconfig.json --noEmit`).
