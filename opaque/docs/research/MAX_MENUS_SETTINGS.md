# Max 9's menus and settings — what they target, and Opaque's version

Observed 2026-11-20 in Max 9.2.1 (Windows): the menu bar (from `maxinterface.json` and the running app) and the
Preferences window (scrolled through "All"; keys from `maxpreferences.maxpref`, 162 settings). Shortcuts are
Windows (Ctrl for Max's unmodified letter, Alt for "option").

## The menus and what each targets
| Menu | Contents (abridged, in order) | Targets |
|---|---|---|
| **File** | New Patcher (Ctrl+N), New From Template ▸, New From Clipboard (Ctrl+Alt+N), New Project · New Text (Ctrl+Shift+N) · Open… (Ctrl+O), Open As Text…, Open Recent Patcher ▸, Open Recent Project ▸, Close (Ctrl+W) · Show File Browser (Ctrl+B), Show Package Manager (Ctrl+Shift+K) · Modify Read-Only, Show in File Explorer, Open Patcher Using External Editor · Save, Save As…, Save As Project…, Save Tab, Save Tab As…, Revert to Saved · Create Template…, Build Collective / Application… · Export Max for Live Device…, Export Image… | documents, projects, templates, packages, standalone apps, export |
| **Edit** | Undo, Redo · Cut, Copy, **Copy Compressed**, **Copy Attributes**, Paste, Delete · Duplicate (Ctrl+D), Select All, Paste Picture, **Paste Replace**, Paste Using Defaults, Paste and Match Style · Encapsulate (Ctrl+Shift+E), De-encapsulate (Ctrl+Shift+D) · Find… (Ctrl+F), Find Next/Previous · Reinitialize, **Stop Scheduler** (Ctrl+.), Resume (Ctrl+R) | editing the patch, structure, search, running state |
| **View** | New View · Edit (Ctrl+E), Operate While Unlocked, Patching Margin, Presentation (Ctrl+Alt+E) · Browser Bar, Clue Bar · Inspector Window (Ctrl+Shift+I), Parameters · Zoom In/Out (±1%), Show at 100% (Ctrl+1) · Grid · Sidebar (Ctrl+2), Toolbar (Ctrl+8) · Show Connections / Foreground / Background, Lock Background, Show Objects Over Connections · Show CPU Usage, Highlight Object Under Cursor · window location items | modes, panels, zoom, layers, diagnostics |
| **Object** | Show Fonts (Ctrl+T), Fix Width (Ctrl+J) · Name… (Ctrl+'), Inspector (Ctrl+I), Color…, Set Attributes / Colors to Default Values · Hide on Lock (Ctrl+K), Show on Lock (Ctrl+L) · Ignore / Respond to Click · Add to / Remove from Presentation · Open Object, **Send Message…** · Save Prototype…, Prototype ▸, Apply Changes ▸, Transform | the selected objects |
| **Arrange** | Bring to Front/Forward, Send to Back/Backward · **Auto Align**, Align ▸ (left, centre, right, top, middle, bottom), Apply Grid ▸, Distribute ▸ (horizontally, vertically) · Scale Spacing…, Scale… · Snap to Objects, Snap to Grid · **Route Patch Cords**, Align Connections, Remove All Segments · Include in / Remove from Background · Group / Ungroup Objects | layout of boxes and cords |
| **Options** | Overdrive, Auto Fix Width, Segmented Patch Cords, Assistance, Help in Locked Patchers · MIDI Setup…, Audio Status…, OpenGL Status… · Preferences… (Ctrl+,), File Preferences… | global toggles, device setup, settings |
| **Debug** | Debugging, **Illustration Mode**, Disable All Debugging, Debug Window, Watchpoints · **Event Probe**, **Signal Probe**, Matrix Probe · **Step**, Pause, Continue, Abort, Auto Step · Add Watchpoint (Print / Monitor / Break), Disable/Remove Watchpoint(s), Cancel Pending Events, Clear Event Probe, **Convert Last Message to Object** · Enable / Disable Patch Cord | message-level debugging |
| **Extras** | user patches dropped into the extras folder | user utilities |
| **Window** | Minimize All, Restore All, Send Window to Back, Hide Subwindows · Bring All to Front, Move All Windows to Main Display · Max Console (Ctrl+Shift+M), Sidebar Max Console (Ctrl+M), Magnifier (F5), Aspect Ratio ▸ · open windows | windows |
| **Help** | User Account and Licenses…, Technical Support…, Examples and Tutorials Online… · Help (Ctrl+Shift+H), Reference (Ctrl+Shift+R), User Guide (Ctrl+Shift+Alt+D), Max Tour, Release Notes · Tutorials ▸, Examples ▸, Recent Help Files ▸ · About Max | learning |

Patterns: every item has an id (a command) with optional shortcut, icon and caption (`maxinterface.json`);
items that do not apply are **greyed, never hidden**; menus follow the focused panel.

## The Preferences window
- Same component as the inspector: category list on the left (All, Audio, Color and Theme, Console,
  Debugger, Files and Folders, Interface, Jitter, Jweb, Language, Logging, Mixer, Mouse, Node for Max, OSC,
  Patching, Plug-ins, RNBO, Recording, Scheduler, Text Editing), a Filter box, collapsible sections,
  label → editor rows, ⓘ help on some rows; bottom icons (settings, back, sliders, audio) and a DSP power
  button.
- Examples by category:
  - **Audio**: driver, input/output device, thread priority, latency (ms), sampling rate, I/O vector size,
    signal vector size, Overdrive, Scheduler in Audio Interrupt, CPU limit.
  - **Color and Theme**: colour theme, colour title bar, follow Live theme, syntax colour theme, syntax
    colouring.
  - **Files and Folders**: add patchers to search path on save, default folders, default patcher template,
    prioritise externals, save dependency paths, URL proxy.
  - **Interface**: popup sidebar browsers, arrow keys scroll, check for updates, clue bar by default, clues in
    toolbar, default patcher size, window animation, exit on last window closed, export DPI, global zoom,
    high-DPI rendering, inspector shows read-only attributes.
  - **OSC**: remote/local UDP address and ports, send/receive thresholds and quantisation, defer OSC,
    OSCQuery server and port, address prefix type, value to send, `/param` prefix, enabled by default.
  - **Patching**: assistance bubbles, box snap margin, curved cords, edit operations trigger loadbang,
    patching mechanics, patching margin, prioritise patch cords, segmented cords, snap to pixel.
  - **Plug-ins**: scanning mode (Minimal/Fast), Full Scan button.
  - **Recording**: global record format, global record button.
  - **Scheduler**: event interval (ms), Overdrive, poll throttle, accuracy over CPU, queue throttle, redraw
    queue throttle, refresh rate (fps), scheduler slop (ms).
  - **Text Editing**: external editor, edit box text on click, space accepts autocompletion, typing edits the
    selected box, Monaco editor (experimental), spaces for indentation.
  - **Mixer**: crossfade on edits (adds latency) with latency and ramp time; parallel processing.
  - **Mouse**: wheel zoom direction and sensitivity.

## What Max targets, and what Opaque does differently
- Max exposes **engine internals** (throttles, slop, event interval, overdrive, vector sizes, mixer crossfade)
  because its scheduler and DSP chain need tuning. Opaque is sample-accurate and crossfades edits by design,
  so these become automatic; the few that matter go under **Advanced**.
- Max's settings are **global only**. Opaque adds **project settings** that override user settings (VS
  Code's model), so a project carries its audio layout, toolchain and OSC ports.
- Max scatters device setup (Audio Status, MIDI Setup, Preferences ▸ Audio). Opaque has one audio popover
  (Atelier) plus the Audio section of Settings, the same data.
- Debug is message-level in Max (probes, watchpoints, step, illustration mode). Opaque keeps all of it and
  adds code debugging, tests, real-time checks and profiling (step 9).
