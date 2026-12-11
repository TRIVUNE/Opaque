# Pure Data (vanilla 0.57-1): editor UI facts

Facts only, in my own words. Pd is BSD licensed. "Ctrl" means Cmd on macOS. Pixel values are unzoomed Pd units.

## Sources

| Source | What it is | How far read |
| --- | --- | --- |
| Pd manual, chapters 1 to 3 and 5 | HTML manual: introduction, theory of operation (editing chapter 2.1 to 2.3), install and flags, release notes 0.01 to 0.57-1 | in full |
| Pd manual, chapters 4 and 6 | externals, building from source | GUI-plugin, font, dark mode and Tk notes only; install, path and build steps skimmed by heading |
| Core C sources: editor, editor extras (triggerize), text boxes, rich text layout, graph-on-parent, undo | box, cord, selection, hit-test, layout and undo logic | in full |
| Core C sources: canvas | title, dirty flag, fonts, cords, colours | partly (load, save and abstraction code not read) |
| Core C source: main, font table | font cell table and default font | lines for font tables |
| Tcl/Tk GUI scripts: canvas drawing, key bindings, menus, menu commands, text editing, zoom, GUI start-up (cursors, fonts) | menus, shortcuts, cursors, zoom, scroll, popup | in full except menu-command help/browser opening and parts of start-up |
| Manual figures (screenshots) | not viewed | no |

Not covered: IEM GUI drawing (bang, toggle, sliders, VU meter) and their default colours.

## Boxes

### Kinds

| Kind | Shape | Role | Saved as |
| --- | --- | --- | --- |
| Object | 1 px rectangle in the foreground colour | text creates an object once | `obj` |
| Message | 1 px flag: top and bottom edges poke out to the right by the corner size, right edge notched inward between them | text is a message sent when clicked or fed | `msg` |
| Number atom | rectangle with the top-right corner cut diagonally | shows and edits a live number | `floatatom` |
| Symbol atom | same shape as number | live symbol | `symbolatom` |
| List atom | top-right and bottom-right corners both cut | live list | `listbox` |
| Comment | no outline | plain text | `text` |

- The IEM GUIs (toggle, sliders, radios, bang, VU meter, canvas) are object boxes with their own drawing.
- An optional fixed width is saved as `, f N` with N in characters.
- A patch file is plain text: one line per box (`#X obj x y text;`) and one per cord (`#X connect a o b i;`, boxes numbered by creation order). Copy and paste use the same text.
- The GUI is a separate Tcl/Tk process. The core does all layout math (sizes, hit tests); Tk only draws lines, rectangles and text, and every drawn part has a tag (box tag plus "R" for the outline, o0/o1 outlets, i0 inlets, `l<ptr>` cords).

### Object box behaviour

- The outline is dashed when the object does not exist: empty or not yet instantiated text, or failed creation (the fallback class is the plain text class). A failed box keeps its outline and grows dummy inlets and outlets so saved cords survive.
- Put > Object creates an empty dashed box in text editing; deselecting it instantiates it.
- The first atom is the class, the rest are creation arguments. A number written with a leading "+" is a symbol; anything not a valid number is a symbol.
- Retyping the text destroys and recreates the object at the same position and width and restores its cords. Exception: retyping a `pd name` subpatch box only renames it.
- Editing a box's text moves it to the end of the box list (last in Tab order).
- Subpatches open in their own window. `[pd name]` makes a one-off subpatch; an abstraction is a file loaded as an object box. Graph-on-parent shows a subpatch's controls inside a rectangle on the parent box.

### Message box behaviour

- Clicking (run mode, or Ctrl held in edit mode) widens the outline from 1 px to 5 px for 120 ms and sends the message.
- One inlet and one outlet. A semicolon starts a new destination; a comma separates messages sent in order.

### Atom box behaviour

