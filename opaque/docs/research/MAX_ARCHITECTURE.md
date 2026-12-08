# How Max 9 is built inside (from its exports and targeted decompilation)

Studied 2026-11-20 (user rule: always decompile to understand; nothing copied, decompiled output stays in
the scratchpad). Sources: the export tables of `Max.exe` (2,541 functions) and
`resources/support/MaxAudio.dll` (311), the public Max SDK (MIT), Ghidra pseudocode of the DSP chain
compiler in MaxAudio.dll, and Pure Data's BSD source (`d_ugen.c`), which uses the same algorithm.
Observed = seen in exports/decompiled code; inferred = our reading of it.

## Process layout (observed)
- `Max.exe` (33 MB) holds the object system, patcher editor, graphics, data structures, scheduler, files,
  menus. Audio is a separate library, `MaxAudio.dll`; others: `MaxAPI.dll` (API for externals), `jitlib.dll`
  (Jitter), `MaxLua`, `mozjs185` (old JS), CEF (embedded Chromium for jweb), `MaxPlug.dll` +
  `MaxPlugInScanner.exe` (plugin hosting and a separate scanner process).

## Subsystems by export prefix (observed)
| Prefix (count) | What it is |
|---|---|
| object (240), class (69), attr (19) | the object model: classes register methods and attributes; objects are messaged by name |
| jbox (82), jpatcher (64), jpatchline (20), patcherview (17) | the patcher editor: boxes, patch cords, views |
| jgraphics (180), jfont, jtextlayout, jsvg | Max's own 2D drawing layer (Cairo-like) |
| jdataview (103), jcolumn (26) | a generic table view — the inspector, coll editor, file browser are built on it |
| dictionary (72), atom/atomarray/atombuf/binbuf, hashtab, linklist | data: typed atoms, lists, dictionaries |
| itm (42), clock (16), time (19) | the transport: ticks, bars/beats/units, tempo, time signature, several clock sources, event lists |
| systhread (48), sysparallel (13), multigraph (18) | threads, a parallel task pool, a parallel graph scheduler |
| defer, isr, qelem | moving work between the scheduler thread and the main (GUI) thread |
| preferences, sysmenu, jpopupmenu, db | settings, menus, the object database (`c74.maxdb`, SQLite) |

## The inspector is a data view (observed + inferred)
`jdataview` has sections whose openness can be set (the collapsible categories), two row colours (the
striped rows), columns, custom selection colour, drag, copy/paste. Attributes carry metadata used by it
(label, category, basic, order, style, default, clip filters — confirmed by the SDK's `CLASS_ATTR_*`
macros). Objects can report an attribute as **disabled** (`object_attr_getdisabled` — the greyed rows) and
attributes can be **frozen** (`object_attr_freeze`). Colours are "dynamic colours" tied to the theme.
→ Opaque: one generic table component; ProcessSpec params carry the same metadata; a "disabled when"
rule per parameter; theme-bound colours.

## Threads and timing (observed + inferred)
- A high-priority **scheduler thread** ("isr") runs clocks and timed messages; `defer`/`defer_low` move work to
  the main thread (GUI, file I/O). Clocks (`clock_delay`, `clock_fdelay`) schedule callbacks in ms.
- **ITM**: a musical time system — ticks, bars/beats/units, tempo, time signatures, multiple named clock
  sources, seek/pause/resume, event lists. Timing objects (metro, transport) use it.
- In MaxAudio, **lock-free ring buffers** carry messages, MIDI, parameters and time between threads
  (`messagebuffer`, `midibuffer`, `parambuffer`, `timebuffer`, each with read/write index). `schedvalue`
  delivers scheduled values into DSP sample-accurately.

## Audio engine (observed + inferred)
- **DSP chains per patcher** (`dspchain_compile`, `_start`, `_tick`, `_lock`); DSP can be started for one
  patcher (`canvas_start_onedsp`); pre/post process hooks.
- **Device decoupling**: `audiobuffer` has a *server* side (the device callback) and a *client* side (DSP),
  exchanging signal vectors through a ring with sequence numbers, read/write pointers, a scheduler time stamp
  and a resync; output latency is counted in signal vectors.
- **Chain compile** (decompiled `dspchain_compile2` and helpers):
  1. collect the signal objects of the patcher and its subpatchers;
  2. partition the list by two object flags (inferred: placing certain classes first);
  3. **channel-count propagation**: for unconnected inputs the object is asked how many channels each output
     has; arrays are resized and counts pushed along the connections ("auto-adapt") — this is how
     multichannel cables get their width;
  4. **schedule by input counting** ("ugen_done_graph", the algorithm Pd uses): start from objects with no
     signal inputs; place an object once all its inputs are satisfied; outputs get buffers with a
     reference count equal to their connections; a buffer returns to a size-sorted pool when its last reader
     has run and is **reused** by later outputs; a cycle leaves inputs unsatisfied and is reported
     ("inputs not satisfied, likely due to infinite recursion"); unconnected signal inlets get a one-sample
     scalar holding the inlet's number;
  5. optional **per-object CPU measurement** (the patcher's "showcpuusage");
  6. call every object's `dsp64` with which inlets carry signals, so it picks its fastest routine.
- **Buffers** (`buffer~`) have a locking protocol: perform begin/end on the audio side, edit begin/end on the
  UI side, try-lock and spin-wait, dirty flags, references with notifications.
- **Plugins** (`plugrunner`, `pluginterface`): patches run as plugins (Max for Live) with automation and
  modulation inputs, MIDI ports, a time buffer, and **shared-memory** ids (inferred: Live and Max in separate
  processes).
- Licensed engines for **timestretch** and **retune** (pitch correction), with latency reporting; **9th-order
  resampling filters** (single and multistage) for up/down-sampling.

## What Opaque does differently (and should keep or take)
| Topic | Max 9 | Opaque now | Take |
|---|---|---|---|
| Edits while playing | recompiles the chain | builds the new patch on the side, crossfades 20 ms, lock-free hand-over | keep ours (no dropouts) |
| Graph order | input counting from sources | topological order | same idea; add buffer **reuse by reference count** |
| Unconnected inputs | scalar from the inlet's number | parameters | same (a parameter is the scalar) |
| Channel counts | propagated at compile | channel matching per inlet | propagate counts at build time (step 10) |
| Per-node fast path | `dsp64` told which inlets are signals | one path | choose per node at build (constant vs signal parameter) |
| Messages / timing | scheduler thread, clocks, ITM transport, lock-free rings | none | **step 3**: scheduler + transport + rings (see MAX_OBJECTS.md) |
| Device I/O | ring between device thread and DSP | DSP in the device callback | keep simple; add a ring only if needed for plugins/latency |
| Buffers | lock protocol | named buffers in nodes | buffer objects with a perform/edit protocol |
| CPU per object | optional | none | per-node CPU (step 9, Problems list) |
| Parallel DSP | parallel graph scheduler | single thread | M17 (after 1.0), SuperCollider-style parallel groups |
