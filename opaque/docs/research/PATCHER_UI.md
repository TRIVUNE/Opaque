# Patcher UI in Max 9 and plugdata: grid, ports, inspector, hint bar, palette

Studied 2026-12-11 for the graph pane's item 4 (dot grid, port colour by kind, inspector, hint bar, box palette). Ideas only, in our own words; nothing is copied. Sources:
- **Max 9:** the export table of `Max.exe` (2,541 names, read with REA), a string dump of `Max.exe`, and its data files in `resources/interfaces/` (`maxcolors.json`, `maxinterface.json`, `maxclues.json`, `*palette.json`) and help patches. No Ghidra pass on `Max.exe` this time: the names and data answered the questions. Output stays in the scratchpad.
- **plugdata:** its source (GPL-3.0, read only, never copied): `Canvas.cpp`, `Iolet.cpp`, `Sidebar/Inspector.h`, `Sidebar/Palettes.h`, `Statusbar.cpp`.
- Earlier notes: [MAX_INSPECTOR.md](MAX_INSPECTOR.md), [MAX_PATCHING.md](MAX_PATCHING.md), [PLUGDATA.md](PLUGDATA.md).

## Grid
- **Max:** a grid size per patcher (`gridsize`, `jpatcher_get_gridsize`/`set_gridsize`); help patches use 15 × 15. Separate on/off settings for showing the grid and for snapping (`gridonopen`, `gridsnap`, `gridsnaponopen`, `snaptogrid`). The grid shows only when the patcher is unlocked (edit mode).
- **plugdata:** dots, not lines, only in edit mode. The grid size defaults to 25. The dots are drawn once into a 300 px tile (300 is a common multiple of the allowed sizes 5–30) and the tile repeats. When zoomed out below 100%, dots are thinned so only every Nth row and column remain, the kept crossings drawn a little stronger, and the dot radius grows (3 px at 25% zoom down to 1 px at 100%). The dot colour is the canvas's dot colour mixed 20% toward the background, with opacity tied to zoom.
- **Why it matters:** a plain dot grid at every zoom turns into noise when zoomed out; thinning keeps it readable.

## Ports and cords
- **Max:** named theme colours for the hot inlet, cool inlets and outlets (`patcher_hot_inlet`, `patcher_cool_inlet`, `patcher_outlet`); cords have their own colour (`patchlinecolor`) and badges for breakpoints and monitors (`patchline_badge_*`). A cord may have midpoints (`jpatchline_get_nummidpoints`) and becomes straight when its ends are nearly aligned (`straightthresh`).
- **plugdata:** a port's colour says its kind: signal, data (message) or GEM; when the patch is locked every port turns one neutral colour. Signal cords are thicker.
- **For OPX:** the kind of a port is the kind of value on it. Today every port carries a variable, so "kind" needs a source first (type information from the language, or a later audio signal type). Until then, keep the hot/cool/outlet colours already in place.

## Inspector
- **Max:** attributes are grouped in categories (Appearance, Behavior, Description...) with tabs Basic / Layout / Recent / All and a filter box; colours can follow a named theme colour (`stylemap`, `dynamiccolor`) instead of a fixed value. See [MAX_INSPECTOR.md](MAX_INSPECTOR.md).
- **plugdata:** a side-bar panel. Each object lists its parameters, each with a type (text, number, colour, on/off, choice, range, font), a category and an optional "enabled when" condition on another parameter. Categories become sections. With several boxes selected it shows only the parameters every selected box has (never size or position), and shows "(mixed)" where their values differ; an edit applies to all of them. With nothing selected it shows an empty state.
- **For OPX:** a box's parameters come from its code (label, inputs, outputs, purpose, file and line), so the first inspector is read-only facts plus the port names, which are already editable in the graph. Multi-select "(mixed)" is worth copying as behaviour.

## Hint bar (Max: clue bar)
- **Max:** a bar (or floating window) that describes whatever is under the pointer: a menu command, a toolbar button, an object, an inlet or outlet. Texts for the interface come from `maxclues.json`; objects give per-port hints (`jbox_set_hintstring`). It has its own colours (`clue_text`, `clue_system_background`, `clue_user_background`: system text and user-written hints look different) and settings to show it on open or put clues in the toolbar.
- **plugdata:** no bar; every status-bar button has a tooltip, and split buttons have a second tooltip on their chevron.
- **For OPX:** a one-line bar under the graph that names what the pointer is on: a box (its label and purpose), a port (its variable and where it comes from), a cord (from → to). It needs no new data: the purpose and the cord ends exist. User-written text (a purpose from a comment) can look different from text OPX makes up, as in Max.

## Box palette
- **Max:** palettes are JSON lists of categories (Basic, Audio, Code, ...), each with a colour, "primary" objects shown first and "secondary" ones after. The Object Explorer (Shift+O) browses them.
- **plugdata:** palettes are saved snippets (small patches) in a side-bar list; items are dragged onto the canvas and can be reordered by dragging and deleted.
- **For OPX:** a box is code, so a palette item is a code snippet in the file's language (D24: adding a box inserts code). The language table already knows statement shapes per language; a palette is the same list the Add Box completion offers, grouped. Lowest priority of the five.

## Suggested order for item 4
1. Dot grid, thinned when zoomed out (pane CSS/SVG only). The graph pane has no locked mode, so the grid shows on editable graphs and hides on read-only ones (workspace, plan).
2. Hint bar (needs only data the pane already has).
3. Inspector, read-only first.
4. Port colour by kind, once ports have a kind.
5. Box palette.
