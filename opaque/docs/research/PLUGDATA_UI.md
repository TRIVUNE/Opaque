# plugdata: editor UI facts

Behaviour and values only, in my own words. plugdata is GPL: no code or prose is reproduced. plugdata runs a Pure Data core with its own editor on top; "differs from vanilla" notes compare with `PUREDATA_UI.md`. Sizes are logical px (before zoom and OS scaling) unless stated. "Cmd" is plugdata's primary modifier (Cmd on macOS; on Windows the matching key is presumably Ctrl, not verified).

## Sources

| Source | What it is | How far read |
| --- | --- | --- |
| Editor source: box, connection, iolet, canvas, grid, status bar | the patch editor | in full |
| Editor source: inspector, palettes, palette item, theme (colour roles and values, tooltip, popup mapping) | side panels and look | in full |
| Editor source: object search, object browser, add-object menu | object picking | in full |
| Editor source: constants, shadows, fonts, settings defaults, config | sizes, elevation, defaults | in full |
| Editor source: small components (tooltips, buttons, border resizer, graph area, search field, popups, touch helpers, drag and drop, scrolling, message display, properties panel) | shared UI parts | in full |
| Editor source: snap, overlay and alignment callouts | settings popups | in full |
| Editor source: dialog hub (canvas right-click menu) | context menu | lines 480-860 only |
| Editor source: colour picker, draggable number, markup display, welcome panel, tree view, suggestion popup, icon table | misc components | searched for values only |
| Editor source: other dialogs, other utility files | not about boxes, cords or canvas | listing only |
| Project web site (home, documentation, docs, reference pages) | marketing and links | partly, through a summarising fetch: links only, no editor manual found |
| The user's reference screenshots: four of plugdata (home, run mode, parameters panel, edit mode with inspector) and four of Max 9, plus one of OPX | image estimates | all viewed; only used where code gave no value |
| The user's study patch | not read | no |

See also: `opaque/docs/research/PLUGDATA.md` (older note on plugdata).

## Boxes

- Each box is a component. Its drawn body is its bounds reduced by a margin of 6 px on every side. Bounds height is fixed at 32 px (derived body height 20 px). A new empty box has bounds 58 x 32 px (derived body 46 x 20). Smallest size constant 9 px.
- Corner radius: see Open questions; theme flag `square_object_corners` sets it to 0.
- Typing (new or edited box): editor font 15 px, multi-line, canvas text colour, no outline. Width = text width + 14 px + 12 px (both margins). Height = lines x 15 px + 5 px + 12 px, minimum 32 px. The box grows as the user types. Shift+Return inserts a semicolon and a newline (only a newline if the text already ends with a semicolon). Escape cancels a new box and removes it.
- Hit testing: a selected box accepts hits on its four corner squares and inner area; an unselected box accepts hits only on the inner area, after the GUI object agrees.
- Corner handles: 9 x 9 px squares centred on each corner, moved 2 px inward, drawn 2.5 px outside the body.
- Resize zones: a band about 7 px wide (or 10 % of the width, capped) along each edge, plus the corners. The zone sets the cursor (left, right, top, bottom, diagonal). Allowed zones depend on the GUI object: none, horizontal only, vertical only, diagonal only, or any. Some objects keep a fixed aspect ratio.
- Selected: selected-outline colour and resize handles.
- States and overlays:

| State or overlay | Look |
| --- | --- |
| Index overlay | label at the box's right edge: height 10 px, width 6 px + 4 px per digit, font 8 px, fill selected-outline colour, text its contrast colour; shows the box's index in the patch |
| Activity overlay | glow in the data colour fading over 450 ms (ease in-out) after the box receives a message; at most 30 per second |
| Not compatible with the HVCC compiler mode | 1 px orange stroke, rgb 255,127,0 |
| Transparent GUI object, unlocked | faint fill: background contrasted 0.35, alpha 0.1 |
| Graph mode (sub-patch as a box) | some GUI objects hidden; boxes unselectable |