- Default width when created from the Put menu: number 5 characters, symbol 10, list 20. Width 0 is automatic.
- While the pointer is held on one, the outline is 1 px thicker and the shape shifts 1 px inward.
- Size: width = characters x font cell width + 2; height = font cell height + 4. Clipped text ends in ">".
- Dragging vertically in run mode changes a number by 1 per pixel; with Shift, by 0.01 per pixel. Double-click opens a text editor in the box. Scrolling over a list box edits numbers.
- Label sits left, right, above or below; offsets 3 px left, 2 px right, 1 px above or below.
- Number formatting is `%g` with 6 significant digits.

### Comment behaviour

- In edit mode only, a 1 px vertical bar on the right edge marks the resize handle; leaving edit mode removes it.
- A new comment holds the text "comment", selected. Its rectangle is 2 px shorter than its text rectangle and starts 1 px lower.

### Text layout and sizes

| Item | Value |
| --- | --- |
| Margins inside a box (left, right, top, bottom) | 2, 2, 3, 2 px |
| Box width | columns x cell width + 4 px |
| Box height | lines x cell height + 5 px |
| Automatic wrap | 60 characters; at the last space before the limit, or at a newline |
| Minimum width | 3 columns (object, message), 1 column (comment) |
| Text anchor | box x + 2, y + 3, monospace |
| Message flag corner | height / 4, at most 10 px |
| Atom cut corner | height / 4 |
| Example at the default 7 x 16 cell | `+ 13` is 32 x 21 px; an empty object box is 25 x 21 px |

- A fixed width is set by dragging the right edge and counts characters. If the text's natural width equals the chosen width, the width resets to automatic.
- Default graph-on-parent size: 200 x 140 px. New window default 450 x 300, first window at 0,50 (22 on macOS).

### Ports

- Filled rectangles 7 px wide, 3 px tall in the foreground colour. Inlets are on the top edge (y1 to y1+2), outlets on the bottom edge (y2-2 to y2), so they overlap the border.
- Spacing: port i of n has its left edge at box left + (box width - 7) x i / (n - 1). The first is flush left, the last flush right. A single port is flush left.
- A cord attaches at the port's horizontal middle (left edge + 3).
- Signal and control ports look identical; only cords differ.
- Ports are not drawn on a box inside a graph-on-parent canvas that has no window.
- Order: the leftmost inlet is hot for most objects; objects send right to left. In subpatches, `[inlet]`/`[outlet]` objects set port order left to right.

### States

| State | Look |
| --- | --- |
| Normal | outline, text, ports in the foreground colour |
| Selected | outline, text and ports in the selection colour |
| Not instantiated or failed | dashed outline |
| Text being edited | box shows the text caret; moving is not possible until deselected |
| Atom grabbed | outline 1 px thicker, shape 1 px inward |
| Message clicked | 5 px outline for 120 ms |

### Resizing and hit testing

- Right edge of object, message, comment, atom boxes and graph-on-parent is a resize handle: within 4 px of the right edge and above the bottom 4 px. The cursor becomes a horizontal double arrow. IEM GUIs cannot be resized by mouse.
- Dragging sets the width in whole characters, (pointer x - left) / cell width, minimum 1. Graph-on-parent resizes in pixels in both directions.
- Hit rectangle equals the drawn rectangle. For finding a connect target there is a second pass with a rectangle 4 px larger.
- With overlapping boxes, the one with the largest left edge wins, not the one drawn last. If several boxes are selected and one is under the pointer, the selected one wins.

## Cords

| Aspect | Value |
| --- | --- |
| Shape | one straight line from outlet middle to inlet middle; no curve, routing, segments or labels |
| Control cord | 1 px |
| Signal cord | 2 px, projecting caps |
| Colour | foreground; selected cord uses the selection colour |
| Draw order | cords raised above everything each time a box border is drawn (tag "cord") |
| Moving a box | cords redraw at once, no animation |
| Multichannel | same look as signal |
| Pick distance | within about 7 px of the line (squared distance below 50) and between the end points |

