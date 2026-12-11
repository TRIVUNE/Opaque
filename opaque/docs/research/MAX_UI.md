# Max 9 patcher UI: merged facts

Facts only, in own words. Names of menus, commands, attributes, keys and exact values are kept. Colours are hex; "a" means alpha. Trust order used: Max's own data files and SDK source, then its documentation text, then screenshots (visual estimates, not sampled).

Shortcut convention: the data file `maxinterface.json` lists a key letter and, where they differ, a Mac and a Windows form. The guide shows that the main modifier on Windows is Ctrl and that Option on macOS is Alt on Windows (for example the guide's Encapsulate is Ctrl+Shift+E and the file's is "Shift+E"). Keys below are written with Ctrl and Alt for Windows. Some Windows forms are inferred this way and marked "(inferred)".

## Sources

| Source | What it is | How far read |
| --- | --- | --- |
| User guide pages, patching slice (20 pages: patching, patch_cords, patching_mechanics, objects, messages, inspector, patcher_window, action_menu, preferences, sidebar_search, documentation_window and others) | Max 9 documentation text | All 20 read in full. The 51 embedded example patches of one page are encoded and were not read |
| User guide pages, rest (28 pages: colour palette, themes, dynamic colours, format palette, styles, syntax colouring, debugging, illustration mode, console, abstractions, bpatchers, subpatchers, projects and others) | Max 9 documentation text | All 28 read in full |
| User guide images | 422 images of the 48 pages | All viewed on scaled contact sheets, so small icons and text are only roughly legible. Colours are visual estimates |
| Reference pages for jbox, patcher, bpatcher, comment, message, number, flonum, button, toggle, inlet, outlet, panel, thispatcher, pcontrol | Max 9 object reference XML | 14 of 14 read in full |
| `maxinterface.json` (menus, toolbars, controls, shortcuts), `maxclues.json` (hover text), `maxcolors.json` (colour ids), 7 object palette files | Max 9 interface data files | All read in full |
| Max SDK headers `jpatcher_api.h` and `jgraphics.h` | Public header files (MIT licence) | Both read in full |
| 29 `*.maxtheme` and 18 `*.maxstx` theme files | Max 9 colour themes | `.maxstx` read in full. `.maxtheme` files parsed by script (every colour id and every style default), not read as text. 68 patcher-related ids tabulated out of 277 |
| `Max.exe` disassembly (Ghidra) | The program itself | Only the cord class setup, hint setup, patcher command setup and parts of align code. Cord and box paint code and curve maths were not reached |

## Boxes

### Kinds

| Kind | Facts |
| --- | --- |
| Object box | Text is name, then arguments, then `@attribute value` pairs (order of attributes free). Arguments initialise and do not track later state. Some arguments fix the inlet count. A matching UI class replaces the text box when the text is finalised. Autocomplete lists matches with an `o` icon (object) or `P` badge (abstraction) and a description after a dash |
| Message box | Rounded-corner box that sends its contents on click or on bang. Two inlets (left: trigger, `$1` to `$9` filled from input; right: set without output), one outlet. `,` sends several messages in order, a leading `;` sends to a named receiver, `\` escapes one character, double quotes escape a run |
| Comment | Plain text, no frame and no ports. Optional bubble form: `bubble`, `bubbleside` (Top, Left, Bottom, Right; default Left), `bubblepoint` (0 to 1, default 0.5), `bubbletextmargin` (default 5 px). Background `clearcolor` is fully transparent in every theme |
| Number box (`number`, `flonum`, also `listbox`, `textbox`) | Right-pointing triangle at the left (hidden with `triangle 0`), value at the right. Two outlets (value; bang on Tab). Dragging changes the value while locked; arrow keys step by 1, Shift by 10, Alt by 0.1 (float). Signal variant shows a cyan wave icon |
| `button`, `toggle`, `panel` | Basic UI objects. Toggle draws an X (or an SVG). Panel: Rectangle, Circle, Triangle or Arrow shape, default size 69 x 57 px, `rounded` default 8 px, `shadow` positive raised and negative recessed, default fill a gradient |
| Other UI objects | Sliders, dials, meters, `preset`, `nodes`, `multislider` and others draw their own face. A `jspainterfile` (JavaScript `paint()` function) can replace a face. `jsui` is a drawing surface |
| Code box objects | `codebox` variants for several languages in the Code palette group |
| Subpatcher (`p`, `patcher`) | Embedded patcher. Its inlets and outlets are the `inlet` and `outlet` boxes inside, in left-to-right order. Double-click opens it. Initialised before its parent |
| Abstraction | Object whose name matches a saved `.maxpat` on the search path. Opened read-only from a locked parent. `#1` to `#9` take the object's arguments, `#0` becomes a number unique per instance. `patcherargs` outputs the arguments. Help file is a `.maxhelp` of the same name |
| Bpatcher | Shows a patcher's interface inside a box. Attributes: `name`, `embed`, `args`, `offset`, `border`, `bgmode`, `clickthrough`, `lockedsize`, `lockeddragscroll`, `enablehscroll`/`enablevscroll` (default 0), `openinpresentation`. Size comes from the file's `openrect`, or from the presentation objects if none |
| `inlet`, `outlet` boxes | Inspector-only attribute `comment` is the hover text of the matching port. `cool` marks an inlet as cold. Up to 250 signal inlets |
| Prototype, snippet | A prototype is a saved set of attribute values for one object (`.maxproto`). A snippet is a saved group of boxes with a preview picture (`.maxsnip`) |

Palette order of basic boxes (from the reference pages): message 2, comment 3, button 4, toggle 5, number 6, flonum 7, inlet 8, outlet 9, bpatcher 11.

### Anatomy and hit testing (SDK)

- A box has a patching rectangle and a separate presentation rectangle, per view (the same box can differ between windows). `patching_rect` default is `0 0 100 0`; `presentation_rect` default `0 0 0 0`. Aliases give position only or size only.
- The paint parameters of a box are: inlet tab height and vertical offset, outlet tab height and vertical offset, corner size, border thickness, border colour, fill colour. The header gives no values for them.
- Hit-test results: nothing (a hole), box body, inlet, outlet, grow handle, cord, cord in a locked patcher (used for probing), border. The border is drawn when selected and selects or moves the box only when unlocked.
- Paint flags of a box decorator: selected, draw first inlet, no grow, outline, locked, highlighted inlet index, highlighted outlet index (one of each at a time).
- Box creation flags include: no frame, draw first inlet, draw inlets last, ignore click when locked, can take focus on click, start in background layer, text field, fix width, font attributes, mouse-drag delta (hides the pointer during a drag, used by number boxes), colour message, draw inlets and outlets when locked (off by default), draw background fill, multitouch.
- Resize behaviour is a class flag: default is width only; GROWY keeps the aspect ratio; GROWBOTH is free; NOGROW has no handle.
- A box can cache its drawing in named off-screen layers per view (start, end, paint, invalidate, remove).
- Text field defaults: margins left 4, top 3, right 4, bottom 3 px. Boolean options: `editonclick`, `selectallonedit`, `noactivate`, `readonly`, `wordwrap`, `useellipsis`, `autoscroll`, `wantsreturn`, `wantstab`, `underline`; empty-text string.
- Common box attributes (reference page): `presentation` (0), `background` (0), `hidden` ("Hide on Lock", 0), `ignoreclick` (0), `color` ("Border Color", default `accentcolor`), `textcolor` (default `textcolor_inverse`), `fontname`, `fontsize`, `fontface` (regular, bold, italic, bold italic), `textjustification` (left, center, right), `annotation`, `hint`, `valuepopup` (0), `valuepopuplabel` (None, Hint, Scripting Name, Parameter Long Name, Parameter Short Name), `varname` (letters, digits, `.` and `:` only; unique per patcher), `jspainterfile`.
- Font sizes offered: 8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 30, 36, 48, 64, 72. The Format palette shows Arial 12 as the font in one screenshot. The `tallnewobj` patcher attribute (default 0) makes new object boxes slightly taller.

