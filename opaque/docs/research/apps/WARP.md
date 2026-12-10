# Warp — how its terminal works and what OPX takes

Studied 2026-12-09 from the installed app (`C:\Program Files\Warp\warp.exe`, version `v0.2026.12.02.08.21.stable_02`, Rust, 389 MB). Sources: the 1,373 source-file paths embedded in the binary (Rust keeps them for panic messages), read by a direct string scan of the file because the Rust and Ghidra inventories do not fit a binary this size; `resources\settings_schema.json` (setting defaults); the bundled skill files in `resources\bundled\`. REA evidence for the PE resources and version: `ev_6d019d9a…`. The first note (2026-11-20) came from another machine's copy. Not launched. Structure and defaults only; nothing copied. Code below is ours.

## What changed since 2026-11-20
| Area | Then | Now (this build) |
|---|---|---|
| Agents | `crates/{ai, mcp}`, CLI-agent detection | Warp's own agent ("Oz") is a large area: 276 paths in `app/src/ai/` (blocklist 109, `agent_sdk` 81), a CLI (`bin\oz.cmd`), cloud agents (`ambient_agents`, scheduled, spawned), child-agent orchestration, execution profiles (per-profile allow/deny lists for commands and file reads), skills, rules and "facts", computer use (`crates/computer_use`, screenshots and recordings), voice input |
| Factory | not seen | Bundled skills for a "software factory" defined by files in a repository (`factory.yaml` plus Agent, Automation, Scorer, Benchmark, Runner and Webhook files) and a Factory MCP that hands work to the cloud and pulls it back |
| Code editor | own input editor only | A full code editor inside the terminal: `app/src/code/` (file tree, find references, inline diff, global buffer model), `app/src/code_review/` (diff, comments, git dialogs for commit, push and PR), language servers (`crates/lsp`: clangd, go, pyright, rust, typescript), `crates/syntax_tree` |
| Repository model | file tree | `crates/repo_metadata` (file-tree store, watcher, local and remote models), `ai/outline` (codebase symbols offered in the `@` menu) |
| Rich documents | notebooks | `crates/editor` now renders Markdown with tables, task lists, images, runnable commands, and **Mermaid diagrams**; notebooks and Drive (`drive/`, 17 paths) hold workflows with typed arguments, enum arguments and an AI assist |
| Layout | pane tree | Tab configs: tabs and pane layouts as TOML files, created from a sentence by a skill; launch configs; vertical tabs; a `warpctrl` CLI that scripts the running app (windows, tabs, panes, themes, input buffer) |
| Graph layout | not seen | **`crates/dagre_rust`**: a port of the dagre layered graph layout (rank, order by barycenter, cross counting, Brandes-Koepf positions) |
| Themes | not seen | `app/src/themes/{theme, theme_chooser, theme_creator}`; a theme picker in onboarding; a "system theme" setting |
| Safety | not seen | `crates/secret_redaction`, `grid/secrets`, `managed_secrets`, `isolation_platform` |

## Module layout (observed paths, grouped)
| Area | Paths (examples) | Meaning |
|---|---|---|
| Terminal core | `crates/warp_terminal/src/model/{ansi, grid, blockgrid, escape_sequences, find}`, `grid/flat_storage`, `hyperlink_registry`, `image_map`, `escape_sequences/kitty_keyboard_protocol`, `local_tty/{event_loop, shell, windows}` | own VT/ANSI parser, grid with a flat (row-packed) storage, Kitty keyboard protocol, the PTY event loop, Windows shell setup (a bundled `conpty.dll`) |
| Blocks | `app/src/terminal/model/{block, blocks, header_grid, early_output}`, `block_list_viewport`, `ai/blocklist/block` | every command and its output is a **block** with its own grid; the agent conversation uses the same block list (`agent_view_block`, `agent_message_bar`) |
| Shell integration | `terminal/writeable_pty/bootstrap_file`, `model/ansi/dcs_hooks.rs`, `warpify`, `pwsh.ps1` (74 KB, shipped next to the exe) | a bootstrap script injected into the shell reports prompt, command and exit code through escape sequences |
| Full-screen apps | `terminal/alt_screen/*` | vim and similar programs on the alternate screen, drawn apart from the block list |
| Input | `terminal/input/*` (13), `crates/editor/*`, `crates/vim` | the input line is Warp's own editor with vim mode; syntax highlighting, error underlining, autosuggestions, command corrections, `/` slash commands and an `@` context menu are on by default |
| Completion | `crates/warp_completer/{parsers, signatures, engine}`, `fuzzy_match` | command signatures; native shell completions are an option |
| Input classification | `crates/input_classifier`, `natural_language_detection` | shell command or natural language; auto detection is off by default |
| Search | `app/src/search/` (29), `crates/warp_search_core`, `warp_ripgrep` | one universal search over blocks, files, workflows and more |
| Panes, tabs | `pane_group/{tree, pane}`, `tab_configs`, `launch_configs`, `voltron.rs` | pane tree; layouts as files |
| Executors | `session/command_executor/{local, wsl, msys2, remote}`, `crates/remote_server` | same UI over local, WSL, MSYS2 and remote shells |
| UI framework | `crates/warpui_core` (63), `warpui` (25), `sum_tree`, `warpui_extras`; DirectX shader compiler DLLs shipped | own GPU UI framework; sum tree for large text |
| Server | `crates/graphql` (122), `warp_server_client`, `websocket`, `cloud_object*` | cloud sync of Drive objects, conversations and settings (not for OPX) |

## Setting defaults worth knowing (from `settings_schema.json`, 170 settings)
| Group | Default |
|---|---|
| Text | monospace font Hack, 13 pt, line height 1.2, ligatures off; notebook text 14 pt |
| Window | opacity 100, blur 1 (off in effect), zoom 100, new window 80 x 40 |
| Blocks | dividers on, "jump to bottom of block" button on, bootstrap and SSH blocks hidden |
| Panes and tabs | dim inactive panes off, focus on hover off; vertical tabs off, but they can show diff stats and PR link |
| Editor | format on save on, project explorer on, code review button and diff stats on, markdown viewer preferred |
| Agent safety | read-only commands (cat, echo, grep, find) pre-approved; shells (bash, sh, pwsh) denied |
| Zero state | an animated 3D logo (rotation period 5 s, extrusion 0.18) with changelog and project info |

The theme colours, corner radius and blur strength are not in text files: they sit in compiled data, so this note records no colour values.

## Factory blueprint demo (web, 2026-12-09)

Looked at by hand in Chrome: `demo.warp.dev/factory/acme-engineering/blueprint`. Layout and behaviour only.

| What | How it looks and works |
| --- | --- |
| Graph | Agent stages as boxes joined by thin grey cords routed at right angles; Start, a group box "Delivery" holding 4 nested stages (Start, Triage, Plan, Implement, Review, End), Recap, End. |
| Group box | A parent stage draws its nested stages inside its own frame, with "4 nested stages" in its header and "Orchestrated by foreman" in its footer. |
| Box | Icon and title on the left, run count on the right, a row of small coloured squares for recent runs ("+77" when they overflow). |
| Graph and code | A two-button toggle at the top right of the canvas switches between the graph and the `factory.yaml` it is drawn from (read-only). |
| Side panel | Overview: an outline of all stages and transitions. A click on a stage opens its page (breadcrumb Delivery > Triage) with Overview, Config and Runs: worker, nested stages, transitions, gates. |
| Canvas controls | Minimap button top left; zoom out, zoom in, fit bottom right; a bar "7 require human review" bottom left. |
| Look | Light grey canvas, white boxes with 1 px faint borders, small type, much space. |

Measured in the page on 2026-12-10 (Claude in Chrome, read-only demo):

| What | Fact |
| --- | --- |
| Drawing | HTML boxes, with all cords in one SVG layer over them; no canvas. Zoom is a CSS scale on one wrapper. |
| Stage box | 150 x 32 px at 100 %, radius 6 px, 1 px border, title 14 px semibold. |
| Zoom | The level is shown as a percent ("Zoom 47 percent"), beside zoom out, zoom in and "Fit graph"; a "Navigation map" button opens the minimap. |
| View switch | A two-option radio group, "Diagram" and "Definition"; the URL keeps the choice (`?view=definition`). |
| Definition | The YAML file the diagram is drawn from, read-only, with line numbers: name, repositories, secrets, MCP servers, integrations, agent defaults (model, runner), then the stages. |
| Cords | Each transition is a button named "Transition 1 from Triage to plan", so cords can be reached by keyboard and read by a screen reader. |

## What OPX takes
1. **Dagre-style layered layout for the graph view**: rank, order by barycenter, reduce crossings, then place; use it for "Arrange" on a function's boxes (graph view, auto-layout command). Take the published algorithm, not Warp's port.
2. **Blocks as the unit of a view**: one object per statement group with its own header, collapse and "jump to end" (graph view, code box).
3. **Typed arguments with enum choices** for workflows: the same model suits box ports with a fixed choice list (code box, Set Ports).
4. **Layouts as small text files** (tab configs in TOML, created from a sentence): save and restore OPX's graph plus text layout per project (workspace layout, later).
5. **A control CLI for the running app** (`warpctrl`): an `opx` command that opens a function in the graph, lists boxes, switches theme; good for tests and for agents (Step 6 terminal).
6. **Diff and review panel with comments and git dialogs** inside the app: a graph-aware diff (changed boxes marked) beside the text diff (later).
7. **Mermaid and tables in Markdown notes**: render a function's graph as a Mermaid diagram in docs and PR text (export command).
8. **Hide the integration noise**: bootstrap and SSH blocks hidden by default; OPX does the same for its shell-integration lines.
9. **Look**: monospace 13 pt with line height 1.2, dim inactive panes as an option, opaque by default, blur off; set these in Opaque Classic defaults (theme, `configurationDefaults`).
10. **Secret redaction in the grid**: mask tokens in terminal output and in graph labels before they reach logs or an agent (terminal, Step 6).
11. **Agent permission profiles**: per-profile allow and deny lists for commands and file reads; reuse the idea for any agent that edits the graph (later).
12. **Graph and code toggle in the pane** (Factory demo): two buttons at the top right of the graph switch to the function's text in place (graph editor).
13. **Group boxes** (Factory demo): the body of an `if` or a loop drawn inside its box's frame, with a count of what it holds, instead of only a separate page (graph layout).
14. **Outline side panel** (Factory demo): every box listed; a click selects it and shows its ports, reads, writes and code (graph editor, with Step 3.c item 11 selection both ways).
15. **Corner controls** (Factory demo): fit and zoom bottom right, minimap top left (graph editor, S2 look).
16. **Cords as named buttons** (Blueprint, 2026-12-10): every cord focusable, named "Cord from box A to box B", so the graph works by keyboard and screen reader (graph editor).
17. **The zoom level as a percent** beside the corner controls (UI6).
18. **A plan graph** (Blueprint's diagram of its YAML): a Markdown plan the project already has drawn as stages and transitions, with the Markdown as its Definition view (SY5).
19. Keep from before: OSC 133 blocks, one grid per block, own input editor, background find, local executor first.

Not taken: cloud sync, Drive sharing, GraphQL server, the factory and Oz cloud agents (out of scope for OPX 1.0).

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
