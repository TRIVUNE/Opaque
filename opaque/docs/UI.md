# Opaque — app surface: menus, inspector, documentation

How the app should look and feel: the patching editor of a modern Max, the playing surface of GRM Tools Atelier.
These are *inspirations* only. The names, layout, art and text are our own, and nothing is copied from either
program. Both were surveyed on 2026-11-16: Max 9's menu and command tables, reference page format and help patches,
and Atelier's user-facing strings.

## What we take from each

| From Max (patching and documentation) | From Atelier (playing) |
|---|---|
| A full menu bar with a shortcut for every command, plus context menus for a node, a wire and the empty canvas | One-line description for every module, shown in the browser and the inspector |
| An inspector grouped by category, with a *Basic* view and an *All* view | Hover help: point at any control and the hint bar explains it |
| A sidebar with tabs: Inspector, Reference, Help, Console | Snapshots (scenes) that morph between settings, with a transition time |
| A hint bar at the bottom of the window that describes whatever is under the mouse | Randomize the control under the mouse, or all controls, within a travel range |
| A reference page for every module: digest, description, tags, ports, params, see-also | Modulation sources (random, contour or envelope, LFO) drawn as wires that can be shown or hidden |
| A runnable help patch next to every module | MIDI learn and a parameter-mapping manager |
| Encapsulating a selection into a sub-patch, and expanding it back | A recorder: record the input or output into a buffer, a recordings folder, drag the result out |
| A presentation (performance) view separate from the patching view | Per-module dry/wet, output gain, global transpose and quantize-to-semitone |
| Probes on wires (signal and value) and a console | Multichannel scope: meters, spectrum, spectrogram, oscilloscope, correlation |
| A file browser and a package (module library) browser | A patch library and browser; a screenshot of the window; insert a module on a wire; slider drag modes (circular, horizontal, vertical) |

## Menu bar (Windows/Linux; on macOS add the application menu)

| Menu | Items (shortcut) |
|---|---|
| **File** | New patch (Ctrl+N) · New from template ▸ · New project · Open… (Ctrl+O) · Open recent ▸ · Close (Ctrl+W) · — · Patch library (Ctrl+B) · Module library · — · Show in Explorer/Finder · Open in external editor · — · Save (Ctrl+S) · Save as… (Ctrl+Shift+S) · Revert to saved · Save as template… · — · Render output… (Ctrl+R) · Export output… (Ctrl+E) · Export ▸ (C++, CLAP, VST3, VST2, AU, from M12) · Save screenshot… · — · Quit (Ctrl+Q) |
| **Edit** | Undo (Ctrl+Z) · Redo (Ctrl+Y) · — · Cut · Copy · Paste · Paste replace · Delete · Duplicate (Ctrl+D) · Select all (Ctrl+A) · Select connected · — · Group into sub-patch (Ctrl+Shift+E) · Ungroup (Ctrl+Shift+D) · — · Find… (Ctrl+F) · Find next · Find previous |
| **View** | Edit mode / Play mode (Ctrl+E toggle) · Rack view · — · Sidebar (Ctrl+2) · Toolbar · Hint bar · — · Inspector (Ctrl+I) · Parameters list · — · Zoom in · Zoom out · Actual size (Ctrl+1) · Frame all · — · Grid · Show modulation wires · Show CPU |
| **Module** | Add module… (N, quick-add) · Insert module on wire · — · Bypass (Ctrl+Shift+B) · Rename… · Colour… · Reset to defaults · — · Randomize (Ctrl+Shift+R) · Randomize control under mouse · — · Open module source (opx, from M11) · Reference · Help patch |
| **Arrange** | Bring to front · Send to back · — · Align ▸ (left, centre, right, top, middle, bottom) · Distribute ▸ (horizontally, vertically) · Snap to grid · Tidy wires |
| **Play** | Start/stop audio (Space) · Render (F5) · Cancel render (Esc) · Play output · Stop · — · Record ▸ (input, output) · Recordings folder · — · Snapshots ▸ (store, recall 1–8, morph time) · MIDI learn · Parameter mappings… |
| **Options** | Audio and MIDI setup… · Audio status… · Mix wires ▸ (normalise, sum) · Auto-play after render · — · Skins ▸ · Preferences… (Ctrl+,) |
| **Debug** | Value probe (Ctrl+3) · Signal probe (Ctrl+4) · Clear probes · Console (Ctrl+M) · Show render times |
| **Window** | Console · Scope · Magnifier · Bring all to front · open windows |
| **Help** | Help for selection (Ctrl+Shift+H) · Reference (Ctrl+Shift+R) · Documentation browser · Tutorials · Examples · What's new · — · About Opaque |

Context menus mirror these: **node** (Help, Reference, Cut/Copy/Delete, Select connected, Inspector, Bypass,
Randomize, Group into sub-patch, Save as snippet, MIDI learn); **wire** (Delete, Insert module, Add probe,
Colour, Disable); **canvas** (Add module, Paste, Select all, Inspector, Frame all, Add note).

## Inspector (sidebar tab)
* Header: module name, category, the one-line description, and buttons for help patch, reference and bypass.
* Two views: **Basic** (what the module declares as main parameters) and **All**.
* Parameters grouped by their `group` (for example Main, Shape, Modulation, Output, Advanced). Each group can be
  collapsed. Every row shows the label, control, unit and a reset button; pointing at it puts its doc line in the
  hint bar; right-clicking gives MIDI learn, Randomize, Reset and Show in reference.