### Sizes seen

| Item | Value | Source |
| --- | --- | --- |
| Text object height, Inspector read-outs | 22 (also one 26) | images |
| Width of `cycle~`, `random`, `click~` | 43 or 54, 73, 39 | images |
| Slider read-out, dial read-out | 75 x 15, 40 x 40 | images |
| Size status line example | w 45 h 22, then w 195 h 22, then w 195 h 81 (multi-line text) | images |
| Panel default | 69 x 57 | reference page |
| Zoom control | 66 px long, minimum 58 | `maxinterface.json` |

### Text editing and resizing

- New object: `n` in an unlocked patcher, double-click on empty canvas, or drag from the top toolbar. Enter or a click outside finalises. Preference "Space Bar Accepts Autocompletion" exists.
- Edit text: select and press Return, or double-click. Typing with a box selected starts editing (preference "Typing Edits Selected Box"; "Edit Box Text on Click"). Changing the text usually recreates the object and resets its state.
- Fix Width shrinks a text box to its text; for non-text objects it restores the default size. Preference "Auto Fix Width" (key `W`) keeps width tracking the text while typing.
- Resize by dragging a corner handle (white squares). Shift keeps the aspect ratio on UI objects and, on a text object, changes the font size with the height. Comment and message boxes keep their height and reflow when the width changes.
- Syntax colouring in object boxes: four roles (object name, attribute name, object argument, attribute argument). Per-patcher override is the "P" icon in the Format palette; it does not reach subpatchers.

### Ports

- Inlets are tabs on the top edge and outlets on the bottom edge (images). A port is drawn as a ring with a centre dot; the colours differ for connected and unconnected state (see Colours). Inlets and outlets are not drawn in a locked patcher unless the class asks for it.
- Hot and cold: the leftmost inlet is usually hot (triggers output); other inlets are usually cold (store only). A hot inlet is tinted salmon and a cold one cyan.
- Hover over a port in an unlocked patcher shows a short description (assistance). A port of a subpatcher or abstraction shows the `comment` of its `inlet` or `outlet` box.
- Spacing rule, tab size and port count limits for object boxes are not given in any source read (see Open questions).

### States

| State | Look |
| --- | --- |
| Selected | Frame in `patcher_box_selection`, white corner handles, a grow handle; images show a blue outline. A rubber-band area uses `box_selection_background` |
| Group member selected | Thin black group border |
| In presentation | Frame in `presentation_frame` (see Colours); guide text says pink |
| Hidden on lock | Vanishes when locked |
| Background layer | Drawn behind foreground boxes |
| Frozen or changed attribute | (Inspector) changed values show in blue |
| Bogus (unresolved) object | Colour `object_bogus_color` |
| Hovered (Max Console row hover) | Green highlight; Parameter Window "Reveal" highlights yellow |
| Pending events (debug) | Orange count bubble on an outlet |

## Cords

### Kinds and look

| Kind | Carries | Look in the guide legend image |
| --- | --- | --- |
| event | Max messages (scheduler) | thin solid grey |
| signal | audio blocks | dashed, yellow with dark or grey stripes |
| MC | multichannel signals | dashed cyan |
| matrix | Jitter matrices (CPU) | dashed green |
| texture | GL textures (GPU) | dashed blue |
| geometry | half-edge geometry | dashed red |

The theme files hold one cord colour, `patchlinecolor`, and no per-kind colours; per-kind styling is cosmetic and only seen in images. A cord is its own object with: start and end box and port, a themed colour, `hidden`, `background` (draw behind boxes), `disabled`, `midpoints` (segments), `straightthresh`, `straightstart`, `straightend` (a nearly aligned cord is drawn straight), `pulsationtime` (a cord pulses when data passes), `channels`, `wiretap`, `editactive`. Messages it accepts: insert segment, remove segment, set midpoint, offset all midpoints, straighten, line up. Update types: disconnect, connect, order.

### Drawing

- Default shape is a smooth S-curve from the bottom of an outlet to the top of an inlet. Preference "Curved Patch Cords" off gives straight lines with sharp corners.
- Segmented cords: one cord with a list of midpoints. Preference "Segmented Patcher Cords" sets which kind new cords are. Menus: Route Patch Cords (routes around boxes), Align Connections (snaps boxes to the port a cord leaves), Align (curved to segmented, aligned segments), Remove All Segments.
- Preference "Patch Cord Wiggle Time" (ms) sets the wiggle animation while patching; 0 turns it off. Preference "Prioritize Patch Cords" selects a cord that lies over a box. View toggle "Show Objects Over Connections" swaps the drawing order. View toggle "Show Connections" hides or shows cords while unlocked. Cords can carry a `hidden` attribute.
- Cords from one outlet fire right to left (Illustration Mode shows this order).
- Cord colour: right-click, Color..., or "Patchline Color" in the Format palette for the whole patcher. Script connection can pick one of 16 standard cord colours by index.

### Selection, creating, editing, deleting

- Select a cord by clicking it. Rubber-band selection with Alt held also selects cords. A selected cord shows a green circle at one end and a red circle at the other (which is which is not stated).
- Create: drag from outlet to inlet, or click an outlet then click an inlet, or drag a handle of a selected cord. Shift held at the end of a connection starts a new cord from the same port. Mouse position can decide where a new auto-connected object lands (preference "Mouse Position Determines Auto-Connection").
- Re-connect: drag one handle to move that end; dragging both moves several cords between objects. A cord can also shift along the ports of an object.
- Insert an object into a cord: Shift-drag the object onto it with its first inlet aligned. Shift-drag an object with one cord in and one out off a cord to remove it. With a cord selected, Shift+N inserts a new object into it.
- Segmented cord drawing: Shift-click an outlet (when the default is curved), click each bend, click the target. Alt-click removes the last segment while drawing. Ctrl-click (Windows) cancels the whole in-progress cord. Holding Ctrl while making a corner over an object stops auto-connection.
- Delete: select and press Backspace or Delete, or drag a handle to empty space, or Delete in the cord menu.
- Disable: right-click, Disable Patcher Cord (and Enable). Hide on Lock / Show on Lock appear in the guide's cord menu (see Open questions).

### Debug badges on cords