Creating
- Edit mode, pointer in the bottom strip of a box: the cursor becomes a circle. Strip height is min(6, height / 8), at least 3 px. Press and drag; a temporary 1 px line follows the pointer from the outlet.
- The outlet is the nearest by horizontal position; on release inside the target box, the nearest inlet by horizontal position gets the cord. Release on empty space cancels.
- Refused: box to itself, duplicate cords, signal outlet to a control inlet (prints an error), missing ports. A control outlet may feed a signal inlet.
- While dragging, Tab cycles the source outlet (or, over another box, the target inlet); Shift+Tab goes back. The pointer is physically moved to follow (not for inlet cycling on macOS).
- Intelligent patching: Shift while dragging connects and keeps dragging from the same outlet (fan-out). With boxes selected, Shift at release connects the same ports of all selected sources or sinks. With exactly two boxes selected, Shift connects all remaining port pairs in order (outlet i to inlet i). With more selected, Pd picks sources or sinks by whichever gives more connections, ties broken by vertical position.

Selecting and deleting
- Hover shows an X cursor over a cord. Click selects it. One cord at a time; cords never join a rectangle selection.
- Delete or Backspace removes it; Cut does too.
- Shift+click on a second cord while one is selected swaps their destinations if they share an outlet or inlet. Shift+click on the selected cord deselects it.
- Tab with a cord selected goes to the next cord in creation order; Shift+Tab back.
- Ctrl+D with a cord selected adds a cord one outlet and one inlet to the right, if valid, and selects it.

(Dis)Connect Selection, Ctrl+K
- One box, no cord: removes all its cords. One box and one cord: inserts the box into the cord using its first inlet and outlet. Two boxes: connects upper (by y) to lower, one port pair per press (a lone signal outlet repeats to all inlets). Three boxes in a chain: removes the middle one and joins the cords; three where two are connected: inserts the third.

## Arrangement

### Placing

- New box from the Put menu with exactly one box selected and autopatch on (default): left edges aligned, 5.5 px (rounded) below the selected box's bottom edge, first outlet connected to first inlet; the new box is selected and in text editing. Pressing the next Put shortcut chains on.
- With nothing selected: the box appears at the last pointer position minus 3 px each way, selected, and follows the pointer until the first click. Fallback position 40, 40.
- Typing `pd` into an autopatched box makes a subpatch with an `[inlet]`, or `[inlet~]` if the box above is a tilde object.
- Flags `-autopatch` (default) and `-noautopatch`.
- New untitled patches open in edit mode.

### Moving

| Action | Result |
| --- | --- |
| Click an unselected box | it becomes the only selection and can be dragged at once |
| Drag start | after the pointer moves 2 px |
| Arrow key | 1 px |
| Shift+arrow | 10 px |
| Drag near window edge | no auto-scroll beyond the pointer; scrollbars update |

### Selecting

- Click selects one box; Shift+click toggles. Click on empty space and drag draws a dashed 1 px foreground-colour rectangle; every box whose rectangle overlaps it is selected (not only boxes inside). Shift+rectangle adds.
- Ctrl+A selects all and turns edit mode on; if all are already selected, it deselects all. Escape or a click on empty space deselects.
- After Duplicate or Paste, the new boxes are the selection.
- Tab with one box selected selects the next box in creation order (wrapping); Shift+Tab the previous.

### Duplicate, copy, paste

- Duplicate pastes a copy 10 px right and 10 px down, selects it, leaves the clipboard untouched, and copies cords among the duplicated boxes.
- Paste restores original coordinates unless a box sits exactly at the first item's position; then it shifts in 10 px steps until free. Pasted items are selected and edit mode turns on.
- Since 0.57 the fragment goes to the system clipboard as Pd text and Paste reads it back, so pieces move between Pd windows, versions and apps.
- Copy while a box's text is being edited copies only the selected text.
- Paste Replace (no shortcut): replaces each selected box by a copy of the clipboard box if they are the same kind (obj incl. subpatch and abstraction, msg, text, floatatom, symbolatom, listbox); cords are kept.

