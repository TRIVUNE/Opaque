# Soundshaper — a CDP front end, and what Opaque takes

Studied from an earlier session's decompilation (kept git-ignored in `Inspiration/_re/soundshaper`: ~3,000
decompiled functions, the main menu tree, 16 form layouts, the event-handler list), reviewed 2026-11-20.
Soundshaper is a Delphi (VCL) Windows app that drives the CDP programs. Ideas only; code below is ours.

## How it works
- **Slots, not a graph**: a *Source* file goes into a process; the result becomes the next source. A
  **Spare file** slot holds a second input. A **File pool** (list) holds files to pick from.
- **Processes panel**: a list of processes to run in order; **Repeat last process**; parameter files as
  **presets**; **Favourites** for often-used processes; a **History** of what was run; a **Report window**.
- **Patches** = saved rows of processes with their parameters, loadable whole or **one row at a time**, and
  runnable as a batch ("Load + Run selected Patch").
- **Menus by data type**: Edit/Mix, Soundfile, Spectral, Pitch Data, Synth, Info, Data (breakpoint and
  mix-file generation), Xtra (legacy, PSOW, release-8 additions by family), Tools, Graph, Markers, Patch,
  Options, Help (with Accessibility and keyboard controls).
- **Forms**: a breakpoint editor (`TBrkFm`: edit X/Y points of a curve), a mix-file editor, a phase-vocoder
  settings form, a parameter (usage) form generated per process, a script form, file info, colours, launch.
- **Markers** on the waveform drive region processes.

## What Opaque takes
| Soundshaper | Opaque | Step |
|---|---|---|
| Repeat last process; history of runs | "Run again" + a render history with settings (and the reproducibility record, WISHLIST) | 3 |
| Favourites | favourites in the object browser | 5 |
| Patches loadable row by row | paste a saved sub-patch (snippets, as Max) | 3 |
| Menus organised by data type | object browser categories by data type (audio, spectral, data) | 5 |
| Breakpoint editor with typed X/Y | the envelope editor: drag points and type exact values | 4 |
| Markers driving region processes | markers on the waveform preview → region in/out for processes | 8 |
| Accessibility section in Help | keyboard-only operation, screen-reader labels (JUCE accessibility) | 15 |

## Code sketch (ours): a run history entry that can be replayed
```cpp
// Every render records exactly what produced it, so "Run again" and research reproducibility use one record.
struct RunRecord {
    std::string opaqueVersion, patchHash;       // which program and which patch text
    std::uint64_t seed = 0;
    std::map<std::string, std::string> params;  // node.param -> value as text
    std::vector<std::string> inputs;            // input files with their content hashes
    std::string output;                         // the file written
    std::chrono::system_clock::time_point when;
};
// Written next to the output as <name>.opaque-run.json; "Run again" loads it and renders the same samples.
```