- Watchpoints: Print (blue `#5FADD2` in default), Monitor (orange `#EAA158`), Break (red `#DD4652`), disabled `#CCCCCC`. Probes (Event, Signal, Matrix) show the last message or a meter, scope or history on hover.
- Pending events: an orange bubble with a count on an outlet, with a close button.
- Cord context menu (image): Delete, Align, Route Patch Cords, Remove All Segments (grey when straight), Add Watchpoint (Print, Monitor, Break), Remove Watchpoint, Show Watchpoints, Clear Event Probe, Convert Last Message to Object, Enable Patch Cord, Disable Patch Cord, Color....

## Arrangement

### Placing and moving

- Drag a box in an unlocked patcher. Arrow keys nudge; Shift+arrow moves further. While moving the status line reads Move Object with delta and position. Alt held while dragging a selection copies it first.
- Paste and Duplicate: the copy lands offset; repositioning it sets the spacing that later pastes repeat. Preference "Keep Duplicated Objects in View" keeps copies on screen. "Paste Replace", "Contextual Paste" (at the click), "Paste Picture" (makes an `fpic`), "Copy Compressed" (text copy that New From Clipboard can open).
- Drag to create: Shift+Alt and drag a box to create a new connected box (Patching Mechanics, on by default, preference "Enable Patching Mechanics"). With a box selected, Alt+Up selects the cord into it, Alt+Down the cords out, Alt+Left and Alt+Right rotate through cords.
- Patching Margin (bottom toolbar toggle): lets scrolling go past the last box. Scrollbars are on by default (`enablehscroll`, `enablevscroll` 1). A Navigate window can sit in the bottom-right corner for zoom and scroll.

### Snap and grid

| Item | Value | Source |
| --- | --- | --- |
| Grid size (`gridsize`) | 15 15 px | reference page, image |
| Show grid on open (`gridonopen`) | off | reference page |
| Snap to Grid on open (`gridsnaponopen`) | off | reference page |
| Snap to Objects on open (`objectsnaponopen`) | on | reference page |
| Snap to Pixel (`integercoordinates`) | off; rounds all positions and sizes to whole numbers at any zoom | reference page |
| Grid visibility | Only in the unlocked background; drawn as a dot pattern in images | reference page, images |
| Suspend snapping while dragging | hold Ctrl (Windows) | guide |
| Box Snap Margin | preference, px; boxes snap position or size to nearby boxes within it; default not given | guide |
| Box animation time (`boxanimatetime`) | 200 ms | reference page |
| Layout Bubbles | preference; coordinates shown in a bubble, or in the Clue Bar when off | guide |

- Apply Grid: Apply 1x1 Pixel Grid, Apply Current Grid (to position, or to position and size).

### Align, distribute, group, scale

- Align (menu `lineup`): Left, Center, Right, Top, Middle, Bottom. Left, Center, Right align to the leftmost or topmost box's edge or centre; Bottom uses the lowest bottom edge; Middle centres each box. With a cord selected, Align straightens it and routes around boxes. Auto Align aligns along the axis the boxes are longer along.
- Distribute Horizontally and Vertically equalise spacing; handles then appear for further equal-spacing edits.
- Group Objects: a group is selected as one; resizing a group scales the spacing between members, not the members. Ungroup Objects reverses it.
- Scale (sizing box around the selection) and Scale Spacing (sizing box that changes spacing). Select Connected, Clear Some Space (make room in the patcher).
- Encapsulate moves the selection into a new subpatcher and adds `inlet` and `outlet` boxes for the crossing cords. De-encapsulate copies a subpatcher's boxes back. Both create new objects and reset their state.

### Layers and order

- New boxes go on top. Bring to Front, Bring Forward, Send Backward, Send to Back act within the box's layer.
- Include in Background moves a box to the background layer, which draws behind the foreground layer. View: Show or Hide Foreground, Show or Hide Background, Lock Background (a locked background cannot be selected, so boxes can sit on top of it). Cords have their own `background` flag.

### Presentation

- Each box can have a separate presentation position and size and an "Include in Presentation" flag. Add to Presentation and Remove from Presentation are Object menu commands. Boxes animate between the two layouts when the mode is toggled. `openinpresentation` opens a patcher in presentation; `openrect` fixes the initial window rectangle.
- Multiple views: New View (bottom toolbar Patcher Windows, or right-click a bpatcher, Object, New View). Each view has its own lock state, presentation state, zoom and window rectangle.

## Modes

| Mode | What it does |
| --- | --- |
| Unlocked (edit) | Create, move, resize, delete, connect. Default for a new patcher. Toggle `E` (Ctrl+E). Per view, so one patcher can be locked in one window and unlocked in another |
| Locked (perform) | UI objects respond to the mouse. No editing by mouse or keyboard. Grid hidden. Hidden-on-lock boxes vanish. `hint` text shows on hover |
| Operate While Unlocked | UI objects respond while unlocked. Shift-click selects a UI object without changing it; Shift-drag moves it. Holding Ctrl (Windows) operates objects without enabling the mode |
| Presentation | Shows only boxes with the presentation flag, at their presentation rectangles. Option+E (Alt+E). Captions swap "Presentation Mode" and "Patching Mode" |
| Read-only | Abstraction instances, bpatchers, `poly~`, `pfft~`. The lock slot shows a pencil, "Modify read-only". Ctrl+E does not unlock it; the icon must be clicked. Edits change the original file for every instance |
| Debug | Turned on from the Debug menu or the wrench icon. The patcher cannot be edited or operated and the window cannot be closed while debugging. Break watchpoints pause with Continue, Step and Abort |
| Illustration | Global slow motion: messages travel one step at a time along cords. Breaks and Step still work. Events wait in per-outlet queues (size in preferences, 0 unlimited; oldest overwritten when full) |
| Probing | Event, Signal, Matrix probes per cord; hover shows contents |
| MIDI and Keyboard mapping | Modes with their own colours (`live_midi_assignment`, `live_key_assignment`); exit caption "Exit MIDI Mapping Mode" |
| Gen, RNBO, Max for Live windows | Auto-Compile (on by default) compiles on each change; Compile button when off. Max for Live Preview passes audio and MIDI through while editing |
| Mute and Solo | Optional bottom-toolbar buttons. Mute silences this patcher; Solo silences all non-soloed patchers |
| Audio On/Off | Power button top right and bottom; glows orange when local audio is on through `dac~ @local 1` or `startwindow` |

## Hints and help