### Align, distribute, tidy

- There is no align, distribute, snap or grid.
- Tidy Up (Edit > Tidy Up, Ctrl+Shift+R) works on the selection, or on all boxes if none is selected. Horizontal pass: for each leftmost box of a row, boxes whose top is within 17 px of its top move to the same top. Vertical pass: boxes whose left edges are within 18 px form a column; the most common gap (0 to 34 px, smoothed) between a box bottom and the next top becomes the column's spacing; the column is moved to the first box's left edge and re-spaced. Boxes further apart are left alone.

### Triggerize, Ctrl+T

Tests in order:
1. A selected cord: a new box is inserted. Control cord: `[t a]`, placed at the horizontal middle between the port points and vertically centred; height = font cell height + 4; selected with its text active. Signal cord: a `[pd nop~]` subpatch with `inlet~` and `outlet~`.
2. A selected box whose outlet fans out to several inlets: `[t a a ...]` after it, one `a` per cord, in cord creation order (first cord on the rightmost outlet). Placed 13 px left of the source outlet middle and 5 px below the source box. Signal outlets are not triggerized.
3. A selected `[trigger]`: unused outlets are removed; if all are used, a new leftmost `a` outlet is added; outlets are added when cords outnumber them.
- Each triggerize is one undo step.

### Layers, font and zoom

- No layers, groups, lock or front/back command. Draw order is list order; cords are always on top. The undo code has an "arrange" action but no menu item reaches it.
- Font size is a per-patch value saved in the file; subpatches inherit it. Edit > Font has a stretch percent (clamped 20 to 500 %) that scales all box positions.
- Zoom is continuous: 120 steps per doubling; Zoom In/Out change by 10 steps (about 6 %); range 4 octaves down to 4 octaves up (roughly 6 % to 1600 %). Ctrl+wheel zooms around the pointer; a trackpad Ctrl+scroll accumulates a full octave before applying. Ctrl+0 resets. Zoom is not saved with the patch; a default zoom is a preference (-1 to +2 octaves, steps of 10).
- The GUI scales every canvas coordinate by the zoom and picks fonts whose "M" width matches the scaled cell; line widths scale and round, minimum 1. Pd core only sees unzoomed coordinates.
- A transient "NN%" label in a small bordered frame appears at the canvas top-left for 1.2 s after zooming.
- Scrollbars appear only when the bounding box of all items (plus the origin) exceeds the window. Wheel scrolls vertically, Shift+wheel horizontally; middle button (X11, Windows) or right button (macOS) drag pans.

## Modes

| Mode | Behaviour |
| --- | --- |
| Run (default on opening a file) | clicks go to boxes; message boxes send, atoms edit, GUIs react; subpatch boxes open on click (graph-on-parent ones need right-click > Open) |
| Edit (Ctrl+E) | mouse selects, moves, resizes, connects; comment bars shown |
| Ctrl held in edit mode | temporary run mode; cursor changes at once |

- The patch keeps running in both modes.
- Choosing any Put item or shortcut from run mode switches to edit mode first. Paste, Select All, Find results, Undo and Redo also turn edit mode on.
- Leaving edit mode deselects everything and removes comment bars.
- No presentation or lock mode. Graph-on-parent shows only a subpatch's controls on the parent box (text boxes inside are hidden unless they are comments).
- Window title: name, optional abstraction arguments, `[edit mode]` while editing, then " - folder path"; a `*` prefix marks unsaved changes (on macOS the window "modified" flag).
- Double-click interval 0.25 s at the same pixel. In run mode on an atom it opens the text editor; in edit mode on text it selects a word (separators: space, newline, comma, semicolon); triple-click selects all text.
- Text editing: a click-release on a single selected box activates its text; clicking elsewhere applies it. Rectangle selection or Shift+click select without activating text. Starting a drag from a port while a text is active first commits the text.

Cursors

