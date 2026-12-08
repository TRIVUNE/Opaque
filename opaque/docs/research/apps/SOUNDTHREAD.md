# SoundThread — a node patcher for CDP, and what Opaque takes

Studied 2026-11-20 from its source (`Inspiration/SoundThread-main`, Godot 4 + GDScript, MIT licence,
6.5k lines). Opaque's thread model was already inspired by it (memory: "SoundThread-style patching"); this
pass reads how it works inside. Ideas only; code below is ours.

## How it works
- **Data-driven catalog**: `scenes/main/process_help.json` describes **129 CDP processes**: title, category
  and subcategory, short and long description, input/output types, stereo handling, `allowbypass`, and per
  parameter: name, description, `uitype` (hslider …), `minrange`/`maxrange`/`step`/default, `exponential`,
  `automatable`, `time` (value is a duration), `outputduration`, `flag` (the CDP command-line flag),
  `fftwindowsize`/`fftwindowcount`. The UI, the help and the command lines are generated from it.
- **Running a thread** (`run_thread.gd`, 1.6k lines): validate that a path exists from an input through all
  nodes (`path_exists_through_all_nodes`, `validate_path_inlets`), detect cycles with a depth-first search,
  walk branches, then for each node **build a CDP command line** and run the CDP program as a child process,
  monitoring stdout/stderr, with a kill button and a console.
- **Format glue**: reads WAV/analysis headers itself; matches sample rates and bit depths across inputs;
  mixes several inputs into one inlet; **splits stereo into two mono runs** for mono-only processes
  (spectral ones too) and joins them after.
- **Automation**: a drawn curve becomes a CDP **breakpoint file** (time/value pairs), with a log-scale
  remap for exponential parameters.
- **Save/load**: the graph is JSON (`.thd`): nodes, positions, parameter values, connections.
- **Editing shortcuts** (`shortcuts.json`): Ctrl+R run; right-click empty space or Ctrl+F = search to add;
  Ctrl+E = browse (explore menu); **right-click a node = replace it**; **Shift+right-click a node = add a node
  already connected to it**; **Shift+drag a node over a cable = insert it into the connection**;
  **double-click a slider = reset to default**; Backspace/Delete, undo/redo, copy/paste.
- Extras as nodes: calculator, notes-to-Hz, time conversion, a breakpoint-file maker, an audio player with
  waveform preview, update checker.

## Compared with Opaque
| SoundThread | Opaque |
|---|---|
| runs external CDP programs per node, files between nodes | own engine in process, results cached in memory, live playback |
| catalog in one JSON file | catalog in `ProcessSpec` (C++), reference pages generated |
| stereo split into dual mono for mono-only processes | same rule in the executor (per-channel runs) |
| breakpoint files from curves | breakpoint envelopes (same idea, in memory) |
| `.thd` JSON | `.othread` text; importing `.thd` is listed under "After 1.0" |

## What Opaque takes (steps 3–5)
- **Replace node** (right-click → keeps compatible wires), **add connected node** (Shift+right-click),
  **insert into cable** (Shift+drag over a wire), **double-click resets** a slider.
- Parameter metadata fields Opaque's spec lacks: `exponential` (skewed slider), `time` (show as duration),
  `outputduration` (parameter sets the output length) — useful for inspector editors and help pages.
- A **calculator/converter** set of small utility objects (notes↔Hz, ms↔samples) — in Max these are the
  `mtof`/`mstosamps` objects (MAX_OBJECTS.md).

## Code sketches (ours)

Insert a node into an existing wire:
```cpp
// Dropping node N onto wire A.out -> B.in replaces it with A.out -> N.in0 and N.out0 -> B.in,
// if N has a compatible inlet and outlet; one undo step.
bool insertIntoWire(Thread& t, const Wire& w, NodeId n, UndoManager& undo) {
    const auto in = t.firstCompatibleInlet(n, t.outletType(w.from));
    const auto out = t.firstCompatibleOutlet(n, t.inletType(w.to));
    if (!in || !out) return false;
    undo.beginNewTransaction("Insert into connection");
    t.disconnect(w);
    t.connect({w.from, {n, *in}});
    t.connect({{n, *out}, w.to});
    return true;
}
```

Replace a node, keeping the wires that still fit:
```cpp
NodeId replaceNode(Thread& t, NodeId old, const ProcessSpec& spec) {
    const NodeId fresh = t.addNode(spec, t.position(old));
    for (const Wire& w : t.wiresInto(old))
        if (spec.inletAccepts(w.to.port, t.outletType(w.from))) t.connect({w.from, {fresh, w.to.port}});
    for (const Wire& w : t.wiresOutOf(old))
        if (spec.outletFits(w.from.port, t.inletType(w.to))) t.connect({{fresh, w.from.port}, w.to});
    t.removeNode(old);
    return fresh;
}
```

An exponential (skewed) parameter for the slider:
```cpp
// Map slider position 0..1 to a value; exponential parameters spend more travel on small values.
double sliderToValue(double pos, const ParamSpec& p) {
    if (!p.exponential || p.min <= 0.0) return p.min + pos * (p.max - p.min);
    return p.min * std::pow(p.max / p.min, pos);
}
```