| Mechanism | Facts |
| --- | --- |
| Clue Bar | Bottom bar names the object under the pointer and shows its description (`annotation` attribute, or the built-in digest). Clicking the name opens more information with a Reference item. Per-patcher `cluebar`: Current Preference, Yes, No. Menu: Clue Bar (Alt+C). A Clue window variant exists (`showclue`) |
| Assistance | Preference (`s` key). On: bubbles describe a port when the pointer is over it. Off: the description goes to the Clue Bar. Port text comes from the port's `comment`. Patcher attribute `assistshowspatchername` adds the patcher name |
| `hint` attribute | Pop-up shown on hover only in a locked patcher (pale yellow rounded box in images). "Help in Locked Patchers" (key `H`) makes Alt-click open help in a locked patcher |
| `annotation` attribute | Clue text for the box; user annotation background is a separate colour |
| `valuepopup` | A caption with the current value while the pointer is over a single-value object or while it changes |
| Hint system | Own clue window with a configurable hint delay (value not read). A box can have hint tracking on or off |
| Status text while dragging | Move Object: name, dx, dy, x, y. Size Object: name, dw, dh, w, h (in the Clue Bar or in layout bubbles). A bpatcher offset drag shows the pixel offset |
| Hover clues in `maxclues.json` | Resize handle: "Size Object" / "Drag this box to change an object's size". Action button: "Object Action Menu" / "Click this button to show the action menu for an object". Plus watchpoint badge texts and one clue per menu command (see Menus) |
| Quickref | Right-click or Ctrl-click an inlet: list of attributes with defaults and messages with argument types. Choosing one creates an attached `attrui` or message box |
| Help and reference | Alt-click a box (or right-click, Open Help) opens its help patch. Open Reference opens the reference page. Help menu: "Open <name> Help" (Shift+H, file) and "Open <name> Reference" (Shift+R); "Extra Help" greyed if none. Key `?` or `/` in unlocked patcher gives more info on keys |
| Reference sidebar | Right toolbar Reference icon: summary of the selected object (arguments, messages, attributes, See Also) with previous, next, Open Full Reference, Open Help File |
| Max Console | Errors, warnings and `print` output. Colours: grey or white status and `print`, yellow warnings, red errors, blue internal bugs. Hover on a row highlights the object green; double-click scrolls to it. A badge on its button counts pending errors |
| Key list | `x` in an unlocked patcher shows all single-key commands (see Keyboard and mouse) |
| Documentation window | Help menu, User Guide: User Guide, Object Reference and Package Documentation sections, search popup grouped by Objects, Gen, RNBO, User Guide, Examples, Posts, Plugins with "Show N more results" |

## Menus and toolbars

Windows menu bar order: File, Edit, View, Object, Arrange, Options, Debug, Extras, Window, Help. Mac adds an Apple menu and puts Window before Extras. Keys from `maxinterface.json` unless marked guide.

### Edit

| Item | Key | Notes |
| --- | --- | --- |
| Undo, Redo | Ctrl+Z, Y | Redo is Shift+Z on Mac |
| Cut, Copy, Paste | Ctrl+X, C, V | |
| Paste Replace | Alt+V | Also Paste Using Defaults, Paste and Match Style |
| Copy Compressed, Duplicate | , Ctrl+D | |
| Select All | Ctrl+A | |
| Delete | Del | |
| Clear Some Space, Select Connected | none listed | |
| Encapsulate, De-encapsulate | Ctrl+Shift+E, Ctrl+Shift+D | guide and file agree |
| Find, Find Next, Find Previous | | Find bar at the top of the patcher; counts matches; Select All, Prev, Next buttons |
| Reinitialize | | sends loadbang and resets parameters |
| Paste From | | submenus per package and User Snippets |
| Edit (lock toggle) | Ctrl+E | |
| Inspector Window, Parameters | | |

### View

| Item | Key | Notes |
| --- | --- | --- |
| Edit | Ctrl+E | captions Unlock and Lock |
| Operate While Unlocked (`autolockunselected`) | Shift+Alt+E | |
| Presentation | Alt+E | |
| Grid | | caption Show Grid and Hide Grid |
| Snap to Grid | Alt+G | |
| Snap to Objects | Shift+Alt+G | |
| Patching Margin | Shift+Alt+M | |
| Zoom In, Zoom Out | `=`, `-` | Ctrl on Windows (guide: Ctrl+= and Ctrl+-). About 10 percent per step |
| Show at 100% | `1` | disabled when already 100% |
| Zoom In by 1%, Zoom Out by 1% | Shift+`=`, Shift+`-` | |
| Clue Bar | Alt+C | |
| Toolbar, Sidebar, Browser Bar | `8`, `2`, Alt+B | Sidebar is `patcherdrawer`: holds Max window, Inspector, Reference, Object Explorer |
| Show Connections | `C` | "Make patch cords visible when the patcher is unlocked" |
| Show Foreground, Show Background, Lock Background | Alt+L (lock) | |
| Show Objects Over Connections | | toggle with its own caption pair |
| Show CPU Usage | | |
| Highlight Object Under Cursor | Alt+J | preference flag |
| Initial Window Location | | Define Fixed and Clear variants |
| Magnifier | F5 | |
| Inspector | `I` | Shift+I for the separate window; `/` for the floating inspector |
| New View | | |

### Object

| Item | Key | Notes |
| --- | --- | --- |
| Fix Width | `J` (Ctrl+J) | file; guide also states Ctrl+J for Auto Align (see Conflicts) |
| Auto Fix Width | `W` | preference |
| Name... | `'` | scripting name |
| Color... | `C` | colour picker for boxes or cords |
| Show Fonts | `T` | |
| Hide on Lock, Show on Lock | `K`, `L` | |
| Ignore Click, Respond to Click | | |
| Add to Presentation | Shift+P | |
| Remove from Presentation | Alt+P | |
| Open Selected Object | Shift+Alt+O | |
| Send Message... | | |
| Object Explorer | Shift+O | |
| Save Prototype, Prototype, Apply Changes | | |
| Set Attributes, Colors or All to Default Values | | |
| Help, Reference | Shift+H, Shift+R | |
| Transform | | |
| Save Snippet | | |

### Arrange

| Item | Key | Notes |
| --- | --- | --- |
| Bring to Front | Shift+F | |
| Bring Forward | Shift+Alt+F | |
| Send to Back | Shift+B | |
| Send Backward | Shift+Alt+B | |
| Auto Align | Shift+A on Windows (Y on Mac) | |
| Align | | submenu: Left, Center, Right, Top, Middle, Bottom |
| Distribute | Alt+Shift+H, Alt+Shift+V | guide: Shift+Alt+Ctrl+H and V on Windows |
| Apply Grid | | Apply 1x1 Pixel Grid, Apply Current Grid |
| Scale, Scale Spacing | | |
| Snap to Objects, Snap to Grid | | |
| Route Patch Cords | Shift+Y | |
| Align Connections | Alt+Y (Mac) | |
| Remove All Segments | | |
| Include in Background, Remove from Background | | |
| Group Objects, Ungroup Objects | | |

### Options, Debug, Extras, Window, Help

- Options: Overdrive, Auto Fix Width (`W`), Segmented Patch Cords (`P`), Assistance (`s`), Help in Locked Patchers (`H`), Float Display Correction, MIDI Setup, Audio Status, OpenGL Status, File Preferences, Preferences (Ctrl+comma on Windows).
- Debug: Enable Debugging (or "Debugging"), Debugger (Alt+Ctrl+R on Mac), Watchpoints, Event Probe (`3`), Signal Probe (`4`), Matrix Probe (`5`), Step (Shift+T), Pause, Continue (`U`), Abort, Illustration Mode (`I`), Add Watchpoint (Break, Monitor, Print), Cancel Pending Events, Clear Event Probe, Convert Last Message to Object, Enable and Disable Patch Cord.
- Extras: Audiotester, DSP CPU Monitor, ExamplesOverview, GlobalTransport, Human Interface Driver Tester, JitterTester, KeyMidi, Meterin and Meterout, MIDI Tester, Mousemeter, ObjectHelpLauncher, Quickrecord, UDP Tester; packages add items.
- Help: Search, User Guide, Open <name> Help, Open <name> Reference, Examples, Show Key Commands.