| Situation | Cursor |
| --- | --- |
| Run mode | arrow (X11 left_ptr, Windows right_ptr, macOS arrow) |
| Run mode over something clickable | upright arrow |
| Run mode over a draggable array line | vertical double arrow ("plus" to add a point) |
| Edit mode, empty space or box | hand (hand2) |
| Over an outlet, or over a valid target inlet | circle |
| Over a cord | X (disconnect) |
| At a resize edge | horizontal double arrow |

## Hints and help

- No hover tooltips, no status bar, no hint strip. The only hover feedback is the cursor shape. In the Pd window, hovering an error line shows a "can find source" cursor.
- Right-click on a box opens a popup with Properties, Open, Help. Properties is enabled when a dialog exists (GUI boxes, subpatches, canvases); Open only for subpatches and abstractions; Help always. On empty canvas, Properties opens the canvas properties and Help opens the list of all built-in objects.
- Help opens an ordinary patch found through the help path; abstractions look for a help file beside them. Each help patch has a "reference" subpatch listing inlets, outlets and messages.
- Errors appear in the Pd window in red. Ctrl+click or right-click on an error line selects the box that printed it, in edit mode; Find > Find Last Error does the same. Objects that cannot be created offer a "Find externals" entry.
- Find (Ctrl+F) searches box text, optionally whole word; Find Again (Ctrl+G) goes to the next match, searching inside subpatches and opening them.
- Optional Tcl GUI plugins can add object-name completion or an object browser; not part of vanilla.

## Menus and toolbars

Pd has no toolbar and no palette.

Edit menu, in order

| Item | Windows shortcut |
| --- | --- |
| Undo (label shows the action name; greyed when empty) | Ctrl+Z |
| Redo | Ctrl+Shift+Z |
| Cut / Copy / Paste | Ctrl+X / Ctrl+C / Ctrl+V |
| Paste Replace | none |
| Select All | Ctrl+A |
| Duplicate | Ctrl+D |
| Tidy Up | Ctrl+Shift+R |
| (Dis)Connect Selection | Ctrl+K |
| Triggerize | Ctrl+T |
| Font | none |
| Zoom In | Ctrl+plus, Ctrl+keypad plus, Ctrl+equals |
| Zoom Out | Ctrl+minus, Ctrl+keypad minus |
| Reset Zoom | Ctrl+0 |
| Clear Console | Ctrl+Shift+L |
| Edit Mode (check item) | Ctrl+E |

Select None is bound to Escape but is not a menu item.

Put menu, in order

| Item | Shortcut | Item | Shortcut |
| --- | --- | --- | --- |
| Object | Ctrl+1 | Vslider | Ctrl+Shift+V |
| Message | Ctrl+2 | Hslider | Ctrl+Shift+J |
| Number | Ctrl+3 | Vradio | Ctrl+Shift+D |
| List | Ctrl+4 | Hradio | Ctrl+Shift+I |
| Symbol | none | VU Meter | Ctrl+Shift+U |
| Comment | Ctrl+5 | Canvas | Ctrl+Shift+C |
| Array | Ctrl+Shift+A | Scalar (disabled submenu) | none |
| Bang | Ctrl+Shift+B | Graph | Ctrl+Shift+G (bound, not listed) |
| Toggle | Ctrl+Shift+T | Number2 | Ctrl+Shift+N |

Keypad digits work for 1 to 5.

Other menus
- File: New Ctrl+N, Open Ctrl+O, Open Recent, Close Ctrl+W, Save Ctrl+S, Save As Ctrl+Shift+S, Preferences, Print Ctrl+P, Quit Ctrl+Q; Ctrl+Shift+W closes without asking, Ctrl+Shift+Q quits without asking.
- Find: Find Ctrl+F, Find Again Ctrl+G, Find Last Error.
- Media: DSP On Ctrl+/, DSP Off Ctrl+., Test Audio and MIDI, API choices, Audio and MIDI Settings.
- Window: Minimize Ctrl+M, Next/Previous Window Ctrl+PageDown/PageUp or Ctrl+greater/less, Close subwindows, Pd window Ctrl+R, Parent Window, then a list of open windows with subwindows indented one space per level.
- Tools: Load Meter, Message... Ctrl+Shift+M.
- Help: About Pd, HTML Manual, Browser, List of Objects, project web site, Check for Updates, Report a Bug.
- Shortcuts are user-configurable since 0.57.
- Pd window: log area, DSP toggle at top right, log-level popup (default 2); its Edit menu has only Cut, Copy, Paste, Select All, Font, Clear Console.

