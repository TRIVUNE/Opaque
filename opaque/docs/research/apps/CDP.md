# CDP (Composers Desktop Project) — how it is built, and what Opaque took

Studied 2026-11-20 from its source (`Inspiration/CDP8-src`, LGPL 2.1; ~400 C files, ~530k lines in 49
program families under `dev/`). Opaque's engine is our own, inspired by CDP's musical ideas (decision
2026-11-15); nothing is copied. Code below is ours.

## How it is built
- **One command-line program per family** (`distort`, `modify`, `blur`, `grain`, `pvoc`, `texture`, …),
  each with many **processes**, each process with **modes** (`distort average 1 in out 5`). No GUI of its
  own; front ends (Sound Loom (Tk), Soundshaper, SoundThread) call the programs.
- **One big state record per run** (`struct datalist`, used through a `dz` pointer): process number, mode,
  parameter arrays, breakpoint tables, file handles, buffers — passed to every function.
- **A fixed pipeline in every `main()`**: build the record → read process and mode → declare the
  application (how many inputs, which parameter types) → identify the input file type → set parameter ranges
  and defaults → open inputs → handle extra inputs → set up the output → read parameters (numbers or
  breakpoint files) → check them → process → close and report.
- **Two front-end modes**: plain command line, and a **GUI protocol** ("sloom") where the program reports
  its parameter ranges and defaults and accepts parameters in a fixed order — the GUI asks the program
  itself, so the program is the single source of truth.
- **Typed files between programs**: sound (.wav/.aiff), spectral analysis (.ana), pitch (.frq), formants
  (.for), envelopes (.env), text breakpoint files (time value pairs). A validity table says which process
  accepts which input type.
- **Breakpoint files**: any time-varying parameter can be a text file of time/value pairs, interpolated.

## What Opaque already took, and how it differs
| CDP | Opaque |
|---|---|
| programs report their own params to the GUI | `ProcessSpec` declares ports and params; the inspector, CLI, docs are generated from it |
| process + numbered mode | one process per idea; variants are choices or switches (PROCESSES.md principles) |
| breakpoint files | breakpoint envelopes, inline `time:value,…` or files (`process/command.h`) |
| typed files (.ana, .frq, .for) | typed ports (audio, spectral, data) |
| one run = one process, files on disk | a graph of processes in memory with a per-node cache, live playback |
| a global mutable record per run | each process gets inputs, params and a context; no globals |
| quirks and historical bugs | own clean algorithms, tested with property tests and reference renders |

## Ideas still to take
- The **validity table** as data: Opaque already checks port types when wiring; show *why* a wire is refused
  in the hint bar (exists: "refusal reasons").
- **Pitch and formant data types** (CDP's .frq/.for) for pitch-tracking processes after 1.0.

## Code sketch (ours): a process describes itself once, every front end reads it
```cpp
// The same spec feeds the inspector, the CLI help, the reference page and plugin export.
ProcessSpec distortAverage() {
    return ProcessSpec("cycle-average", "Distortion")
        .input("in", PortType::Audio)
        .output("out", PortType::Audio)
        .param(Param::integer("cycles", 2, 64, 5).automatable()
                   .doc("Number of wave cycles averaged together; large values give a sample-and-hold sound."));
}
// opaque-cli describe cycle-average   -> prints ports, params, ranges, defaults from the spec
// Inspector                           -> one row per param, editor chosen from its type
```