* Common groups on every module: Output (gain, dry/wet), Randomize (travel range, lock), and Node (name, colour, seed, bypass).
* For a wire: its type, channels, mix mode and probe value. For several selected nodes: only their shared parameters.

## Documentation
* One source: a module's spec (C++ today, opx doc comments from M11) declares the **digest**, **description**,
  **tags**, **ports** (with digest), **params** (label, unit, range, group, doc line) and **see also**. The same text
  feeds the browser tooltip, inspector header, hint bar, reference page and `opaque-cli describe`.
* **Reference page** per module: HTML or Markdown generated by C++ code in the repo (the repo is C++ only), shown in the sidebar Reference tab and the documentation
  browser.
* **Help patch** per module (`help/<id>.othread`): a small runnable patch with notes, opened from the Help menu,
  the node menu or Alt-click.
* **Hint bar**: one line describing whatever is under the mouse (control, port, wire, menu item).
* A build check fails if a module lacks a digest, a doc line for every param, or a help patch.

## Build order (it does not depend on M9 live work, so it can start now)
1. **Menus and commands**: the full command table and menu bar above (stubs disabled until their feature exists),
   context menus, shortcuts; a `ctest -L gui` check that each enabled command runs.
2. **Doc fields in ProcessSpec**: digest, tags, param group, unit, doc line and see-also; fill them for the 81
   processes; `describe` prints them; the build check above.
3. **Sidebar**: Inspector, Reference, Help and Console tabs, plus the hint bar.
4. **Inspector v2**: Basic/All views, groups, per-row reset and context menu, multi-select, wire inspector.
5. **Reference generator and documentation browser**, then a help patch for every process.
6. With M16: snapshots and morphing, randomize, MIDI learn and mappings, modulation wires, recorder, rack and play
   mode, scope.

## Design direction v2 (2026-11-17)

Surveyed hands-on on 2026-11-17: Max 9 (user guide read section by section, menus, a patcher, inspector,
reference, object palette, a help patch), GRM Atelier (modules, picker, modulators, global strip, hints), Obsidian
(its shipped CSS tokens via REA, workspace, graph view, command palette), Warp (blocks, agent prompts, tools panel)
and plugdata (welcome, patch editor, palettes, object browser). Ideas only: our own code, names, art and text.

**The product.** An audio research engine: modules are written in opx (close to C++ speed), kept in a module
library, and used in patches. Max for patching, Atelier for modules, somewhere in the middle.

| From | What we take |
|---|---|
| Obsidian | The workspace: a thin icon ribbon, collapsible side panels with icon tabs, document tabs with "+", breadcrumbs, a quiet status bar, a 4 px spacing grid, 13 px UI text, 18 px line icons, small radii (4 / 8 / 12 px), dividers that light up on hover, the command palette (Ctrl+P: "Group: Command", key caps on the right, dimmed background), floating settings cards with collapsible sections |
| Warp | A dark, modern terminal as a bottom panel: commands and output as blocks (meta line, command, output), context chips (folder, branch), key-cap hints, inline AI suggestions and agent conversations; the tools panel with a file tree |
| plugdata | Simple, clean patching: a segmented mode switch (Edit / Run / Presentation), left palettes of ready modules, a right icon strip with panels (Console, Docs, Inspector, Search), an object browser popover with category pills and line-icon tiles, rounded object boxes with port half-circles on the edges (signal and control in two colours), a status bar with zoom, CPU, volume, limiter and DSP |
| VS Code | The overall frame: activity bar, side bar, editor area with tabs and splits, bottom panel (figures, terminal, problems), status bar |
| Max | Menus (File, Edit, View, Object, Arrange, Options, Window, Help), the object box with autocomplete, inspector and reference sidebars, the clue bar, probes, presentation |
| Atelier | Modules as panels with a large interactive display, sliders and knobs, presets 1-8, randomize and morph, modulators |
| Trivune site | Research type (Inter, figures in Times), the black-to-red gradient for brand areas and module headers, paper figures (paperfig ported to C++: axes, colour maps, 3D waterfalls) |

**Theme.** Dark first (Warp, Obsidian dark), light second (plugdata, Obsidian light): a neutral graphite scale,
the Trivune red as the single accent (selection, active tab, primary action, live state), the site's gradient
for brand surfaces. Modern radii and soft hovers; research figures stay in the paper style.

**See the math.** Every module shows what it computes, like MATLAB: its opx formula typeset, its frequency
response and pole-zero plot when it is linear, a live spectrum waterfall and scope, and parameter curves.

**Layout.** Ribbon | side panel (processes, my modules, files) | tabbed patch canvas | right panel (inspector,
reference, console) ; bottom panel (figures, terminal) ; status bar. Modes: Edit, Run, Modules (Atelier view).

**Order of work.** 1. Theme tokens and shapes (dark default), plugdata-style boxes and ports, status bar.
2. Command palette (Ctrl+P). 3. Ribbon and side panels, document tabs. 4. Bottom panel with figures and the
Warp-style terminal (M13). 5. Modules view (Atelier panels) and the "math" tab for opx modules.