## Inspector and palettes

- No inspector and no palette. Properties dialogs (right-click > Properties) exist for atom boxes (width, range, label and position, send and receive names), IEM GUIs (size, range, colours, labels, send/receive), the canvas (graph on parent, size in pixels, x/y ranges or scale, margins, abstraction text) and arrays (name, size, save contents, delete).
- IEM GUI colours are set in their dialog. Box and cord colours are global only.
- A `pd colors` message sets foreground, background, selection and (optionally) graph-on-parent colours as `#rrggbb`; experimental, not in preferences.
- Preferences: Path, Startup, Audio, MIDI, misc. Font size, face and weight can be set with `-font-size`, `-font-face`, `-font-weight`.

## Colours and fonts

| Role | Value |
| --- | --- |
| Foreground (outlines, text, ports, cords, rubber band) | #000000 |
| Background | #ffffff |
| Selection (outline, text, ports, selected cord) | #0000ff |
| Graph-on-parent rectangle | #ff0000 (1 px, optional ticks 4 px major, 2 px minor) |
| Graph-on-parent "window" placeholder fill | #c0c0c0 |
| Error text in the Pd window | red |
| Dark mode | not supported (macOS dark mode disabled for the Pd GUI) |

| Font size (pt) | Cell width x height (px) |
| --- | --- |
| 8 | 5 x 11 |
| 10 | 6 x 13 |
| 12 (default) | 7 x 16 |
| 16 | 10 x 19 |
| 24 | 14 x 29 |
| 36 | 22 x 44 |

- A requested size maps to the largest nominal size not above it (14 becomes 12).
- Default family: first installed of DejaVu Sans Mono, Bitstream Vera Sans Mono, Menlo, Monaco, Inconsolata, Courier 10 Pitch, Andale Mono, Droid Sans Mono. DejaVu Sans Mono ships with Pd; macOS uses Menlo. Weight is normal on macOS, bold elsewhere.
- At start the GUI picks the biggest real font whose "M" fits the nominal cell and reports measured metrics to Pd, which then use them for box sizing. Fonts are requested in pixels. Menu and dialog fonts follow the Pd-window font size.

Geometry summary

| Item | Value |
| --- | --- |
| Border | 1 px |
| Port | 7 x 3 px |
| Cord | 1 px control, 2 px signal |
| Text margins L/R/T/B | 2/2/3/2 |
| Resize handle | 4 px |
| Outlet hot strip | 3 to 6 px |
| Cord pick distance | about 7 px |
| Fat hit rectangle | 4 px |
| Drag threshold | 2 px |
| Paste / duplicate offset | 10 px |
| Autopatch gap | 5.5 px |
| Tidy tolerances | 18 px (x), 17 px (y) |
| Message click flash | 120 ms, 5 px outline |
| Double-click time | 0.25 s |
| Zoom label time | 1.2 s |

## Keyboard and mouse

Mouse, edit mode

| Gesture | Result |
| --- | --- |
| Press on a box body | select and drag (after 2 px); release without moving activates its text if it is the only selected box |
| Press on the bottom strip over an outlet | start a cord; release over a target to connect |
| Shift over the target | fan-out / intelligent patching |
| Press on the right edge | resize width |
| Press on a cord | select; Shift+press on another cord swaps |
| Press on empty space | clear selection and start a dashed rubber band; Shift keeps the old selection |
| Shift+click a box | toggle selection |
| Double-click / triple-click text | select a word / select all text |
| Right-click | Properties, Open, Help popup (Ctrl+click on single-button Macs) |
| Wheel / Shift+wheel / Ctrl+wheel | scroll vertically / horizontally / zoom |
| Middle-click on X11 | paste the X selection as keystrokes |