### Context menus (`maxinterface.json` and images)

- Box: Open Help, Extra Help, Open Reference, Cut, Copy, Copy Compressed, Paste, Delete, Select Connected, Inspector, Bring to Front, Send to Back, Add to and Remove from Presentation, Encapsulate, De-encapsulate, Save Prototype, Prototype, Apply Changes, Object (Open Original, New View), Ungroup Objects, Save Snippet, Assign MIDI Map, Assign Key Map.
- Multiple boxes: alignment, distribution, Forward, Backward, grouping.
- Cord: see Cords.
- Patcher background: Edit, Subwindow, Paste, Clear Some Space, Select All, Inspector, Paste From.

### Per-command hover text (`maxclues.json`, summarised)

Lock/Unlock: lock or unlock the window; disabled when the patcher cannot be edited. Presentation: switch between presentation and patching mode. Grid: show or hide grid lines while unlocked. Snap to Grid: constrain movement to grid lines. Snap to Objects: constrain movement to near boxes' placement. Route Patch Cords: avoid other boxes. Align Connections: snap boxes to the port they are connected to. Segmented Patch Cords: draw cords with joints. Show Connections: make cords visible while unlocked. Foreground, Background, Lock Background: show or hide a layer, or stop editing the background. Zoom In and Out: about 10 percent a step. Auto Align: align to the left or topmost box's edges. Scale and Scale Spacing: sizing boxes for group resize or spacing. Forward and Backward: one step. Hide and Show: disappear or appear when locked. Include in Background and Remove from Background. Add to Presentation: position and size can then be set independently. Fix Width: text box matches its text. Name: for `pattr` and scripting. Inspector and Patcher Inspector: edit attributes of the selection or of the whole patcher. Color: change the base colour of selected boxes or cords. Encapsulate: transform the selection into a subpatcher. Copy Compressed: copy in compressed text format. Contextual Paste: paste where you clicked.

### Action menu (green arrow at a box's left edge on hover)

Items in order: Attributes, Messages, Files, Prototypes, Apply Changes, Connect (UI objects), Transform, Inspector, Style, Help, Reference, Edit (Open on abstractions). Transform: Changed Attributes to Arguments, Multi Channel or Single Channel Version (adds or removes `mc.`), Patcher to Bpatcher, Abstraction to Embedded Subpatcher. Some classes add items (`gen~` adds Reset Parameters). Choosing an attribute makes an `attrui`; choosing a message makes a message box.

### Toolbars

| Toolbar | Default contents (guide) | Extra items in `maxinterface.json` |
| --- | --- | --- |
| Top | Browser bar, zoom control (0 to 10, start 3, 66 px), Object, Operator, Message, Comment, Toggle, Panel, Codebox, Button, Number, Flonum, Slider, RNBO Slider, Max for Live dial, Other, Format palette, Calendar; pin icon ("Unpin toolbar") | Right-click: Remove Format from Toolbar, Save Toolbar as Default, Reset Toolbar to Factory Default |
| Left | Patcher List View, Objects, Audio, Video, Images, Plug-ins, Max for Live, Modules, Collections | Package Manager, Snippets, Shaders, Gen browsers, RNBO Objects, Vizzie, BEAP, Docs |
| Right | Search, Inspector, Reference, Max Console, Snapshots, Mapping, Global Record, Audio CPU meter, volume with level meter | Export, Lessons, Commentary, Code, Quick Record |
| Bottom (editor) | Lock, Operate While Unlocked, Patching Margin, Presentation, Patcher Windows, Show Objects Over Connections, Show Grid, Snippet, Enable Debugging, MIDI Mapping, Keyboard Mapping, Clue Bar, Transport, Mute and Solo (optional), Audio On/Off | Freeze Device, Resolve Conflicts, Show Project, Auto-Compile, Compile, RNBO Status, Live Preview, Global Transport |

Control sizes: audio meter and gain 0 to 127, 110 px long; filter field 160 px (minimum 110); Global Transport and Global Record 35 px; CPU meter and Calendar 25 px; Audio On/Off 34 px; Debugging 25 px. Each toolbar has "Pin ... Toolbar on Open" (last saved, pin, unpin: hidden until the pointer reaches that edge) and the patcher has `toolbarvisible` (default 1). Read-only patchers hide edit, grid and creation items in the bottom toolbar. In a Gen patcher the object tools are limited to panel and codebox.

Tool entries (`penciltool`, `selecttool`, `linetool`, `changetool`, `handtool`) exist in the file with no shortcuts; the guide does not mention them.

## Inspector, palettes and sidebar

| Part | Facts |
| --- | --- |
| Inspector | Right toolbar icon or Object, Inspector (`I`); separate window Shift+I; floating inspector `/`. One box selected: all its attributes. Several: shared attributes, a change applies to all. Nothing selected: the Patcher Inspector icon switches to patcher attributes ("P" badge) |
| Layout | Filter field (matches name or display name). Tabs Basic, Layout, Recent, All (All has subcategory menu: Appearance, Behavior, Color, Description, Name, Parameter, Value). Column header can be shown for sorting. Changed values show in blue; unsaved attributes italic |
| Rows | Checkboxes, steppers, rect fields (four numbers), colour swatches, choose buttons, edit buttons. Row groups with disclosure triangles |
| Row actions | Drag a row onto the patcher to create an `attrui` (onto a box to attach it); Alt-drag opens a menu. Freeze (snowflake) stores the current value with the patcher. Modify Selected Item (gear): Copy Attribute, Revert Value, Set to Default Value, Set to Frozen Value. Make Attribute in Patcher, Show in Reference, Show Object. Show Attribute Names shows scripting names |
| Parameter group | `parameter_enable`, Visible to Mapping, Order, Long and Short Name, Type (Int, Float, Enum, Blob), Range, Modulation, Initial Value, Unit Style, Steps, Update Limit, Visibility |
| Object palettes | Top toolbar groups with disclosure triangles (Basic, Audio, Data, Images, Interface, Jitter, plus Buttons, Numbers, Sliders, Live objects). Category tints: Basic `#BFBFBF`, Buttons `#B7D3E0`, Numbers `#DCDC64`, Sliders `#CACD90`, Live `#97C679`, Audio `#B2EDFF`, Data `#A5C0AC`, Images `#C4D39E`, Interface `#E5BBC0`, Jitter `#D8DAFF`. Toolbar icon tints: Basic, Buttons, Numbers, Sliders and Live palettes `#6499C1` |
| Format palette | Top toolbar bucket icon. Strip: style menu ("no style"), line weight, font menu (Arial), size 12, bold, italic, alignment, colour icons (Patchline Color, fill, text), "P" icon for syntax colours, close X. Patcher-level options when nothing is selected. Style menu: Define New Style, Redefine <name>, Revert to <name>, Rename, Clear Style, Copy to Library, Library, Remove Unused Styles, factory styles chiba, default, redness, velvet. Styles store only non-default values; a patcher style sets defaults and an object style overrides it |
| Colour palette | Fixed and Dynamic tabs; hue bar; brightness square; Variation menu (mix with black default, mix with white, complementary, triad, tetrad, pentad, hexad, contrast range); opacity; user swatch grid 10 by 3; `#` menu (Copy Hex Value, Copy Float Values, Paste); gradient editor (angle and blend point readouts) on some background attributes. Dynamic tab lists theme colours grouped by area |
| Patcher List View | Left toolbar, first icon, only when unlocked. Flat list of the patch's boxes (subpatchers not expanded); Filter; Sort by (for example Front to Back); Include (UI Objects, Non-UI Objects, All). Click selects, Shift-click multi-selects, double-click does the normal double-click, Return sends bang. Each row has an Action Menu button |
| Object Browser | Categories tree (by package then category), list with descriptions, filter, "Show Math Operators" checkbox, description at the bottom. Drag an entry to the patcher to create it |
| Other browsers | Audio (Include Built-In Content, Duration filter, Auto Preview), Video and Images (View by Preview, View by Name), Plug-ins, Max for Live, Modules, Snippets, Collections, Calendar (Grid View, Stream View) |
| Search sidebar | Searches objects, examples, patchers, snippets, plug-ins, packages, forum posts. Double-click opens, drag adds to the patch (Alt-drag chooses handling) |
| Max Console | Window or sidebar. Filter field (text, `+` adds criteria, `/.../` regex); Object filter rows; row menu (Show This Object, Select This Object, Filter By This Object, Copy or Delete All Output By This Object). Bottom: Clear All, REPL (`>_`), message time, Show Only Errors |
| Preferences | Tabbed window (Audio, Color and Theme, Console, Debugger, Files and Folders, Interface, Jitter, jweb, Language, Mixer, Mouse Wheel, Node for Max, OSC, Patching, Plugins, RNBO, Recording, Scheduler, Text Editing) with a Filter field. Patching tab holds: Segmented Patcher Cords, Curved Patch Cords, Patch Cord Wiggle Time, Prioritize Patch Cords, Box Snap Margin, Layout Bubbles, Keep Duplicated Objects in View, Mouse Position Determines Auto-Connection, Enable Patching Mechanics, Assistance Bubbles |

