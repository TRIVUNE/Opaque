# SuperCollider as an engine — what it does, and what Opaque does or doesn't

Studied 2026-11-20 from SuperCollider 3.14.1 as installed (`C:\Program Files\SuperCollider-3.14.1`): its
help sources (Server-Architecture, Server-Command-Reference, ServerPluginAPI, ServerTiming,
Multichannel-Expansion, Non-Realtime-Synthesis, ParGroup) and its plugin list. SuperCollider is GPL and open
source: ideas only, nothing copied; source reading replaces decompiling.

## How it works
- **Two programs.** `scsynth` (or `supernova`, the multi-core server) is a pure audio engine. The language
  (`sclang`, the IDE) is a client that sends it **OSC messages** over UDP/TCP — on the same machine or across
  a network. The server knows nothing about MIDI or GUIs; several clients can drive one server.
- **SynthDefs → Synths.** A synthesis graph is written in the language, compiled into a **SynthDef** (a
  binary graph of unit generators with named controls), sent to the server, then instantiated any number of
  times as **Synths**. Each Synth is cheap to start and stop; thousands of short grains/notes are normal.
- **Unit generators (UGens)** are C plugins (52 libraries here: oscillators, filters, delays, FFT/phase
  vocoder, grains, chaos, demand, physical models, reverbs, disk I/O, ML, panning …), each in a single- and
  a multi-core build. A UGen picks its calculation function when it is constructed, from its inputs' rates.
- **Four rates**: *scalar/initial* (computed once at start), *control* (once per block of 64), *audio*
  (every sample), *demand* (only when a trigger asks for the next value — sequences inside the synth).
- **Node tree.** All running Synths and Groups form one ordered tree; the order is the execution order.
  New nodes are added at the head/tail of a group or before/after a node. Groups are controlled together
  (set, pause, free). **Parallel groups** (supernova) hold nodes with no order between them, so they can run
  on several cores.
- **Buses instead of wires.** Synths read and write a global array of audio buses and control buses. The
  first audio buses are the hardware outputs, then the inputs. Any synth can mix into any bus; effects read
  a bus. Order in the node tree decides who hears whom within one block.
- **Buffers** are a global array of float arrays (samples, wavetables, delay lines, envelopes), allocated,
  loaded and freed while synthesis runs.
- **Real-time memory**: a fixed pool (default 8 MB) for synths and UGen memory, so the audio thread never calls
  the system allocator.
- **Timing**: messages carry **time stamps**; the language schedules on *logical* time (steady) and sends
  with a fixed latency, so events hit the output sample-accurately whatever the CPU jitter.
- **Multichannel expansion**: giving an array to a UGen input makes an array of UGens, one per element — a
  single line turns into N channels or N voices.
- **NRT (non-real-time)**: the same server renders a time-stamped command file (a *Score*) to a sound file
  as fast as possible; same engine live and offline.
- Around it: **Patterns** (Pbind etc.) — a language for sequences of events in time; **JITLib/NodeProxy** —
  live coding where a running sound is replaced by new code with a crossfade.

## Compared with Opaque
| SuperCollider | Opaque today | What to do |
|---|---|---|
| Server/client split over OSC; several clients | one process; M13/M24 control API planned | make the control API the *only* way the GUI changes the document (agents, scripts, VS Code all equal clients) |
| SynthDef compiled once, instantiated many times cheaply | each node is one instance | `poly` (MAX_OBJECTS/WISHLIST): N instances of one compiled module, started/stopped per note or grain |
| Four rates incl. demand | audio + breakpoint automation | control rate for parameters (smoothed per block), demand-rate sequencing in opx |
| Node tree + parallel groups | one graph, single thread | parallel groups → M17 multi-core |
| Global audio/control buses | wires only | `send~`/`receive~` named buses (Max-style, WISHLIST) |
| Buffers allocated while running | named buffers inside nodes | buffer objects (MAX_MSP_OBJECTS gap #8) |
| Real-time memory pool | the audio thread never allocates (rule), patches built off-thread | keep; add a pool only if per-voice allocation (poly) needs it |
| Time-stamped events, logical time + latency | no event system | the message scheduler of step 3 uses time stamps and logical time |
| Multichannel expansion | channel matching | expansion by giving a list/array to a parameter (step 10) |
| NRT = same engine offline | offline renderer + live engine, tested equal | keep (Opaque already proves live = offline) |
| JITLib crossfaded replacement | 20 ms crossfades on code and structure edits | keep (already there) |
| Patterns | none | event sequencing objects after the message layer (step 3+); a pattern library later |
| Text-only, no patching UI | patching + code | Opaque's advantage: both, on one document |

## The IDE (observed 2026-11-20, scide 3.14.1 on Windows)
- Menus: File, Session, Edit, View, Language, Server, Help.
- Left: the code editor with tabs; right: docked **Help browser** (Home, back, forward, reload, "Find in
  page…") and **Post window** (the log, with Auto Scroll and Clear). Docks can be moved or floated.
- **Status bar** = live engine state: "Interpreter: Active"; "Server:" CPU average % and peak %, then counts
  of **u**Gens, **s**ynths, **g**roups, synth**d**efs, the master volume in dB, and **M** (mute) / **R**
  (record) toggles.
- Code runs by selection or line (Ctrl+Enter), stopped with Ctrl+. ; help on the word under the cursor with
  Ctrl+D.
- Help browser home: tabs Browse (by category), Search, Indexes ▾, Table of Contents ▾; the docs are
  generated from `.schelp` sources at start ("SCDoc: Indexed 1382 documents in 6.74 seconds").

**Opaque takes:** a status bar showing engine counters (nodes playing, CPU avg/peak, voices, volume, mute,
record) — step 3's status bar; help for the word under the cursor in the editor (step 5).

## What SuperCollider does not do (Opaque's room)
- No visual patching, no inspector, no presentation mode, no plugin export, no C++ export, no board export.
- No integrated analysis/math view; plotting is basic.
- Hard start for non-programmers (see COMMUNITY.md: "straight programming languages").