- Labels: GUI objects can carry separate label components, drawn after the box.
- Auto-connect (setting): a new box with an inlet, created while a box is selected, connects that box's first outlet to its first inlet when types match. A new box dropped on a selected cable is inserted into the cable.
- Selection and moving: Shift+click toggles; a plain click on an unselected box deselects the others; dragging moves the selection after 5 px; Alt+drag duplicates and moves the copies; Alt+mouse-up on an undragged box opens its help patch.
- Shift+drag a box over a cable highlights the box as snap target; releasing replaces the cable with two cables through the box. Shift+drag (more than 15 px) a box with one input and several outputs, or the reverse, unplugs it and re-wires the cables to the other side.
- Right-click on an unlocked box selects it (keeping others if a modifier is held) and opens the canvas right-click menu. On a locked box it also opens the menu unless the box's own editor is open.
- Tooltips: the box description comes from the object library; see Hints and help.
- Differs from vanilla: boxes are rounded, 32 px high, with text at 15 px (vanilla: 1 px rectangle sized by a monospace cell); text edits happen in a separate growing editor; vanilla's flag shape for messages and cut corners for atoms do not apply.

### Iolets (ports)

| Item | Value |
| --- | --- |
| Types | data, signal, gem (each has a theme colour); a locked iolet is muted (background contrasted 0.5) |
| Logical size | 13 px (15 px in touch mode); at least 10 px; limited by box width and half box height; border to the edge 7 to 12 px by size |
| Shape | filled circle with an outline in the object outline colour, inset 2 px (own bounds 8 x 8 px at creation); square iolets (theme flag) are rectangles inset 2 px horizontally and 3.33 px vertically, no radius |
| Hover or target | grows 1 px all round |
| Hit area | circle of the bounds inset 2 px, or the full 8 x 8 rectangle when no resize zone is active |
| Layout, default | inlets along the top edge, outlets along the bottom, spread evenly between the corners; a single iolet is centred if the box is narrower than about 25 px + iolet size |
| Layout, vanilla-style (theme flag `iolet_spacing_edge`) | placed in the corner area and spread across the width; with square iolets the cable end moves to the iolet's left edge plus half its size |

- Iolets show only while the pointer is over the box (drawn expanded) or when a locked box is set to show them; otherwise they are clipped to the body.
- With "patch downwards only" on, inlets ignore clicks unless a cable is being dragged.
- Hover makes the iolet the target, shows its tooltip and repaints the box's iolets.
- Counts come from the Pd object; repeating (variable-count) inlets are not counted. A sub-patch's inlet/outlet signal flag sets signal iolets. Iolets for objects with a "symbol" role are hidden.
- Differs from vanilla: round, 13 px, hidden until hover (vanilla: 7 x 3 px rectangles always visible, spaced flush left to flush right, single port flush left).

## Cords

| Aspect | Value |
| --- | --- |
| Types | data (default), signal (outlet is signal), gem; type comes from the outlet |
| Colour | theme connection colour; selected or hovered cables take the outlet type's colour (hover brightens); gradient look (flag `connection_look`) applies only to unselected cables |
| Thickness by style (`connection_style`) | 1 default: 4.5 px; 2 vanilla: 2.5 px data, 4.5 px signal; 3 thin: 3.0 px |
| Signal, non-vanilla style | double stroke with dark shadow, dashed; dash 2.5 px for one channel, 1.5 px for more; channels from the Pd connection |
| Shadow | canvas background contrasted 0.06, alpha 0.24, under every cable |
| Activity overlay | the data cable's dash pattern animates over 140 ms when a message passes |
| Default shape | cubic curve; control points pulled down from the outlet and up from the inlet, pull capped at 20 px horizontally and vertically (scaled by distance); special case when the inlet is above the outlet so the curve does not loop back; ends less than 4 px apart draw straight |
| Straight (flag `straight_connections`) | straight line |
| Very short (path under 1 px) | a shadow dot of the cable width, then a dot of a quarter width in the cable colour |
| Direction overlay | arrowhead 8 px wide, 12 px long at the midpoint of each cable or long segment; only when the cable is longer than twice the arrow |
| Order overlay | when several cables leave one outlet, each gets a round tag 14 px across with its number, font 9 px, 25.5 px from the inlet end |
| Hit test | within 3 px of the path; not within 8 px of either iolet (the iolet wins); selected cables also hit their two handles |
| Message tooltip | see Hints and help |

Selection
- Click selects a cable and deselects the others unless Shift, Cmd or the popup key is held. A selected cable is lifted to the top of the cable layer so its handles are reachable.
- Shift+double-click with exactly two cables selected swaps their destinations.
- Reconnect handles: with a cable selected and hovered, two round handles (5 px, about 8 px hovered) sit 8.5 px in from each end. Dragging one picks the cable up and attaches it to another iolet; Shift moves all selected cables sharing that iolet.
- Delete removes the selected cables.