## Colours

Colours come from a theme (`*.maxtheme`: a `colors` list of id, on colour, optional off colour, category, label; plus a `styledefaults` block) and cascade: a box's own attribute, then its style, then the patcher's style, then the theme's `styledefaults`. Fixed colours are RGBA floats 0 to 1. Themes shipped: 29 (default, light, max7, max8, solarized, the live-* set, and the dark, deepdark, middark, midlight, light and dark-over families). The Preferences "Color Theme" is "default" in the guide's screenshots.

### Default theme (`default.maxtheme`)

| Role (id) | Value |
| --- | --- |
| Object background (`bgcolor`) | #202020 |
| Patcher background, locked and unlocked (`locked_bgcolor`, `editing_bgcolor`) | #3C3C3C (both) |
| Object element colour, frame (`elementcolor`) | #383838 |
| Object colour (`color`) | #9EBEF3 |
| Accent (`accentcolor`) | #757575 |
| Selection (`selectioncolor`) | #EBB554 |
| Comment text (`textcolor`) | #D9D9D9 |
| Object text (`textcolor_inverse`) | #E6E6E6 |
| Cord (`patchlinecolor`) | #727272 |
| Comment background (`clearcolor`) | #FFFFFF, a 0 |
| Stripe (`stripecolor`) | #2C2C2C |
| Bubble comment fill, outline | #3C3C3C, #D9D9D9 |
| Selected box frame (`patcher_box_selection`) | #335887 |
| Drag-selection fill (`box_selection_background`) | #C4D1ED, a 0.25 |
| Hot inlet circle (`patcher_hot_inlet`) | #FFB7A8 |
| Cool inlet circle (`patcher_cool_inlet`) | #A3E5F0 |
| Outlet circle (`patcher_outlet`) | #D6DD6C |
| Port, unconnected | #A9A9A9 |
| Port, connected, centre and circle | #454545 and #383838 |
| Tinge, object and highlight (`patcher_tinge_object`, `patcher_tinge_hilite`) | #D29810 and #188EEB |
| Circle fill and outline (`patcher_circle_*`) | #73C06A and #2C2C2C |
| Comment outline | #535353 |
| Clue background (system) and text | #202020 and #E6E6E6 |
| Annotation background (user clue) | #272727 |
| Assistance bubble, background and text | #272727 and #E6E6E6 |
| Inspector background, header, selection | #333333, #202020, #1F87DE |
| Text editing colour | #335887 |
| Watchpoint badges: print, monitor, break, disabled | #5FADD2, #EAA158, #DD4652, #CCCCCC |
| Alignment guide | #BC7738 |
| Presentation frame (`presentation_frame`) | #813F5B, a 0.24 |

