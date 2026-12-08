# Max 9 Patching Model Research

All facts below are sourced from files shipped with Max 9 under `C:\Program Files\Cycling '74\Max 9\resources\`. Each fact cites its source file and, where applicable, the JSON key or XML attribute.

## 0. Observed in Max 9 itself (2026-11-20, Windows)
**Where this section and the sections below disagree, this section wins.**

**Window layout (patcher window)**
- Title bar shows the patch name and its state: "study (unlocked)*" (`*` = unsaved changes).
- Menu bar: File, Edit, View, Object, Arrange, Options, Debug, Extras, Window, Help.
- Toolbar: sidebar toggle, zoom ("100% ▾"), then the object palette buttons (new object, message, comment,
  button, toggle, number, slider, dial, +more) each with a small ▾, and a fill/colour button; a grid icon at the
  right end.
- Left icon strip (vertical): menu, then browser icons (objects, audio, video/media, images, snippets,
  packages, …), a star (favourites) at the bottom.
- Right icon strip between canvas and sidebar: search, info, reference (book), list, snapshots, mixer.
- Unlocked canvas: dotted grid on dark grey. Locked: no grid.

**Shortcut mapping on Windows** (from the menus): Max's data writes shortcuts without the main modifier.
`E` → Ctrl+E, `shift+P` → Ctrl+Shift+P, `option+P` → Ctrl+Alt+P, `shift+option+E` → Ctrl+Shift+Alt+E.

**View menu (in order):** New View · Edit (Ctrl+E, checkmark when unlocked) · Operate While Unlocked
(Ctrl+Shift+Alt+E) · Patching Margin (Ctrl+Shift+Alt+M) · Presentation (Ctrl+Alt+E) · Browser Bar (Ctrl+Alt+B)
· Clue Bar (Ctrl+Alt+C) · Inspector Window (Ctrl+Shift+I) · Parameters · Zoom In (Ctrl+=) · Zoom Out (Ctrl+-)
· Zoom In/Out by 1% (Ctrl+Shift+= / -) · Show at 100% (Ctrl+1) · Grid · Sidebar (Ctrl+2) · Toolbar (Ctrl+8)
· Show Connections · Show Foreground · Show Background · Lock Background (Ctrl+Alt+L) · Show Objects Over
Connections · Show CPU Usage · Highlight Object Under Cursor (Ctrl+Alt+J) · window-location items.
Separators group: modes / bars / inspector / zoom / grid / sidebar+toolbar / layers / diagnostics / window.
- **Menus follow focus:** with the inspector focused, most View items are greyed out; they apply to the
  focused panel.

**Object right-click menu (unlocked, on cycle~):** Open cycle~ Help (Ctrl+Shift+H) · Extra Help ▸ · Open
cycle~ Reference (Ctrl+Shift+R) · Cut · Copy · Copy Compressed · Paste · Delete · Select Connected · Paste
Replace (Ctrl+Alt+V) · ✓ Inspector (Ctrl+I) · Bring to Front (Ctrl+Shift+F) · Send to Back (Ctrl+Shift+B) · Add
to Presentation (Ctrl+Shift+P) · Remove from Presentation (Ctrl+Alt+P) · Encapsulate (Ctrl+Shift+E) ·
De-encapsulate (Ctrl+Shift+D) · Save Prototype… · Prototype ▸ · Apply Changes ▸ · Object ▸ · Ungroup Objects ·
Save Snippet · Assign MIDI Map · Assign Key Map. Items that do not apply are greyed, not hidden; the object's
class name is in the help and reference items.

---

## 1. Modes

### Edit vs Locked
- **Edit (unlocked)**: The `edit` command toggles the patcher between locked and unlocked. Shortcut: `E`. The command uses `lock.svg` when unlocked (caption "Unlock") and `unlock.svg` when locked (caption "Lock") [maxinterface.json: "edit"].
- *Shortcut notation:* Max stores shortcuts without the main modifier; `E` is inferred to mean Cmd+E (Mac) / Ctrl+E (Windows), and `option` is Alt on Windows. To check in Max.
- **Locked patcher context menu**: When the patcher is locked, the context menu (`lockedpatchercontextmenu`) shows only two commands: `edit` (to unlock) and `subwindow2` [maxinterface.json: "lockedpatchercontextmenu"].
- **Modify Read-Only**: The `allowmod` command (shortcut `option+M`) permits editing a patcher loaded as an abstraction [maxinterface.json: "allowmod"].
- **Lock Background**: The `lockbg` command (shortcut `option+L`) prevents editing of the background layer while allowing foreground edits [maxinterface.json: "lockbg"].

### Presentation vs Patching View
- **Presentation toggle**: The `presentation` command switches between presentation and patching modes. Shortcut: `option+E`. Uses `presentation.svg` icon; caption toggles between "Presentation Mode" and "Patching Mode" [maxinterface.json: "presentation"].
- **Add/Remove from Presentation**: 
  - `addtopresentation` (shortcut `shift+P`) adds selected objects to the presentation layer [maxinterface.json: "addtopresentation"].
  - `removefrompresentation` (shortcut `option+P`) removes selected objects from the presentation layer [maxinterface.json: "removefrompresentation"].
- **Open in Presentation**: The patcher attribute `openinpresentation` (category View, default 0) controls whether the patcher opens in presentation mode [patcher.maxref.xml: "openinpresentation"].

### Temporary Unlock (Operate While Unlocked)
- **Autolock Unselected**: The `autolockunselected` command (shortcut `shift+option+E`) enables "Operate While Unlocked" — objects not selected behave as if locked while selected objects remain editable. Icon: `autolock.svg`. Caption toggles between "Enable Operate While Unlocked" and "Disable Operate While Unlocked" [maxinterface.json: "autolockunselected"].
- **Help in Locked Patchers**: The preference `helpinlockedpatchers` (default off) controls whether Option-clicking an object in a locked patcher opens its help file [maxinterface.json: "helpinlockedpatchers"; maxclues.json: "helpinlockedpatchers"].

---

## 2. Object Boxes and Cords

### Creating Objects
- **New Object**: The `newobject` command creates a new object box. It appears in the toolbar as `plus.svg` with caption "New Object" [maxinterface.json: "newobject"].
- **Object Explorer**: The `objectpalette` command (shortcut `shift+O`) opens the Object Explorer for choosing objects by category [maxinterface.json: "objectpalette"].
- **Object Menu**: The toolbar `object_menu` (icon `newobj.svg`) and `operator_menu` both trigger `addobject` for creating objects [maxinterface.json: "object_menu", "operator_menu"].

### Object List / Palettes
Object categories are defined in separate palette JSON files (see Section 3).

### Hover Hints (Clues)
The `maxclues.json` file contains a `jpatcher` section with hover hints for patcher UI elements [maxclues.json: "jpatcher"]:
- **growbox**: "Size Object — Drag this box to change an object's size"
- **inspectorbutton**: "Object Action Menu — Click this button to show the action menu for an object"
- **objectlistbutton**: "Object List Button — Click this button to see a list of objects by category"
- **allowmodwarning**: Warning about saving abstractions replacing #1–#9 arguments

Command clues (selected examples) [maxclues.json: "commands"]:
- `edit`: "Lock / Unlock — Lock or unlock the patcher window"
- `presentation`: "Switch between presentation and patching modes. Presentation mode is an easier way to create a user interface for your patcher"
- `grid`: "Show or hide the patcher's grid lines when the patcher is unlocked"
- `snaptogrid`: "Constrain the movement of objects so they fall onto grid lines"
- `snaptoobjects`: "Constrain the movement of objects so they fall onto near object's patcher placement"
- `align_auto`: "Auto Align — Align multiple objects to the left/topmost object's top or left edges"
- `encapsulate`: "Transform the currently selected objects into a subpatcher"
- `deencapsulate`: "Transform the currently selected subpatcher into objects in the current patcher"
- `addtopresentation`: "Add the selected objects to the presentation, where their size and position can be changed independently"
- `removefrompresentation`: "Remove the selected objects from the presentation"
- `helpinlockedpatchers`: "When enabled, option-clicking on an object in a locked patcher brings up its help file. When disabled, this only happens in an unlocked patcher."

---

## 3. Palettes

Each palette file defines categories with a color (RGBA float array), a `say_objects` flag, and lists of primary/secondary classes.

### sliderpalette.json [sliderpalette.json]
- **Category**: "Sliders"
- **Color**: `[0.792, 0.803, 0.565, 1.0]` (yellow-green)
- **Primary classes**: `slider`, `dial`, `gain~`, `kslider`, `multislider`, `rslider`, `nodes`, `nslider`, `pictslider`
- **Secondary classes**: none

### buttonpalette.json [buttonpalette.json]
- **Category**: "Buttons"
- **Color**: `[0.718, 0.827, 0.878, 1.0]` (light blue)
- **Primary classes**: `button`, `toggle`, `textbutton`, `tab`, `ubutton`, `gswitch`, `gswitch2`, `incdec`, `led`, `matrixctrl`, `playbar`, `pictctrl`, `radiogroup`
- **Secondary classes**: none

### numberpalette.json [numberpalette.json]
- **Category**: "Numbers"
- **Color**: `[0.863, 0.863, 0.392, 1.0]` (yellow)
- **Primary classes**: `number`, `flonum`, `number~`, `listbox`, `textbox`

### flonumpalette.json [flonumpalette.json]
- **Category**: "Numbers"
- **Color**: `[0.863, 0.863, 0.392, 1.0]` (yellow)
- **Primary classes**: `flonum`, `number int`, `number~`

### otherpalette.json [otherpalette.json]
| Category | Color (RGBA) | Primary Classes | Secondary Classes |
|---|---|---|---|
| Basic | `[0.749, 0.749, 0.749, 1.0]` | `bpatcher`, `inlet`, `outlet`, `preset` | — |
| Audio | `[0.698, 0.929, 1.0, 1.0]` | `ezadc~`, `ezdac~`, `gain~`, `meter~`, `playlist~`, `waveform~` | `filtergraph~`, `function`, `levelmeter~`, `number~`, `scope~`, `spectroscope~`, `zplane~` |
| Code | `[0.749, 0.749, 0.749, 1.0]` | `v8ui`, `coll.codebox`, `dict.codebox`, `gen.codebox~`, `gen.codebox`, `jit.gen.codebox`, `jit.gl.pix.codebox`, `node.codebox`, `osc.codebox`, `v8.codebox` | — |
| Data | `[0.647, 0.753, 0.674, 1.0]` | `function`, `itable` | `attrui`, `dict.view`, `jit.cellblock`, `nodes`, `plot~` |
| Images | `[0.768, 0.827, 0.620, 1.0]` | `fpic`, `imovie`, `lcd`, `playbar` | — |
| Interface | `[0.898, 0.733, 0.752, 1.0]` | `jweb`, `panel`, `umenu` | `chooser`, `dropfile`, `crosspatch`, `hint`, `pictctrl`, `radiogroup`, `suckah`, `swatch`, `textedit` |
| Jitter | `[0.847, 0.855, 1.0, 1.0]` | `jit.pwindow`, `jit.playlist` | `jit.fpsgui`, `jit.scope` |

### live.dialpalette.json [live.dialpalette.json]
| Category | Color (RGBA) | Primary Classes | Secondary Classes |
|---|---|---|---|
| Interface | `[0.592, 0.776, 0.474, 1.0]` | `live.numbox`, `live.text`, `live.menu`, `live.tab`, `live.arrows`, `live.button`, `live.dial`, `live.slider`, `live.line`, `live.drop`, `live.toggle`, `live.comment` | — |
| Audio | `[0.592, 0.776, 0.474, 1.0]` | `live.scope~`, `live.adsrui`, `live.gain~`, `live.meter~` | — |
| Widgets | `[0.592, 0.776, 0.474, 1.0]` | `live.grid`, `live.step` | — |

---

## 4. Grid, Snap, Align, Encapsulate

### Grid
- **Show/Hide Grid**: `grid` command toggles grid visibility. Icon `grid.svg`; caption toggles "Show Grid"/"Hide Grid" [maxinterface.json: "grid"].
- **Grid Size**: Patcher attribute `gridsize` (category Editing, default `15 15`) sets X and Y grid size in pixels [patcher.maxref.xml: "gridsize"].
- **Grid on Open**: `gridonopen` (category View, default 0) shows grid when patcher opens [patcher.maxref.xml: "gridonopen"].

### Snap
- **Snap to Grid**: `snaptogrid` command (shortcut `option+G`) constrains object movement to grid lines. Icon toggles `snap.svg`/`snap_on.svg`; caption toggles "Enable Snap to Grid"/"Disable Snap to Grid" [maxinterface.json: "snaptogrid"].
- **Snap to Grid on Open**: `gridsnaponopen` (category View, default 0) enables snap-to-grid at open [patcher.maxref.xml: "gridsnaponopen"].
- **Snap to Objects**: `snaptoobjects` command (shortcut `shift+option+G`) constrains movement to nearby object positions. Caption toggles "Enable Snap to Objects"/"Disable Snap to Objects" [maxinterface.json: "snaptoobjects"].
- **Snap to Objects on Open**: `objectsnaponopen` (category View, default 1) enables snap-to-objects at open [patcher.maxref.xml: "objectsnaponopen"].
- **Snap to Pixel**: `integercoordinates` (category Editing, style onoff) rounds box position/size to integer values [patcher.maxref.xml: "integercoordinates"].

### Align
- **Align Menu**: `lineup` command (navkey `A`) opens align options. Subcommands:
  - `align_auto` (shortcut `Y` on Mac, `shift+A` on Windows): Auto Align
  - `align_left`: Left
  - `align_center`: Center
  - `align_right`: Right
  - `align_top`: Top
  - `align_middle`: Middle
  - `align_bottom`: Bottom [maxinterface.json: "align_auto" through "align_bottom"].
- **Distribute**:
  - `distribute_horizontally` (shortcut `option+shift+H`): Horizontally
  - `distribute_vertically` (shortcut `option+shift+V`): Vertically [maxinterface.json: "distribute_horizontally", "distribute_vertically"].
- **Apply Grid**:
  - `apply1x1grid`: Apply 1x1 Pixel Grid
  - `applycurrentgrid`: Apply Current Grid
  - `applycurrentgridtoposition`: Apply Current Grid to Position [maxinterface.json: "apply1x1grid" through "applycurrentgridtoposition"].

### Encapsulate
- **Encapsulate**: `encapsulate` command (shortcut `shift+E`) transforms selected objects into a subpatcher [maxinterface.json: "encapsulate"; maxclues.json: "encapsulate"].
- **De-encapsulate**: `deencapsulate` command (shortcut `shift+D`) transforms a selected subpatcher into objects in the current patcher [maxinterface.json: "deencapsulate"; maxclues.json: "deencapsulate"].
- **Subpatcher Template**: `subpatcher_template` (category Editing) sets the template used when creating an embedded subpatcher or using Encapsulate. Only toolbar, style, and editing settings are used [patcher.maxref.xml: "subpatcher_template"].

---

## 5. Colours and Themes

### maxcolors.json Colour Definitions
The file defines colour IDs with `oncolor` (RGBA), optional `offcolor`, `category`, and `label`. Key patching-related colours (category "Patching") [maxcolors.json: category "Patching"]:
| ID | Label | On Color (RGBA) |
|---|---|---|
| `alignmentguide` | Alignment Guide | `[0.737, 0.467, 0.220, 1.0]` |
| `assistance_background` | Assistance Background | `[0.843, 0.835, 0.796, 0.94]` |
| `assistance_text` | Assistance Text | `[0.169, 0.169, 0.169, 1.0]` |
| `box_selection_background` | Drag Selection Background | `[0.827, 0.827, 0.827, 0.5]` |
| `comment_outline` | Comment Box Outline | `[0.502, 0.502, 0.502, 0.5]` |
| `object_bogus_color` | Bogus Object Color | on `[0.608, 0.490, 0.420, 1.0]`, off `[0.737, 0.612, 0.467, 1.0]` |
| `patcher_box_selection` | Selected Box Frame | on `[0.302, 0.624, 0.902, 1.0]`, off `[0.204, 0.475, 0.780, 1.0]` |
| `patcher_tinge_hilite` | Tinge Highlight | `[0.718, 0.992, 0.992, 1.0]` |
| `patcher_tinge_object` | Tinge Object | `[0.894, 0.914, 0.475, 1.0]` |
| `patchline_badge_break` | Break Watchpoint | `[0.867, 0.275, 0.322, 1.0]` |
| `patchline_badge_disabled` | Disabled Watchpoint | `[0.8, 0.8, 0.8, 1.0]` |
| `patchline_badge_monitor` | Monitor Watchpoint | `[0.918, 0.631, 0.345, 1.0]` |
| `patchline_badge_post` | Print Watchpoint | `[0.373, 0.678, 0.824, 1.0]` |
| `presentation_frame` | Box Presentation Mode Frame | `[0.506, 0.247, 0.357, 0.24]` |
| `text_editingcolor` | Dark Text Editor Highlight | `[0.706, 0.827, 0.969, 1.0]` |

Toolbar palette colours (category "Toolbar") [maxcolors.json: category "Toolbar"]:
- `basic` / `buttoned_up`: Basic Objects Palette — `[0.392, 0.616, 0.757, 1.0]`
- `sliderweb`: Sliders Palette — `[0.392, 0.616, 0.757, 1.0]`
- `numberweb`: Number Boxes Palette — same as basic
- `favicolor`: Save Snippet — `[0.925, 0.816, 0.102, 1.0]`
- `iceice`: Freeze Attribute — `[0.564, 0.86, 1.0, 1.0]`
- `sidebarblues`: Sidebar Commands Enabled — `[0.302, 0.698, 0.949, 1.0]`

### Themes
The `interfaces/themes/` folder contains **47 theme files** (29 `.maxtheme` colour themes, 18 `.maxstx` code-editor syntax themes) (`.maxtheme` and `.maxstx`):
- **Default themes**: `default.maxtheme`, `light.maxtheme`, `max7.maxtheme`, `max8.maxtheme`, `solarized.maxtheme`
- **Dark themes** (6): `dark-bronzite`, `dark-graphite`, `dark-lazurite`, `dark-over-light`, `dark-over-medium`, `dark-over-midlight`
- **Deep dark themes** (3): `deepdark-carbon`, `deepdark-earth`, `deepdark-slate`
- **Mid dark themes** (4): `middark-axinite`, `middark-garnet`, `middark-hematite`, `middark-sodalite`
- **Mid light themes** (3): `midlight-ash`, `midlight-sandstone`, `midlight-steel`
- **Light themes** (4): `light-desert`, `light-ice`, `light-rose`, `light-snow`
- **Live themes** (4): `live-dark`, `live-dark-contrast`, `live-light`, `live-light-contrast`
- **Syntax/themes** (18 `.maxstx` files): `apropos`, `bouquet`, `bridesmaid`, `churu`, `dark-syntax`, `default-syntax`, `fall-foliage`, `forest`, `hiliter`, `lemony`, `light-default`, `light-syntax`, `mint-monochrome`, `olivia`, `otter-841`, `periwinkle`, `raspberry-light`, `steel`

Each `.maxtheme` file contains a full colour map overriding the defaults in `maxcolors.json` (e.g., `default.maxtheme` redefines all colour IDs with theme-specific values) [default.maxtheme].

---

## 6. Patcher View and Editing Attributes

From `patcher.maxref.xml`, attributes whose category is **View** or **Editing**:

### View Attributes
| Attribute | Label | Category | Style | Default |
|---|---|---|---|---|
| `bottomtoolbarpinned` | Pin Bottom Toolbar on Open | View | enumindex | 0 (last saved) |
| `cluebar` | Show Clue Bar on Open | View | enumindex | 0 (Current Preference) |
| `defaultfocusbox` | Default Focus Box | View | text_onesymbol | — |
| `enablehscroll` | Show Horizontal Scrollbar | View | onoff | 1 |
| `enablevscroll` | Show Vertical Scrollbar | View | onoff | 1 |
| `gridonopen` | Show Grid on Open | View | onoff | 0 |
| `gridsnaponopen` | Snap to Grid on Open | View | onoff | 0 |
| `lefttoolbarpinned` | Pin Left Toolbar on Open | View | enumindex | 0 (last saved) |
| `objectsnaponopen` | Snap to Objects on Open | View | onoff | 1 |
| `openinpresentation` | Open in Presentation | View | onoff | 0 |
| `openrect` | Initial Window | View | rect | — |
| `openrectmode` | Initial Window Mode | View | enumindex | — |
| `righttoolbarpinned` | Pin Right Toolbar on Open | View | enumindex | 0 (last saved) |
| `showontab` | Show on Patcher Tab | View | enumindex | — |
| `taborientation` | Tab Orientation | View | enumindex | — |
| `toolbarvisible` | Show Toolbar on Open | View | onoff | 1 |
| `toptoolbarpinned` | Pin Top Toolbar on Open | View | enumindex | 0 (last saved) |

### Editing Attributes
| Attribute | Label | Category | Style | Default |
|---|---|---|---|---|
| `boxanimatetime` | Box Animate Time | Editing | — | 200 (ms) |
| `gridsize` | Grid Size | Editing | — | `15 15` (pixels) |
| `helpsidebarclosed` | Help File Sidebar Closed | Editing | onoff | — |
| `integercoordinates` | Snap to Pixel | Editing | onoff | — |
| `isolateaudio` | Isolate Start and Stop of Patcher Audio | Editing | onoff | — |
| `subpatcher_template` | Subpatcher Template | Editing | style | — |
| `tallnewobj` | Tall Object Box | Editing | onoff | 0 |
| `workspacedisabled` | Disable Workspace | Editing | onoff | — |

---

## 7. Checklist for Opaque Patching

Behaviours Opaque must copy (behaviour only, no code):

### Modes
- [ ] Toggle Edit/Lock with `E` shortcut; lock icon changes to unlock icon when locked
- [ ] Locked patcher context menu shows only "Edit" (unlock) and "Subwindow"
- [ ] `allowmod` (Option+M) permits editing read-only abstractions
- [ ] `lockbg` (Option+L) locks background layer only
- [ ] Presentation toggle with Option+E; icon changes; caption toggles "Presentation Mode"/"Patching Mode"
- [ ] Add to Presentation (Shift+P) and Remove from Presentation (Option+P)
- [ ] Patcher attribute `openinpresentation` controls startup mode
- [ ] Operate While Unlocked (Shift+Option+E) — unselected objects behave as locked
- [ ] Preference `helpinlockedpatchers` controls Option-click help in locked patchers

### Object Creation
- [ ] New Object command (toolbar + icon)
- [ ] Object Explorer (Shift+O) with category palettes
- [ ] Object/Operator menus in toolbar for quick object creation

### Palettes
- [ ] Six palette categories matching Max: Sliders, Buttons, Numbers, Basic/Audio/Code/Data/Images/Interface/Jitter, Live Interface/Audio/Widgets
- [ ] Each category has a distinct colour (RGBA values as listed)
- [ ] Primary and secondary class lists per category

### Grid, Snap, Align
- [ ] Grid toggle; grid size attribute (default 15×15)
- [ ] Grid on Open preference
- [ ] Snap to Grid (Option+G) and Snap to Objects (Shift+Option+G) toggles
- [ ] Snap to Grid/Objects on Open preferences
- [ ] Snap to Pixel (integer coordinates) preference
- [ ] Align menu: Auto, Left, Center, Right, Top, Middle, Bottom
- [ ] Distribute: Horizontal (Option+Shift+H), Vertical (Option+Shift+V)
- [ ] Apply Grid: 1×1, Current Grid, Current Grid to Position
- [ ] Encapsulate (Shift+E) and De-encapsulate (Shift+D)
- [ ] Subpatcher template attribute for Encapsulate

### Colours and Themes
- [ ] All patching-related colour IDs from maxcolors.json (15 colours)
- [ ] Toolbar palette colours (7 colours)
- [ ] Theme system: 29 colour themes loadable, each overriding the full colour map
- [ ] Presentation mode frame colour (semi-transparent)

### Patcher Attributes
- [ ] All 17 View attributes with correct categories, styles, defaults
- [ ] All 8 Editing attributes with correct categories, styles, defaults
- [ ] Colour attributes (accentcolor, bgcolor, bgfillcolor, bubble colors, color, clearcolor, elementcolor, locked_bgcolor, editing_bgcolor, selectioncolor, stripecolor, textcolor, textcolor_inverse) with RGBA style
- [ ] Font attributes (fontface, fontname, fontsize, textjustification)
- [ ] Window/scrollbar/toolbar pinning attributes

### Hover Hints (Clues)
- [ ] Grow box, inspector button, object list button hints
- [ ] Command clues for all major patching operations (edit, presentation, grid, snap, align, encapsulate, presentation add/remove, help in locked)

---

## 8. Not in the Data (to check in Max)

- Exact behaviour of "Operate While Unlocked" when multiple objects are selected vs single object
- Whether `autolockunselected` affects patch cords or only objects
- Precise grid drawing: line colour, opacity, whether it draws behind or above objects
- Snap threshold distance in pixels for snap-to-objects
- Whether encapsulate preserves object scripting names and connections exactly
- Presentation mode: whether objects can be resized freely or snap to a presentation grid
- Theme switching: whether it applies immediately or requires restart
- Colour IDs not in maxcolors.json but used at runtime (e.g., patch cord colours, selection hilite)
- Keyboard shortcuts for align/distribute not listed in maxinterface.json (e.g., arrow-key nudge)
- Whether `integercoordinates` affects patch cord segment points
- Behaviour of `subpatcher_template` when template doesn't exist
- Max 9's default patcher background colours (locked vs unlocked) in each theme
- Whether toolbars have per-patcher or global visibility state

---

**Files read:**
- `interfaces/maxinterface.json` (commands, menus, shortcuts)
- `interfaces/maxclues.json` (jpatcher and commands sections)
- `interfaces/sliderpalette.json`, `buttonpalette.json`, `numberpalette.json`, `flonumpalette.json`, `otherpalette.json`, `live.dialpalette.json`
- `interfaces/maxcolors.json` (all colour IDs, categories)
- `interfaces/themes/` (folder listing, `default.maxtheme` sample)
- `docs/refpages/max-ref/patcher.maxref.xml` (View and Editing attributes)