Creating
- Click-click: click an outlet, then an inlet. Shift+click connects every selected box to the same iolet index.
- Connect-by-drag: press on an iolet, hold more than 100 ms, then drag. The nearest compatible iolet within 20 px is highlighted and its tooltip shown; release on it to connect.
- Refused: inlet to inlet, outlet to outlet, a box to itself. Escape or release on empty canvas cancels. Shift while creating cycles to the next free iolet of the same direction.
- A cable being created uses the same colours, widths and dashes.

Segmented cables (stored in Pd's connection path data)
- Double-click a curved cable to add a corner (it becomes a stepped route); double-click a corner to remove it; removing the last corner returns it to a curve. A stepped cable with no corners gets one midpoint corner so it can bend when boxes move.
- Drag a segment to move it: horizontal segments move up and down, vertical ones left and right; the cursor matches. Plan points are stored as relative integer pairs, base64 encoded, and restored on load.
- Moving boxes: if both ends' boxes are selected the cable moves whole; otherwise the plan's end points move and the plan is cleaned so no diagonal remains.
- Automatic routing (grid search over lanes around boxes): clearance 10 px; preferred clearance 20 px; bend penalty 40; stub length 16 px at each end; detour margin 160 px; at most 24 nearest obstacles; grid cap 16384 points; lanes snap to the canvas grid when snapping is on; if no route is found, a simple L or Z shape is used.

Differs from vanilla: curved by default, 4.5 px, coloured by type on hover, with reconnect handles, corners, direction and order overlays, a shadow, and activity animation (vanilla: straight, 1 px control and 2 px signal, no overlays). Vanilla's two-click-free drag connection also exists here, and click-click is added.

## Arrangement

### Placing

- Double-click empty unlocked canvas in edit mode: a box is created at the pointer, selected, editor open.
- Objects can also be dragged from the add-object menu or a palette; the object follows the pointer while the panel fades. A plain click (non-touch) also picks one up.
- Differs from vanilla: no Put menu with fixed shortcuts is described in the source read; vanilla's autopatch placement (5.5 px below, same left edge) is replaced by the auto-connect setting plus snapping.

### Moving and selecting

| Action | Result |
| --- | --- |
| Drag | moves the selection after 5 px |
| Alt+drag | duplicates and moves the copies |
| Arrow key | nudges by the grid size |
| Shift+arrow | 1 px |
| Cmd+arrow | 4 x grid size |
| Tab | cycles boxes (one selected) or cables (one cable selected) |
| Drag near the view edge | auto-scroll; speed = distance past the edge / 6, clamped to 1 to 14 px per tick |
| Click empty canvas | deselect all (not with Shift); starts a lasso in edit mode |

- Duplicate (Cmd+D, Alt+drag): copy offset by grid size minus 10 px when the grid is on with absolute snapping (bit 1), else 10 px; when bit 1 is off or the grid is disabled, a fallback step of 10 px applies. Paste offsets 10 px, plus 10 px more each time the same spot is pasted again.
- Differs from vanilla: arrow step is the grid size (25 px by default), not 1 px / 10 px; vanilla's duplicate always offsets 10 px; overlapping lasso rule not described here (vanilla selects every overlapping box).

### Grid and snapping

| Item | Value |
| --- | --- |
| Grid on by default | yes |
| Grid size default | 25 px; snap callout slider offers 5 to 30 in steps of 5 |
| Grid type bit mask | bit 1 absolute grid, bit 2 snap edges to boxes and straight cables, bit 4 snap centres; default 6 (edges and centres on, absolute off) |
| Tolerance | 6 px to a box edge or centre; 15 px when placing a new box; 9 px to make a cable straight |
| Shift while dragging | turns snapping off for that drag |
| Grid disabled | all snapping off |
| Guides | 1 px lines in the grid-line colour between snapped edges; fade in 50 ms (fast) or 400 ms; horizontal and vertical together |
| Resize | edges snap to other boxes' edges; with a fixed aspect ratio the other axis follows |
| Absolute grid | position rounded to the grid with the canvas origin's offset added |
| Candidates | visible, unselected boxes, sorted so the nearest is checked last |

- Snap callout: 140 x 182 px; header "Grid"; labels "Snap" and "Grid Size"; three toggle rows (26 px): Edges, Centers, Grid. Connection snapping uses the same size and bit 1.

### Align, distribute, order

- Align (selection's bounding box, needs 2 or more boxes): left, right, centre (vertical axis), top, bottom, middle (horizontal axis). Space horizontally / vertically needs 3 or more.
- Alignment toolbar callout: 210 x 180 px, labels "Horizontal alignment" (Left, Center, Right, Distribute) and "Vertical alignment" (Top, Center, Bottom, Distribute); radio buttons with 15 px icon and 13 px label; tooltips like "Align selected objects to left".
- Distribute opens a small handle box around the selection (border 12 px at 100 % zoom, tab margin 8 px); dragging it spreads the boxes evenly.
- Arrange: To Front, Forward, Backward, To Back (changes Pd object order).
- Encapsulate: selected boxes move into a new sub-patch; inlet and outlet boxes are made above and below the selection, 45 px apart, inlets first then outlets, left to right; connections are rebuilt.
- Tidy, Triggerize and Connect Selection are Pd functions that the editor calls and then resyncs.
- Differs from vanilla: vanilla has no align, distribute, snap, grid, encapsulate or arrange item.

## Modes

| Mode | Behaviour |
| --- | --- |
| Edit (unlocked) | boxes select, move, resize; iolets and cables active; lasso on empty canvas; dot grid drawn |
| Run (locked) | boxes do not select; GUI objects get clicks; dragging across toggles and bangs toggles them; dot grid replaced by flat fill; iolets hidden except as overlays say; a click on empty spot clears a cable being drawn |
| Presentation | only the patch's plugin area is shown (patch width and height); connections hidden; boxes flagged to hide in presentation are hidden; outside area painted in the presentation background with a drop shadow (window corner radius, shadow 24 px / zoom) |
| Plugin | a separate window, chosen from the same picker, not a canvas mode of the same window |
| Graph mode | sub-patch drawn as a box: boxes unselectable, cables not drawn, GUI objects live |

- The status bar's edit button toggles edit and run; its chevron opens a picker (Edit, Run, Presentation, Plugin mode) with shortcuts shown. Cmd+click on empty canvas toggles lock when `cmd_click_switches_mode` is on (default on). Switching deselects everything, cancels cable creation, grabs focus and updates overlays.
- Overlays form a settings tree with separate bit masks for edit, lock and alt. Alt mode turns on with Shift+Alt or the status bar's eye button in unlocked patches.
- Differs from vanilla: vanilla has only run and edit (Ctrl+E, Ctrl held for temporary run mode); plugdata adds presentation, plugin and overlay modes.

### Overlay settings callout

- Size 335 x 200; title "Overlays" bold 15; three groups (Canvas, Object, Connection) in rounded boxes (radius 10, fill popup background contrasted 0.035). Rows 28 px; each row has three 30 x 30 icon buttons (edit, lock, alt), 25 px apart.

| Group | Item | Bit |
| --- | --- | --- |
| Canvas | Origin | 1 |
| Canvas | Border | 2 |
| Object | Index | 4 |
| Object | Activity | 16 |
| Connection | Activity | 32 |
| Connection | Order | 64 |
| Connection | Direction | 128 |
| Connection | Behind (cables behind boxes) | 256 |

- Bit 8 (Coordinate) exists in the enum but has no row. A "Debug" Yes/No row toggles connection debugging tooltips (default on).

## Hints and help

- Box tooltip: the object's description from the library.
- Iolet tooltip: the inlet or outlet text from the documentation (text before a colon is the type), or for a sub-patch the comment text of its inlet/outlet objects. While dragging a cable, the hovered iolet's tooltip shows. On touch, pressing an iolet shows it 60 px above the press.
- Tooltip window: rounded rectangle in the popup background with outline border, 14 px text, "(type) description" lines show the type in semibold; maximum width 1000 px; margins 17 px horizontal, 10 px vertical; text inset about 9 px; placed 24 px right and 6 px below the pointer, flipping left or up near the centre of the parent area. Delay 500 ms; shown only when the canvas is not locked.
- Cable message display (debug setting): after 500 ms hover, a box 8 px right and 8 px above the pointer shows the last message; padding 20 px plus 20 px shadow margin; radius 6; text 14 px, first value semibold, items 4 px apart, "(+N)" elision, maximum width half the editor. Delay drops to 0 after one show until a 500 ms exit timer resets it. Signal cables show a scope: 114 px wide plus margins, height 34 to 134 px for 1 to 8 channels, buffer 1024 samples, 8 channels, FFT order 10, repaint 5 Hz signal, 60 Hz text.
- Object menu items show their shortcut in the tooltip as "(key) label". Undo and Redo tooltips read "Undo"/"Redo" plus ": " and the last step name.
- Status bar button tooltips: Toggle grid, Grid settings, Toggle overlay alt-mode, Overlay settings, Toggle edit/run mode, Other canvas modes, Zoom level, Zoom options.
- Help: Alt+click on a box opens its help patch; the Object Browser's Show Help does the same; Show Reference opens the reference dialog.
- No hint bar that names the box, port or cord under the pointer exists in the source read. The status bar carries zoom and mode (the screenshots also show CPU).
- Search highlight (canvas find): rectangle the object's bounds reduced by the 6 px margin, fill alpha 150 and outline alpha 255 in the selected-outline colour, radius the object corner radius, fade 270 ms ease out.
- Differs from vanilla: tooltips and reference exist (vanilla has neither); vanilla's help is a patch opened through the right-click menu.

## Menus and toolbars

Status bar (bottom, 30 px tall; 36 px in touch mode), left to right:

| Item | Size | Behaviour |
| --- | --- | --- |
| Zoom label | 55 px (61 touch) | "NN%" 14 px, range 25 to 300 %; wheel changes zoom; click resets to the default zoom (setting, default 100); chevron (16 px) menu: 25, 50, 75, 100, 125, 150, 175, 200, 250, 300 %, Zoom to fit content, Jump to Origin |
| Grid button | 34 px | magnet icon toggles snapping; chevron opens the snap callout |
| Overlay button | 34 px | eye icon toggles alt mode; chevron opens the overlay callout |
| Edit mode button (right side) | 84 px | shows Edit (toolbar text colour), Run or Present (toolbar active colour); 13 px icon, 14 px semibold label; chevron (22 px) opens the mode picker |
| Touch selection helper | touch mode only | four 48 px buttons: Open or export, Help, Delete, More |

- Item spacing 10 px (14 touch). A separator in the toolbar outline colour sits at the zoom label's right edge (from 9 px to height - 9 px); a top border line at y 0.5.
- Zoom to fit uses a 24 px margin, clamped to 25 to 300 %.
- Toolbar buttons: fill is the bounds reduced by (4, 5), radius 6, hover fill in toolbar hover colour; icon height = button height / 2.7. Small icon button: icon 12 px, off alpha 0.35, toggled in toolbar active colour.

Canvas right-click menu (in order)
1. Quick actions bar, height 42: Cut, Copy, Paste, Duplicate, Delete (each at least 32 wide, label 11 px, icon 15 px).
2. The object's own items (or a disabled "Open").
3. Help and Reference (one selected object).
4. "Curved Connection" toggle (segmented off or on for selected cables), then Tidy Connection.
5. Encapsulate, Triggerize.
6. Order submenu: To Front, Move forward, Move backward, To Back (needs an object, not locked).
7. Align submenu: Tidy, Align left, Align centre, Align right, Space horizontally, Align top, Align middle, Align bottom, Space vertically (rows 170 x 24). The source swaps the icons of "Align centre" and "Align middle".
8. Properties (canvas or an object with parameters, not locked).

Popup styling: shortcut chips 10.5 px semibold, minimum width 15 px, popup background contrasted 0.08, text alpha 0.8 (0.3 disabled); description 14.5 px at x 32, icon 14 px at x 8; highlight rounded and inset 4 px; arrow popups have a 22 x 12 px arrow. Touch popup: minimum width 220, items 40 px, header 34 px; touch "Canvas menu": Cut, Copy, Paste, Duplicate, Encapsulate, Tidy Connection, Align (8), Order (4), Properties.

Menu shortcuts for the main menu and key mapping panel were not read; see Open questions.

Differs from vanilla: a status bar, grid, overlay and mode controls, a right-click menu with editing commands (vanilla's has Properties, Open, Help only).

## Inspector and palettes

Inspector (sidebar, 250 px default width; right sidebar visible, left hidden)
- Property rows 32 px in the panel (default row height in the shared control 34 px); title row 18 px; content width = sidebar width - 16 px. Label drawn at 0.85 of row height. Control area is the right half of the row, inset 8 px, up to 22 px tall.
- Property kinds: string, float, int, colour (with and without alpha), bool, combo, float range, int range, font. Sections are grouped by category with a disclosure triangle; section title height 28 px, 14.5 px semibold; sections are cards (radius 10, 1 px separator outline, inset 8 px top and bottom).
- Several boxes selected: shared properties are shown; differing values show "(mixed)" (14.5 px, 55 % alpha, 30 % disabled); a mixed combo or font starts empty. Size, Position and Height are hidden for multi-selection.
- Properties can be disabled until toggles are in a given state. A 23 x 23 px reset icon (tooltip "Reset to default") resets all properties of the selection.
- Each property edit opens a "properties" undo step; editing another starts a new one.
- No selection: "(no inspector selection)", 14 px, alpha 0.5, 30 px high.
- Canvas-level parameters (right-click empty canvas): Is graph, Hide name and arguments, X range, Y range, Width, Height, Graph position, Graph size.
- Control styles: segmented bool (track alpha 0.07, radius 6, "on" segment of No/Yes and Off/On in selected-outline colour); colour field with swatch (radius 4), checkerboard 4.5 px, hex text 13 px (6 or 8 digits); number field text 14.5 px, 3 decimals, invalid input outlined red 2.5 px; range as two half-width numbers; path field 14 px with left-truncated "..."; action row icon 12 px, label 15 px; font dropdown entries 150 x 23 px at 15 px.
- Settings search panel: 40 px title bar, search area 42 px, placeholder "Type to search for settings", radius 12.

Palettes (side panel of reusable snippets)
- Minimum width 300 px. Search box (26 px) with placeholder "Type to search palettes"; search lists every item whose name contains the text, in one "Search" list.
- Tabs: 26 px high, 4 px gap, 13.5 px text, width = text + 20 px; wrap to new rows (rows snap at 30 px); drag to reorder; double-click or right-click > Rename; Export writes a `.pdpalette` file (JSON; XML also imports); Delete removes. Add button 26 px wide with menu: New palette, Import palette, Add default palette (submenu).
- Built-in palettes: Generators, Filters, Effects, Sequencers, Extra.
- Items: rows 40 px, rounded box (radius 5) inset 16 px left and right, 4 px top and bottom; single boxes dashed (5 px dash, 0.5 px stroke); sub-patches show inlets and outlets as arcs (max radius 5 px, signal and data colours) on the top and bottom edges. Name label centred, text colour = item background contrasted 0.8. Hover shows a reorder grip (30 px from left) and a delete button (25 x 25, 30 px from right). Drag the item onto the canvas to place it.
- Item colour: right-click opens a 168 x 76 px picker callout with nine 24 px circles (8 px gaps, 5 per row): default, light orange, light yellow, light green, mint, light blue, lavender, light violet, pink, then an eyedropper opening the full picker.

Add-object menu (popup, or dialog in touch mode)
- 670 x 400 px; search field 36 px high with placeholder "Search objects..."; left sidebar 130 px with category rows (26 px, 14 px text) and an "Object Browser" button (30 px).
- Categories: Essentials, User Interface, General, Data, MIDI, Input & Output, Signal Utility, Sources, Envelopes, Filters, Effects, Math. In HVCC mode: Essentials, User Interface, General, MIDI, Input & Output, Oscillators, Effects, Math, Signal Math.
- Items: 64 x 64 px cells with a 30 px glyph and 13 px label; section headers 26 px, 15 px semibold; margin 8 px. Search results are 28 px rows: items whose name starts with the query first, then items containing it (name, label or tooltip), then up to 50 library-documentation hits; each row shows name (14 px semibold), description (14 px, 60 % alpha), and a text icon. A category click scrolls to its section and clears the search.

Object Browser (dialog)
- Title bar 40 px; category list 170 px (rows 25 px) with origins (ELSE, cyclone, vanilla, Gem, heavylib, pdlua, plugdata) and "All"; object rows 45 px; viewer 260 px with origin pills (10.5 px semibold), title (18 px), a preview of the box with iolets (9 px), INFO rows (Type, Inlets, Outlets, 13 px), DESCRIPTION (13.5 px); buttons Show Help and Show Reference (25 px). A search button (38 x 38 px) toggles a field; typing anywhere searches; Return drops the selected result; Escape closes.
- Origin pill colours: ELSE rgb(245,124,38); cyclone rgb(12,110,232); vanilla rgb(36,143,95); Gem rgb(140,51,204); heavylib rgb(217,38,105); pdlua rgb(34,130,195); plugdata rgb(184,145,20).

Differs from vanilla: vanilla has no inspector or palettes; its Properties dialogs are per object and box colours are global only.

## Colours and fonts

Theme values are ARGB hex strings (alpha first). Built-in themes: max, classic, classic_dark, dark, light, warm, fangs. Default pair: light and dark. About 45 colour roles:

| Group | Roles |
| --- | --- |
| Toolbar | background, text, hover, active, outline, selected-tab background |
| Canvas | background, text, dots, presentation background, data, connection, signal, gem, graph resizer, grid line |
| Object | GUI background, GUI internal outline, text-object background, comment text, outline, selected outline, iolet area, iolet outline |
| Popup menu | background, active background, text, outline |
| Other | caret, outline, scrollbar thumb |
| Properties panel | background, foreground, text, active background |
| Sidebar | background, text, active background |

| Role | Light | Dark |
| --- | --- | --- |
| Canvas background | FAFAFA | 232323 |
| Canvas dots | 909090 | 7F7F7F |
| Object outline | B7B7B7 | 555555 |
| Selected outline and data | 007AFF | 42A2C8 |
| Connection | B3B3B3 | E1E1E1 |
| Signal | FF8500 | FF8500 |
| Gem | 01DE00 | 01BE00 |
| Toolbar background | F1F1F1 | 191919 |
| Toolbar text | 373737 | not read |
| Toolbar active | 007AFF | 42A2C8 |
| Popup background | ECECEC | 191919 |
| Popup active | not read | 282828 |
| Panel background | F7F7F7 | 2C2C2C |
| Sidebar | F4F4F4 | 191919 |
| Grid line | 007AFF | 42A2C8 |

- The built-in "max" theme: canvas background E5E5E5, object background 333333, selected and data 72AEDF, signal E1EF00, gem 01BE00.
- Theme flags: `connection_style` (1, 2, 3), `straight_connections`, `connection_look`, `square_iolets`, `square_object_corners`, `iolet_spacing_edge`, `object_flag_outlined`, `highlight_syntax`.
- Other colour values: lasso fill = selected-outline colour at alpha 0.075; lasso outline = canvas background mixed 65 % towards the selected-outline colour, 0.75 px (scaled inversely with zoom); snap guide 1 px grid-line colour; connection shadow as above; scrollbar thumb rounded, 1 px inset, 0.25 brighter on hover; patch border handle colour = canvas dots colour.

Fonts: Inter variable (default UI font), Roboto Mono variable (monospace), an icon font (private-use codepoints from U+E000), Noto Emoji fallback (plus Hiragino on macOS). Semibold is weight 600, bold 700; a face without a weight axis gets synthetic bold. Default text size 15 px. Tabular figures use the `tnum` feature. Icons are drawn at height / 1.2 when no size is given.

Dimensions

| Item | Value |
| --- | --- |
| Corner radii (constants) | window 12 px; large 10 px (cards, sections, graph and overlay boxes); default 6 px (buttons, popups, text fields, tooltips, tags); resize handle 2.75 px |
| Elevation Control | layers {spread 0, offset 1, blur 1, opacity 0.12} and {0, 1, 3, 0.06} |
| Elevation Card | {0, 1, 3, 0.08} and {-1, 3, 8, 0.06} |
| Elevation Popup | {1, 1, 6, 0.10} and {3, 2, 17, 0.055} |
| Elevation Window | {1, 2, 7, 0.12} and {2, 4, 16, 0.10} |
| Canvas | 128000 px square, origin at its centre; minimum patch size 11 px from the origin |
| Patch border handle | 8 x 8 px pill, 2 px inset when idle |
| Graph area | minimum 12 x 12 px; resize border 4 px; corner squares 9 x 9 px; Shift+drag moves it; hidden when locked |
| Dot grid | spacing = grid size (25 if the size is 0); dot radius 1 px, growing to 3 px at 25 % zoom; alpha = zoom x 0.8 (max 1); below zoom 1 every third dot for sizes 20 and 25, below 0.5 every sixth; other sizes every fourth or eighth; major dots stronger; tile 300 px |
| Window default | 1000 x 660 px |
| Autosave | on, every 5 (unit not stated) |

Default settings: `grid_enabled` true, `grid_type` 6, `grid_size` 25, `default_zoom` 100, `global_scale` 1.0, `touch_mode` false, `cmd_click_switches_mode` true, `patch_downwards_only` false, `show_minimap` 2, `centre_resized_canvas` true, `theme` "light", `left_sidebar_width` 250, `right_sidebar_width` 250, `suggestions_size` 560 x 240, `console_history_size` 800.

## Keyboard and mouse

| Gesture | Result |
| --- | --- |
| Click empty canvas | deselect (not with Shift); lasso in edit mode |
| Cmd+click empty canvas | toggle lock (setting on by default) |
| Double-click empty canvas (edit) | create a box at the pointer |
| Right-click canvas or box | canvas right-click menu |
| Middle-drag, or the pan key held | pan (selection disabled meanwhile) |
| Drag box | move (5 px threshold) |
| Alt+drag | duplicate and move |
| Shift+drag over cable | insert box into cable |
| Shift+drag connected box | unplug and re-wire |
| Drag corner or edge | resize |
| Press-hold (over 100 ms) and drag from iolet | connect |
| Click iolet, click iolet | connect |
| Shift+click iolet | connect every selected box |
| Escape | cancel cable creation or the new-box editor |
| Arrows / Shift+arrows / Cmd+arrows | nudge grid size / 1 px / 4 x grid size |
| Tab | cycle selection |
| Shift+Return in the box editor | semicolon and line break |
| Wheel over the zoom label | change zoom |
| Double-click cable | add or remove a corner |
| Shift+double-click, two cables selected | swap destinations |
| Drag segment / handle | move segment / move the cable end |
| Alt+click box (no drag) | open help |
| Object menu: type | search; drag an item to the canvas |
| Object browser: type, Return, Escape | search, drop result, close |
| Shift+Alt | alt-mode overlays |

Undo and redo: a patch-level stack of named steps ("Drag", "Resize", "Move", "Duplicate", "Connecting", "Align objects", "Encapsulate", "properties"). Undo first hides any new-box editor.

Other behaviour: the canvas rebuilds its boxes and cables from the Pd patch after each change (asynchronously); the inspector updates asynchronously after a resize. The patch's top-left sits at the canvas centre; a dashed patch border and origin lines show the patch size. Settings keys also include `overlays`, `palettes`, `themes`, `native_window`, `hvcc_mode`, `border`.

## Conflicts settled

| What | Winner | Why |
| --- | --- | --- |
| Grid size: 20 in the grid header, 25 in the settings defaults | 25 | the grid reads its size from settings at start-up; the header value is overwritten |
| Keyboard nudge "default 20 px" | 25 px | follows the grid size |
| Dot grid spacing 50 image px in the plugdata screenshot vs 25 px in code | code (25 px) | code over screenshots; the screenshot was probably at 2x display scale (not verified) |
| Tooltip delay and corner radii "assumed" vs read | read values (500 ms; 12, 10, 6 px) | source over assumption |
| Built-in "max" theme has a light canvas (E5E5E5) vs a dark Max canvas in a screenshot | theme data | the screenshot shows Max 9 itself, not plugdata's theme |
| Hint bar: unresolved in one note, "none" in the other | none | no hint bar in the source read; tooltips only |
| Tooltip placement 24 px right, 6 px below vs cable message display 8 px right, 8 px above | both | they are two different components |
| Overlay names "Activation state" and "Connection activity" vs UI labels "Activity" under Object and Connection | both | the first are stored names, the second are the dialog labels |
| Website pages as an editor manual | none | the pages held no editor facts; all facts come from the source |

## Open questions

1. Object corner radius: one note gives 2.75 px for boxes; the constants file names 2.75 px as the resize handle radius and gives 6 px as the default; which value boxes use was not checked.
2. How the toolbar's Distribute buttons relate to the drag-handle box described under Arrangement, and whether both exist as separate paths, was not read.
3. Windows shortcuts for plugdata's menus, the key mapping panel, the main menu and the Edit/Put equivalents were not read; whether Cmd maps to Ctrl on Windows is assumed.
4. No editor manual was found on the project web site (only links and an object catalogue that did not load).
5. Autosave interval unit.
6. Contents not read: colour picker, draggable number, markup display, welcome panel, tree view, suggestion popup, icon body, the rest of the dialog hub, other dialogs, the study patch.
7. Dark values for toolbar text and light value for popup active were not captured.