Other colour facts from `maxcolors.json` (the app's built-in colour list; its patcher values equal the `max8` theme, so treat these as base values rather than the default theme): bogus object `#9B7D6B`; patcher tab active `#4A4A4A`, inactive `#333333`, active text `#4DB2F2`, inactive text `#C4C4C4`; menu `#393939` with text `#E1E1E1`, highlight `#4C4C4C`, disabled text `#5E5E5E`; menu bar `#333333`, text `#E5E5E5`; inspector row selected `#56AEE3`, tab and menu header `#4DB2F2`; browser `#333333`, result rows `#3E3E3E` and `#464646`; console error background `#8F2C16`, warning text `#C5E645`, bug text `#17A8E6`; scrollbars `#737373` fading (a 0.6 and 0.67), `#C1C1C1` non-fading; Audio power `#4DB2F2`, local audio `#FFA967`, mute `#3B8FFF`, solo `#FF4A69`, Save Snippet `#ECD01A`, freeze `#90DBFF`, toolbar badge `#DD4652`, transport `#9FBC7B`; Live colours (used by `live.*` objects) include device background `#878787`, control off `#A5A5A5`, selection frame `#505050`, control on `#FFB532`, MIDI map `#4034EF`, key map `#FF6400`, macro `#00DA48`. The `max8`-equivalent style defaults are bgcolor `#333333`, color `#CEE5E8`, elementcolor `#595959`, accentcolor `#808080`, selectioncolor `#EDED5A`, textcolor `#212121`, textcolor_inverse `#F7F7F7`, patchlinecolor `#B3B3B3`, locked and editing background `#E5E5E5`, stripecolor `#3E3E3E`.

### What every theme shares

- Constant in all 29 themes: hot inlet `#FFB7A8`, cool inlet `#A3E5F0`, outlet `#D6DD6C`, watchpoint badge colours, `presentation_frame` `#813F5B` at a 0.24, `clearcolor` (alpha 0).
- Locked and unlocked patcher backgrounds are equal in every theme.
- The same set of ids and the same `styledefaults` keys exist in all 29: bgcolor, color, elementcolor, accentcolor, selectioncolor, textcolor, textcolor_inverse, lightcolor, darkcolor, patchlinecolor, clearcolor, locked_bgcolor, editing_bgcolor, bubble_bgcolor, bubble_outlinecolor, stripecolor, the four `syntax_*` colours, and gradient keys (default angle 270, proportion 0.39).
- Themes vary in: backgrounds, frame and cord colours, selection colours, clue and assistance colours, and the Inspector colours. Dark families use `color` `#9EBEF3` and selection `#EBB554`; light families use `color` `#264E7C` and selection `#AA7C18`.

### Theme variation (styledefaults and selected-box frame)

| Theme | bgcolor | locked and editing bg | color | selectioncolor | patchlinecolor | patcher_box_selection |
| --- | --- | --- | --- | --- | --- | --- |
| default | #202020 | #3C3C3C | #9EBEF3 | #EBB554 | #727272 | #335887 |
| dark-bronzite | #282018 | #393029 | #9EBEF3 | #EBB554 | #6A6A6A | #2B676F |
| dark-graphite | #1D1D1D | #333333 | #9EBEF3 | #EBB554 | #6A6A6A | #2B676F |
| dark-lazurite | #17242E | #28333E | #9EBEF3 | #EBB554 | #6A6A6A | #2B676F |
| dark-over-light | #2D2D2D | #CCCCCC | #9EBEF3 | #EBB554 | #595959 | #3B608F |
| dark-over-medium | #262626 | #595959 | #9EBEF3 | #EBB554 | #818181 | #375C8B |
| dark-over-midlight | #262626 | #999999 | #9EBEF3 | #EBB554 | #515151 | #375C8B |
| deepdark-carbon | #262626 | #1A1A1A | #9EBEF3 | #EBB554 | #6A6A6A | #2B676F |
| deepdark-earth | #24211D | #1A1714 | #9EBEF3 | #EBB554 | #6A6A6A | #2B676F |
| deepdark-slate | #1C2229 | #11181D | #9EBEF3 | #EBB554 | #6A6A6A | #2B676F |
| light | #CCCCCC | #F2F2F2 | #4376D8 | #427DF0 | #BFBFBF | #4D9FE6 |
| light-desert | #DFD9D2 | #F2ECE6 | #264E7C | #AA7C18 | #949494 | #2B676F |
| light-ice | #CFD9E3 | #E6ECF2 | #264E7C | #AA7C18 | #949494 | #2B676F |
| light-rose | #E6D9D9 | #F2ECEC | #264E7C | #AA7C18 | #949494 | #2B676F |
| light-snow | #F2F2F2 | #FFFFFF | #264E7C | #AA7C18 | #949494 | #2B676F |
| live-dark-contrast | #181818 | #383838 | #97D2DB | #FCBA79 | #C1C1C1 | #2B676F |
| live-dark | #202020 | #3A3A3A | #87C2CA | #F3B272 | #9A9A9A | #306C74 |
| live-light-contrast | #DEDEDE | #B2B2B2 | #257178 | #BA8814 | #393939 | #9FE7EE |
| live-light | #D7D7D7 | #AFAFAF | #2D777E | #BE8B19 | #555555 | #9CE3EB |
| max7 | #4A4F4D | #E0E0DB | #CDE5E8 | #D0DB59 | #A6A6A6 (a 0.9) | #4D9FE6 |
| max8 | #333333 | #E5E5E5 | #CEE5E8 | #EDED5A | #B3B3B3 | #4D9FE6 |
| middark-axinite | #342C27 | #4C433D | #9EBEF3 | #EBB554 | #707070 | #2B676F |
| middark-garnet | #38272A | #503E41 | #9EBEF3 | #EBB554 | #707070 | #2B676F |
| middark-hematite | #2B2B2B | #424242 | #9EBEF3 | #EBB554 | #707070 | #2B676F |
| middark-sodalite | #262B38 | #3D424F | #9EBEF3 | #EBB554 | #707070 | #2B676F |
| midlight-ash | #B2B2B2 | #BFBFBF | #264E7C | #AA7C18 | #686868 | #2B676F |
| midlight-sandstone | #B2ACA6 | #BFBBB7 | #264E7C | #AA7C18 | #686868 | #2B676F |
| midlight-steel | #A6ACB2 | #B7BBBF | #264E7C | #AA7C18 | #686868 | #2B676F |
| solarized | #DDD4BD | #FFF5DA | #97B9CA | #008FD4 | #CCC4AF | #4D9FE6 |

Other per-theme ids (inlet, tab, clue, inspector colours for all 29) are in the theme files under `resources/interfaces/themes`. Example variation: `clue_system_background` and `clue_user_background` are `#FAFFCE` and `#FFE3A7` in light, max7, max8 and solarized, and dark in the dark families; `comment_outline` is `#4C4C4C` to `#535353` in dark themes and `#B2B2B2` or `#808080` in light ones.

### Syntax colour styles (`*.maxstx`; object name, attribute name, object argument, attribute argument)

| Style | Object | Attribute | Arg | Attr arg |
| --- | --- | --- | --- | --- |
| apropos | #CB0404 | #1531C2 | #0E090E | #42264C |
| bouquet | #59FFFF | #E3A8D9 | #A9FFA1 | #D9D9D9 |
| bridesmaid | #A604C2 | #00759C | #424242 | #2F2A1F |
| churu | #1EB2FF | #CDDE47 | #B7EDFF | #DFE3BF |
| dark-syntax | #B2F6FF | #E6DE80 | #ECECEC | #E3FFC2 |
| default-syntax | #59FFFF | #FFE67D | #E9F6E8 | #FFF4DE |
| fall-foliage | #FF8F3A | #FFAF1B | #C6C6C6 | #E3E7C1 |
| forest | #174C1E | #424C10 | #ECF2FF | #000000 |
| hiliter | #FFFD51 | #B1FF39 | #FFFFFF | #FAFAFA |
| lemony | #FFFA85 | #FAB258 | #EDFFE8 | #ECECEC |
| light-default | #FF18C4 | #C82AE3 | #3D262D | #644B6D |
| light-syntax | #714466 | #5E922F | #BC396C | #4A4C76 |
| mint-monochrome | #17FFE9 | #79FFF1 | #FFFFFF | #CAFFFA |
| olivia | #F12EB3 | #E4B3FF | #E3F0F1 | #C4E7DD |
| otter-841 | #FF627F | #2EDEDE | #EDFFE8 | #F6DCFF |
| periwinkle | #99A7FF | #55C8E3 | #EDFFE8 | #ECECEC |
| raspberry-light | #711A01 | #71532E | #343434 | #555555 |
| steel | #B6E1F6 | #B3F6FF | #E3F0F1 | #C4E7DD |

### Image-only colour reads (estimates)

Dark canvases around `#2B2B2B`; signal cords yellow, MC cyan, matrix green, texture blue, geometry red; selected box blue outline with white handles; menus dark grey with white text and blue highlight rows; hint tooltips pale yellow or beige; multislider and meter bars blue with orange top segments on level meters.

## Keyboard and mouse

### Single keys in an unlocked patcher (guide and key-list image)

| Key | Action |
| --- | --- |
| `n` | New object box (also double-click on canvas) |
| `m` | Message box |
| `c` | Comment |
| `b`, `t`, `s` | Button, toggle, slider |
| `i`, `f` | Number box, float number box |
| `a` | `attrui` |
| `e` | Bpatcher (with a file name loads that file); `p` makes an empty subpatcher |
| `j`, `k` | Jitter object, Live object |
| `h`, `H` | small, large size of a UI object |
| `P` | Presentation object |
| `r` | Recent objects |
| `u` | Toggle connections over objects |
| `z`, Shift+z | Zoom in, zoom out (guide text; image says the reverse, around the cursor) |
| `x` | Show the key list |
| `?` or `/` | More info |
| Return, or typing on a selection | Edit box text |
| Shift+n (cord selected) | New object inserted in the cord |

### Mouse and modifiers

| Gesture | Effect |
| --- | --- |
| Drag on background | Rubber-band select (Alt also selects cords) |
| Click box, click cord | Select |
| Drag box | Move; Alt copies first; arrow keys nudge, Shift+arrow larger |
| Drag corner handle | Resize; Shift keeps aspect or changes font size |
| Drag outlet to inlet, or click outlet then inlet | Create cord |
| Shift at end of cord | New cord from the same port |
| Shift-click outlet | Segmented cord (when default is curved); click each bend |
| Alt-click while drawing | Remove last segment |
| Ctrl-click in window | Cancel in-progress cord (Windows) |
| Ctrl while placing a corner over a box | No auto-connection |
| Shift-drag box onto or off a cord | Insert or remove |
| Shift+Alt drag box | New connected box |
| Alt+Up, Down, Left, Right | Walk the selection through cords |
| Ctrl held (Windows) while unlocked | Operate UI objects |
| Ctrl while dragging (Windows) | Suspend snap |
| Shift-click UI object (Operate While Unlocked) | Select without changing |
| Right-click or Ctrl-click inlet | Quickref |
| Alt-click box | Open help |
| Right-click box, cord, background | Context menu |
| Hover left edge of a box | Action Menu button |
| Hover port | Assistance text |
| Hover cord (probing on) | Last message, meter, scope or history; Up and Down arrows cycle signal views |
| Drag from a browser onto the patcher | Add the resource; Alt shows alternatives |
| Drag a patcher file with Alt into empty space | Menu: instance as abstraction, subpatcher, insert contents, bpatcher, open |
| Pinch, two-finger | Zoom |
| Mouse wheel | Zoom, with preferences "Mouse Wheel Zoom Sensitivity" (0 disables) and Direction |
| Bpatcher: Ctrl+Shift drag | Move the visible offset; Ctrl+Alt click pops "open original" or "change the patch" |

### Mouse events and cursors (SDK)

Events sent to a UI object: mouseenter, mousemove, mousedown, mousedrag, mouseup, mouseleave, mousedoubleclick, mousedragdelta, mousewheel (x and y increments); multitouch forms prefixed `mt_` carry type (mouse, touch, pen), pressure, orientation, rotation and tilt. Cursor kinds: none, arrow, wait, I-beam, crosshair, copying, pointing hand, dragging hand, left-right, up-down, four-way, four edges and four corners.

## Conflicts settled

1. Cord kinds: the guide's glossary lists four (Max, MSP audio, MC, Jitter); the cord page, legend image and theme badge data support six. The newer cord page won (text over older glossary text).
2. Fix Width versus Auto Align key: the guide gives Ctrl+J for both. `maxinterface.json` lists Fix Width as `J` and Auto Align as `Y` (Mac) and `Shift+A` (Windows). The data file won.
3. Distribute and Encapsulate keys: the guide gives full chords, the file gives letters with the main modifier left out. They agree once the convention (Ctrl on Windows) is applied.
4. Zoom keys: the guide text says `z` zooms in and Shift+z out; the key-list image reads the opposite and "around cursor". Text won over the image. `maxinterface.json` menu keys are `=` and `-`.
5. Default theme colours: `maxcolors.json` gives patcher values (bg `#333333`, locked bg `#E5E5E5`, selection frame `#4D9FE6`) that equal the `max8` theme, while `default.maxtheme` (the theme named "default" in Preferences) has bg `#202020`, locked bg `#3C3C3C`, selection frame `#335887`. The theme file won; `maxcolors.json` is treated as the built-in fallback list.
6. User annotation colour: one note said it is yellow `#FFE3A7` in the default theme; the same note's per-theme table shows `#272727` for default and `#FFE3A7` for light, max7, max8 and solarized. The table won (script-extracted data over prose).
7. Presentation border: guide text says pink; data gives `presentation_frame` `#813F5B` at a 0.24 in all themes (a dark rose, translucent). Data won; the image check could not see it.
8. Toolbar contents: the guide lists default icons; `maxinterface.json` lists every available item. Settled as default set (guide) plus available set (file), shown in separate columns.
9. Cord colour per kind: the theme data have one `patchlinecolor` and no per-kind ids, so per-kind colours rest on images only and are listed as cosmetic and unsampled.
10. Grid size: the reference page (15 by 15) and the Inspector image (15, 15) agree; the guide gives no default.

## Open questions

1. Hex values of signal, MC, matrix, texture and geometry cords, cord thickness, and the look of a selected cord (the guide's demo images show blue cords of unstated cause).
2. Port geometry: inlet and outlet tab size, spacing between ports and from the box edge, box corner radius, border thickness. The SDK names these parameters but gives no values; the cord and box paint code was not read.
3. Curve maths of cords and the meaning of the straight-threshold, straight-start and straight-end values.
4. Defaults for Box Snap Margin, Patch Cord Wiggle Time, hint delay and Clue timing.
5. Whether `@hint` replaces or adds to Clue Bar text in a locked patcher.
6. Debug menu label: "Debugging" (guide text, popup image) or "Enable Debugging" (menu image, file).
7. Cord context menu: the guide says it has Hide on Lock and Show on Lock; the menu image and `maxinterface.json` list neither, though cords have a `hidden` attribute.
8. Which end of a selected cord carries the green circle and which the red one; whether a red circle with an X on a cord (one image) is a delete marker.
9. Key letters shared by several commands in `maxinterface.json` (for example `C` for Copy, Color... and Show Connections; `I` for Inspector and Illustration Mode) give no modifier; the full chords and the Windows forms of Option and Command shortcuts are inferred.
10. The `Clues` preference: the guide names "Enabled (fades)" and "Enabled (Hide on Mouse Over)"; the Preferences image shows "Toolbar + Persistent".
11. Default syntax colours of the default theme (the `.maxtheme` syntax values were not tabulated); the images show object names in magenta, pink or yellow-orange.
12. Segmented cord keys: the guide gives Ctrl-click to cancel and separately Ctrl to stop auto-connection; both are Ctrl on Windows. Whether they conflict is untested.
13. Whether Ctrl+E really leaves read-only patchers locked.
14. Whether the tool entries (pencil, select, line, change, hand) are visible in Max 9.
15. The text height difference between 22 and 26 px in Inspector read-outs.
16. Max Console yellow stacked-bar icon and the unnamed Debug window buttons are not labelled in any source.
17. The 51 example patches in the Conversion Cheat Sheet page are encoded; the structure of boxes and cords there was not read.

## See also

Older documents on the same product (not rewritten here): `opaque/docs/research/MAX_PATCHING.md`, `opaque/docs/research/MAX_INSPECTOR.md`, `opaque/docs/research/MAX_MENUS_SETTINGS.md`, `opaque/docs/research/MAX_ARCHITECTURE.md`.