Run mode: click a message box to send; drag an atom box vertically to change a number; double-click an atom to type; click GUIs as usual.

Modifier bits sent to Pd: Shift 1, Ctrl 2, Alt 4, right button 8.

Keys

| Key | Result |
| --- | --- |
| Backspace, Delete | delete selected boxes and cords, or the selected cord; in text edit they edit text; Cut with empty text deletes the box |
| Arrows, Shift+arrows | move selection 1 px or 10 px; caret movement while editing text |
| Tab, Shift+Tab | cycle selection (box, cord, port while dragging a cord) |
| Escape | deselect all and commit text |
| Enter in an atom box | sends the typed value and resets the box |
| Home, End, Left, Right, Up, Down | text caret (UTF-8 insertion; Up/Down move by line) |
| Ctrl+1 to Ctrl+5, Ctrl+Shift+letters | create boxes (see Put menu) |
| Ctrl+E, D, K, T, A, Z, F, G, plus/minus/0, Ctrl+Shift+R | see Edit and Find menus |

Undo: a linear stack of named actions (connect, disconnect, cut/clear/typing, motion, paste and duplicate, apply, arrange, canvas apply, create, recreate on text change, font change, GUI-object state change). Sequences group steps into one item; empty sequences are dropped; a new action after an undo discards the redo branch. Undo and Redo switch to edit mode and deselect first. Undo covers edit actions only, not run-time changes, and works per window (the last edited patch).

Design principle stated in the manual: a patch should be printable, so what is drawn determines what it does; state changes made while running are not saved.

## Conflicts settled

| What | Winner | Why |
| --- | --- | --- |
| Selection colour: manual prose says light blue, code default is #0000ff | code | source over documentation |
| Cut/copy/paste not shared with the OS (manual 2.2.4) vs system clipboard since 0.57 | release note and code | newer, and code confirms |
| Zoom fixed at 1x/2x (release 0.47) vs continuous zoom | 0.57 code | newer |
| Font sizes 8, 10, 12, 14, 16, 18, 24 in old notes vs 8, 10, 12, 16, 24, 36 | font table in code | source over documentation |
| Automatic wrap 80 characters (release 0.08) vs 60 | code | source over old note |
| Single port centred vs flush left | code (offset 0) | source |
| Message outline "cut corners" vs flag with notched right edge | code drawing | source |
| List box same shape as number box vs two cut corners | code drawing | source |
| Select All always selects vs toggles | code (all selected deselects all) | source plus release 0.42.1-3 |
| Right-click menu has arrange items vs only Properties, Open, Help | menu script | arrange code exists only for undo bookkeeping |
| Rubber band selects boxes inside vs boxes overlapping; colour blue vs foreground, dashed | code | source |
| Overlapping hit test: topmost drawn vs largest left edge | code | source |
| Ctrl+K two boxes: leftmost to leftmost vs upper to lower, next free pair each press | code | source |
| "Stretch" as an Edit menu item vs a field in the Font dialog | menu script | source |
| Alt+click opens help (release 0.25) | not in current bindings | bindings script is current |
| Zoom steps of 1/2 vs 120 per octave, 10 per key press | code | source |

## Open questions

1. The exact Windows pixel size of the Tk font: the code fits real fonts to the nominal cell table at run time; a comment in the font table shows 12 pt as a 14 px font with an 8 x 16 cell on Windows, unverified live.
2. IEM GUI drawing and default colours were not read.
3. Whether Escape commits an active text before deselecting is only implied by the deselect code.
4. Canvas load, save and abstraction-environment code was not read line by line.
5. Whether the bold default weight on Windows and Linux applies at all sizes is not stated; only the start-up flag text says so.
6. Manual figures (sizes or colours shown only in images) were not viewed.
