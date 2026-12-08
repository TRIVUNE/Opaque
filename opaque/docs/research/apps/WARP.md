# Warp — how its terminal works and what Opaque takes

Studied 2026-11-20 from the shipped Windows binary (`Inspiration/warp.exe`, Rust): the 1,335 source-file
paths embedded in it (Rust keeps them for panic messages) give its module layout. Not driven by hand (it is
the user's working terminal). Structure only; nothing copied. Code below is ours.

## Module layout (observed paths, grouped)
| Area | Paths (examples) | Meaning |
|---|---|---|
| Terminal core | `crates/warp_terminal/src/model/{ansi, grid, blockgrid, escape_sequences, find}`, `local_tty/{event_loop, shell, windows}` | own VT/ANSI parser, grid, the PTY event loop, Windows shell setup |
| Blocks | `app/src/terminal/model/{block, blocks, header_grid, early_output}`, `block_list_element`, `block_filter` | every command and its output is a **block** with its own grid |
| Shell integration | `terminal/writeable_pty/bootstrap_file/{mod, windows}`, `model/ansi/dcs_hooks.rs`, `model/bootstrap.rs` | a bootstrap script is injected into the shell; the shell then reports prompt start, command start, end and exit code through escape sequences — that is how blocks are cut |
| Full-screen apps | `terminal/alt_screen/*`, `alt_screen_reporting.rs` | programs like vim/claude switch to the alternate screen, drawn separately from the block list |
| Input | `terminal/input/*`, `line_editor_status.rs`, `crates/editor/*` (buffer, cursor, selection, undo, find, outline, markdown) | the input line is Warp's own text editor, not the shell's |
| Completion | `crates/warp_completer/{parsers, signatures, engine/{command, flag, argument, path, variable}}` | parses the command line and completes from command signatures |
| Input classification | `crates/input_classifier/{heuristic_classifier, onnx}` | decides whether the input is a shell command or a natural-language request (a small ONNX model + heuristics) |
| Context chips | `app/src/context_chips/{prompt_snapshot, directory_fetcher, display_chip}` | folder/branch/etc. chips rendered from a prompt snapshot |
| Panes | `app/src/pane_group/{tree, pane/*}` | split panes as a tree; terminal, AI document, workflow panes |
| Search | `terminal/find/model/{async_find, block_list, alt_screen}` | find runs in the background over all blocks |
| Executors | `session/command_executor/{local, wsl, msys2, remote, in_band}` | the same UI over local, WSL, MSYS2 and remote shells |
| Agents | `terminal/cli_agent_sessions/plugin_manager/{claude, codex, gemini}`, `crates/{ai, mcp}` | detects CLI agents, MCP client |
| Sharing, cloud | `shared_session/*`, `drive`, `notebooks`, `workflows` | team features (not for Opaque 1.0) |
| UI framework | `crates/warpui_core`, `warpui`, `sum_tree` | its own GPU UI framework; a B-tree "sum tree" for large text/lists |

## Observed UI (screenshots of the user's Warp window, 2026-11-20; not driven)
- **Title bar**: sidebar toggle, a grid icon (tab overview), one tab per session with an icon and the running
  command's title, "+" and a ▾ for new tab options; on the right **git change counters** for the folder
  ("+2510 −401" in green/red), an inbox icon, the account avatar, window buttons.
- **Left panel** (toggleable): icon row (files, conversations, search, another view) and a **file tree** of
  the working folder — folders with chevrons, dimmed git-ignored folders (`.git`, `build`, `Inspiration`).
- **Main area**: the block list; each block shows its command line and output; a full-screen program (here
  Claude Code) takes over the area.
- **Input** at the bottom with a prompt marker; a footer line under it shows mode hints from the running
  program.

## What Opaque takes (step 6)
1. **Shell integration by escape sequences** to cut blocks. Use the public **OSC 133** convention (prompt
   start `A`, command start `B`, output start `C`, command end `D;exitcode`) — supported by many shells'
   integration scripts — injected through a small per-shell bootstrap (PowerShell profile snippet, bash/zsh
   `PROMPT_COMMAND`/`precmd`).
2. **One grid per block**; the alternate screen as a separate full-panel grid for vim/claude.
3. **Input as our own editor** (step 5's editor component) with history search; send the line to the PTY on
   Enter. Fall back to raw keystrokes when a program is running or the alt screen is on.
4. **Completion** from command signatures later; first: paths, history, `opq` commands.
5. **Chips** from the prompt snapshot (cwd from OSC 7, git branch from the repo).
6. **Background find** across blocks.
7. Executors: local first; WSL later.

## Code sketches (ours)

Blocks from OSC 133 marks:
```cpp
// The VT parser calls these when it meets ESC ] 133 ; X ST. Output between C and D belongs to one block.
struct Block { std::string command; Grid output; std::optional<int> exitCode; bool collapsed = false; };

class BlockList {
public:
    void onPromptStart()            { inCommand_ = false; }
    void onCommandStart()           { blocks_.emplace_back(); inCommand_ = true; }     // OSC 133;B
    void onOutputStart()            { capturing_ = true; }                              // OSC 133;C
    void onCommandEnd(int exitCode) { capturing_ = false;                               // OSC 133;D;n
                                      if (!blocks_.empty()) blocks_.back().exitCode = exitCode; }
    void onText(std::u32string_view s) { if (capturing_ && !blocks_.empty()) blocks_.back().output.write(s); }
private:
    std::vector<Block> blocks_;
    bool inCommand_ = false, capturing_ = false;
};
```

PowerShell bootstrap that emits the marks (written to a temp file and dot-sourced at shell start):
```powershell
# Opaque shell integration: report prompt/command boundaries and the working directory.
$global:__opqLastExit = 0
function global:prompt {
    $code = if ($?) { 0 } else { 1 }
    $e = [char]27; $bel = [char]7
    "$e]133;D;$code$bel$e]7;file://$env:COMPUTERNAME/$($PWD.Path)$bel$e]133;A$bel" +
    "PS $($PWD.Path)> $e]133;B$bel"
}
```

Spawning the shell on a ConPTY (Windows):
```cpp
// Create the pseudo-console and start the shell attached to it; read/write the two pipes on a thread.
HPCON pc{};
CreatePseudoConsole({cols, rows}, inRead, outWrite, 0, &pc);
STARTUPINFOEXW si{}; si.StartupInfo.cb = sizeof(si);
SIZE_T size = 0; InitializeProcThreadAttributeList(nullptr, 1, 0, &size);
si.lpAttributeList = (LPPROC_THREAD_ATTRIBUTE_LIST)HeapAlloc(GetProcessHeap(), 0, size);
InitializeProcThreadAttributeList(si.lpAttributeList, 1, 0, &size);
UpdateProcThreadAttribute(si.lpAttributeList, 0, PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE, pc, sizeof(pc),
                          nullptr, nullptr);
CreateProcessW(nullptr, cmdLine.data(), nullptr, nullptr, FALSE, EXTENDED_STARTUPINFO_PRESENT,
               nullptr, cwd.c_str(), &si.StartupInfo, &procInfo);
// On resize: ResizePseudoConsole(pc, {cols, rows});  macOS/Linux: forkpty() + TIOCSWINSZ.
```
