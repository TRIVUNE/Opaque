# Opaque: the plan (updated 2026-12-08: Opaque is a VS Code fork, R282–R288)

This is the only plan. Tick a box only when the step is done (see "Done means"). Every feature in this file
ships **before or at 1.0** (decided 2026-11-20); there is no "after 1.0" list. Research behind the decisions:
[docs/research/](research/README.md).

## Vision
**A fork of VS Code, as Cursor is, built for audio and video programming: code like in VS Code; patch, play
and see it live, like in Max** (R282, 2026-12-08). The primary user is a developer coding audio and video
modularly, where every box is a code file (R283). The groups below are served by packages of modules:
- a developer who does not know JUCE prototypes a plugin and gets its C++ code;
- a sound designer builds a chain for an installation from ready modules;
- a multichannel composer plays a piece on up to 128 channels (10th-order ambisonics);
- a mathematician reads the math of every module, as in MATLAB;
- a researcher renders reproducible results and analyses them.

Everything a user touches is readable: modules are source files, patches are text, a project is a folder with
a terminal in it. **Simple by default, everything one step away:** the default view is VS Code with the patch
beside its code; math, the full inspector, scopes and the Play view are one click or shortcut away. Help is there for those who
want it and out of the way for those who don't.

Opaque is free for research, education and personal use; commercial use needs a paid licence (R51, R58;
LICENSE.txt still says freeware until the new text is written and checked by a lawyer). Effect ideas come from the Composers Desktop Project; the
language takes ideas from gen~, Faust, SuperCollider, Csound, Vult and Cmajor. All of Opaque's code is our own
([DEPENDENCIES.md](DEPENDENCIES.md)); nothing is copied from Max, Atelier, CDP, plugdata, SuperCollider or
Warp.

## Decisions
Made 2026-11-15 to 2026-11-18 (still valid):
| Topic | Decision |
|---|---|
| Engine | Our own engine, *inspired by* CDP: own DSP, own process names and catalog, own tests (property tests + reference renders made by Opaque). |
| Process set | [PROCESSES.md](PROCESSES.md); how to add one: [WRITING_PROCESSES.md](WRITING_PROCESSES.md) |
| Stack | *Changed by R282/R285 (2026-12-08):* the UI is a VS Code fork (TypeScript, its own repo); the engine is plain C++20 (dr_wav for WAV I/O), CMake + Ninja; JUCE only for audio devices inside the `opq` executable. |
| Patching | Node graph with typed ports, mixing of several wires, bypass, automation as breakpoint envelopes. |
| Audio model | Audio on/off is independent of editing (as Max and Pd); separate `out` and `record` objects. |

Made 2026-11-20 (direction sessions; Q-numbers refer to the questions asked that day):
| Topic | Decision |
|---|---|
| Design base | **Max 9 and plugdata are the base for all design and behaviour.** Nothing is approved without checking how both do it. Objects, patching, inspector, menus, documentation and help patches work like Max as precisely as possible; Atelier is the model for playing (cards, presets, morph, modulators) and **multichannel** (Q23). *Changed by R282 (2026-12-08):* VS Code is the base for everything about code, files, Git, terminal, debugging, settings and keys; Max 9 and plugdata stay the base for patching, objects, the inspector and help patches, which live inside VS Code. Reference apps are decompiled to understand them (user rule); nothing is copied. |
| Audience | *Changed by R283 (2026-12-08):* the primary user is a developer coding audio and video modularly; sound designers, multichannel composers, mathematicians and researchers are served by packages of modules. |
| 1.0 | Every feature in this plan, stable. The gate: the 8 scenarios pass on all 3 platforms, the benchmarks pass, no known crashes; the user decides when (Q67). Each finished step ships as a public 0.x release (Q65). |
| Languages | **C++ first.** opx is the quick-sketch language (like gen~). opx → C++ is complete; C++ → opx covers the DSP subset and names any line it cannot convert. opx can call C++ functions. opx rates: audio, control (smoothed), init, demand — inferred when not written (Q44). |
| Math | Every module shows its math as MATLAB would: opx formulas typeset; C++ modules show *measured* math (response, fitted H(z), poles and zeros, transfer curve). |
| Plugin export | Modules and whole patches export to CLAP, VST3 and AU without JUCE. UI: generated, or a panel / the Play view; the user picks per export. Only declared or exposed values become parameters. Validators, signing and notarization, installers and a CI template come with export (Q7, Q11, Q61, Q63). |
| Hosted plugins | A `plugin` object hosts CLAP and VST3 (AU on macOS; no VST2); scanning in a separate process; opx and C++ can call plugins and presets by name; code using a third-party plugin exports with a declared dependency, boards refuse it (Q8, Q18–Q22). |
| Channels | **Atelier's model by default**: one channel layout per project (1–128 channels, or ambisonic up to 10th order = 121 channels; Q190); every object is that wide automatically; Spread per voice and per object; one colour per channel everywhere; channel chips (sum + each) and per-channel readouts on every display. **Max's control for pros**: per-object width override, `split`/`merge`/`matrix`, channel counts shown on wires. Binaural headphone mode on `out` (Q23, Q52). |
| Toolchain | C++ modules use the user's own compiler, chosen in a "Select a toolchain" quick pick that scans for compilers; missing tools are named with an install link. C++ library packages through vcpkg when installed (Q3). |
| Editor | *Changed by R282 (2026-12-08):* VS Code's editor; C++ through the clangd extension; opx intelligence through `opq lsp` in a built-in extension. |
| Debugging | *Changed by R282:* VS Code's debugger UI; `lldb-dap` for C++ modules and `opq dap` for opx on all 3 platforms; Opaque adds opx traces and wire probes, the DSP test runner, the real-time safety check, profiling views and build configurations (Q2, Q4–Q6). |
| Terminal | *Changed by R282:* VS Code's terminal (it has shell integration, command marks and clickable paths); Opaque adds `opq` that knows the open project and a command line aimed at the selected box (Q15). |
| AI | Optional. Opaque is fully usable without AI or API keys. |
| Boards | **Daisy builds both ways, chosen per export**: Electrosmith's toolchain (default, as plugdata; already installed on the dev machine) or PlatformIO with our own libDaisy package. PlatformIO also builds Bela, OWL and ESP32 (all before 1.0, Q57). Only the streaming subset runs on a board. On-board debugging via OpenOCD + gdb (Q10). |
| Message layer | A Max-style message world: typed events, hot/cold inlets, right-to-left order, a time-stamped scheduler (SuperCollider's logical time + latency), send/receive, ~30 objects (docs/research/MAX_OBJECTS.md). |
| Files | A project is a plain folder (`patches/`, `modules/`, `sounds/`, hidden `.opaque/`). Patches are text: one object per line, stable ids, fixed key order, positions apart from logic — one edit, one diff line (Q24). Sound files: read WAV, AIFF, FLAC, MP3, OGG; write WAV, AIFF, FLAC (Q50); any sample rate through a high-quality resampler (Q51). |
| Names | Opaque's own object names, with Max and Pd names as aliases in completion (Q47, R32). Max `.maxpat` and Pd `.pd` import is a one-way "Import from Max…" conversion with a report; core Max/MSP objects map, Gen, Jitter and Max for Live parts become named placeholders; Opaque never saves `.maxpat` (Q48, R23, R33). |
| Scope | Audio **and** a Jitter-type image engine (R19, replaces Q49 "audio only"). Remote control by OSC from phones/tablets, no mobile app (Q58). |
| Security | VS Code-style workspace trust: projects from elsewhere open restricted (no module builds, no code plugins, no hosted plugins) until trusted (Q29). |
| Privacy | No telemetry. Update check at start (can be turned off); crash reports opt-in with a preview (Q30, Q46). |
| Licence of output | Exported code (runtime, wrappers) is MIT: users sell their plugins and boards freely (Q45). |
| Extensions | VS Code extensions from Open VSX (R284); Opaque packages (modules, objects, patches) as git repos and optional code plugins through `opaque_plugin.h`; a package index online (Q64). |
| Compatibility | Newer Opaque always loads older files (one-step converters by node type, as Atelier); older Opaque refuses newer files with a clear message. Plugin API "experimental" until 1.0. |
| Documentation | The in-app documentation is the one true documentation (like Max), plus a website generated from it (Q64). |
| Platforms | Windows 10/11 x64 and ARM64; macOS 12+ native on Apple Silicon and Intel; Ubuntu 22.04+ with ALSA, JACK, PipeWire (Q54). GitHub builds all; hand testing on Windows; a manual macOS check before each release. |
| Headless | Everything the app does to a project is also an `opq` command (render, batch, export, test, analyze, flash) (Q53). |
| Releases | Semantic versions, 0.x until 1.0; a release per finished step; a nightly channel; a changelog from ticked boxes (Q55, Q65). |
| Performance | Benchmarks in CI, a regression fails the build: round trip ≤ 10 ms at 48 kHz / 128 samples; a 200-node patch < 30 % of one core; 256 voices in one `voices`; 60 fps with 1,000 boxes (Q33); 60 fps editing with 10,000 boxes, a large patch opens in < 2 s, zero GUI-caused dropouts, < 1 % CPU with no patch open (R47, R53). |

Made 2026-11-21 (research-level session; R-numbers refer to the questions asked that day). **Identity: study
Max 9 and Pd religiously, but Opaque is not a free Max 9.** Every proposal names what Opaque does that they
don't. Complaints behind these: [research/COMMUNITY.md](research/COMMUNITY.md).
| Topic | Decision |
|---|---|
| Pitch (R31) | *A research instrument: every sound reproducible, measurable and explainable, and anything buildable in code.* Max-style patching is the base, not the selling point. |
| Research level (R1, R59) | Measured against Max 9 core **plus** the package areas researchers use: FluCoMa (ML), MuBu/CataRT (descriptors, corpus), bach (notation), Spat (space). A CI tool counts Opaque equivalents of Max 9's 1,178 refpages through aliases and prints coverage per area; targets MSP 90 %, Max 80 %, Jitter 70 %; every skipped refpage has a one-line reason. |
| Look vs behaviour (R34) | Patching behaves like Max (keys, modes, inlet rules, inspector); the look is Opaque's own (no Max-grey boxes, no Max toolbar copy, own icons). |
| No `~` split (R35, R44) | One object per idea; the rate comes from what is wired in. Cords show rate by style (thin control, thick audio, double matrix); a rate tag on the box explains the inferred rate on hover. |
| Numbers (R12, R15) | Floats by default (no `[+ 1]` truncation); integers only on request (`@int`). Every number field takes expressions, note names and units (`440*2`, `A4`, `3k`, `-6dB`, `1/8`). |
| Data (R38) | Two stores: `matrix` for all numeric data (a sound is 1-D per channel, a spectrum 2-D, an image 2-D with planes) and `dict` for structured data. Every sound and spectrum is readable as a matrix without a copy (R22). |
| Jitter-type engine (R19–R30, R36, R37, R45) | Built in stages: matrices → GPU 2D shaders, camera, video → 3D (meshes, cameras, lights, PBR, glTF; no physics). One `matrix` type moves between CPU and GPU by itself; the wire shows where it lives and the move cost. GPU through Dawn (WebGPU; Metal, D3D12, Vulkan); opx gets a **cell** rate compiled to C++ or WGSL; raw WGSL allowed. Video files through FFmpeg (LGPL, dynamic, licence check first); cameras through the OS capture APIs. Spout and Syphon built in; NDI through the user-installed runtime. Named output windows on any monitor, fullscreen, corner-pin, mesh warp, edge blend. Frames time-stamped on the audio clock. Offline frame-exact video render with the audio (MP4/H.264, ProRes, PNG sequence). Matrix thumbnails on cord hover and an inline view box; GPU time per node in the profiler; matrices show their cell formula and live statistics. |
| Spectral (R3) | A `spectral` subpatch (frames in/out, any FFT size and overlap), like `pfft~`, in 1.0. |
| Analysis (R4) | Pitch tracking, LUFS loudness and a descriptor library (centroid, flux, MFCC, onsets) as objects. |
| ML and corpus (R7, R8) | `dataset`, kNN, a small regressor (one controller → many parameters) and novelty slicing; ONNX models too. A `corpus` object: drop a folder, pick 2 descriptors as axes, play by clicking or dragging on its map. |
| Notation (R9) | No score editor; a piano-roll / event-list view with MIDI and MusicXML export. |
| Space (R10) | Room and reverb objects have a perceptual page (presence, warmth, brilliance, room presence, envelopment) as the default and the physical page as pro control. |
| Wiring gaps (R6) | Gate/selector, signal → number, wireless audio send/receive, Hilbert pair and frequency shifter, crossover, lookahead limiter: all 1.0 objects. |
| Scripting (R5) | The command API (Q70) is public from opx, C++ and the terminal, with one reference page. |
| Sharing (R11, R49, R50) | Every patch lists the modules and versions it uses; a missing one shows name, version and source with one-click install; "Export bundle" packs everything into one file. Packages are git repos with version tags and checksums, listed in one public index repo; they ship source and build locally, prebuilt binaries optional. |
| Reproducibility (R39–R43) | Every render writes a sidecar (version, patch hash, seeds, parameters, input hashes, platform): identical samples on the same build and platform, within −120 dB across platforms. "Cite this patch" exports a Zenodo-ready archive with CITATION.cff and BibTeX. Every random source seeds from the patch seed (per-object override; dice = undoable seed change). Live control events are recorded with sample times so a live take re-renders offline identically. An experiment runner renders parameter grids in parallel into a `dataset` and a plot. |
| Debugging extras (R13, R14) | Every dropout is logged with the slowest node of that block, a timeline marker and a jump to the box. Clicking a send/receive name highlights its partners in all open patches, renames them all at once; a name without a partner gets a warning badge. |
| Patcher extras (R16, R17) | Hovering a cord highlights its whole path and ends; Tab cycles cords under the mouse; cord bends follow moved boxes. Multi-selection in the inspector shows "mixed", edits all, and has an attribute search. |
| Devices (R18, R57) | Device changes never stop the patch (short fade); settings remembered per device; fallback when a device is unplugged. Each MIDI/OSC device is opened once, whatever the number of windows. |
| Collaboration (R46) | Git (diff-friendly patches, patch diff view) and live co-editing with visible cursors, LAN first then internet; co-editing is the last stage before 1.0. |
| Accessibility (R48) | Full keyboard patching, a spoken name for every box, inlet and cord, "read the patch as text", a high-contrast theme, UI scale 50–300 %. |
| Safety and upgrades (R52, R54, R55, R56) | A new version imports the previous version's settings, paths and packages and shows what it imported. Saves write a temporary file, verify it, then replace; the last 10 versions stay in `.opaque/`. Symbols per release kept so crash reports decode (Q78). All docs, help patches and tutorials ship inside and work offline. |
| Tutorials (R24) | A research tutorial track (analyse a corpus, compare 2 filters, run a listening test, plot a spectrogram matrix) as runnable patches tested in CI. |
| Precision (R61) | Audio between objects is 64-bit (as Max); boards and plugin export use 32-bit where the target needs it; the benchmarks show the cost. |
| Tuning (R62) | Scala `.scl`/`.kbm` and MTS-ESP master and client; one tuning for every note object and hosted plugin. |
| Data formats (R63) | `matrix` and `dict` read and write CSV, JSON, SDIF, NumPy `.npy`/`.npz` and MATLAB `.mat` v5. |
| Bridge (R64) | A documented local protocol (JSON messages + `.npy` payloads over a local socket): any language reads matrices, sets parameters, triggers renders. Examples on the website, none in the repo (C++-only rule). |
| Raspberry Pi (R65) | Headless `opq` runs any patch on Raspberry Pi (Linux ARM64), deployed from the app. |
| Name resolution (R66) | Project → pinned packages → built-ins; a duplicate name is an error badge listing both paths (Max and Pd pick one silently). |
| opx graph view (R67) | Every opx module also has an editable graph view generated from the text, round-trip; the text stays the truth (gen~ can't round-trip patcher ↔ codebox). |
| Console (R68) | One console input for opx expressions, messages to named objects (`;bill 440`) and Opaque commands; history, completion, results linked to boxes. |
| Displays (R69, R70) | Oscilloscope (edge/level trigger, holdoff), XY and goniometer, spectrum (window, averaging, peak hold, log axes, cursors), spectrogram, LUFS and true-peak meters. Every display freezes and exports its data (CSV/npy) and a publication figure (SVG/PDF) through the Math figure engine. |
| Sound files (R71–R76) | Batch: name templates, folder structure kept, skip done, resume after a crash, parallel, per-file report (time, peak, LUFS, errors). BWF `bext`, iXML, cues, regions, loop points read, written and kept through every process. Streaming of any length (RF64/W64), memory-mapped. A sounds panel with thumbnails, audition and descriptor search. Spectral editing in the sample editor (select a time-frequency region; attenuate, isolate, erase, or run a module on it). TPDF dither (optional noise shaping) on every bit-depth reduction; true-peak-safe and LUFS normalise targets. |
| Time and sync (R77–R80) | One "sync source": Link, MIDI clock in/out (smoothed), MTC, LTC read/write. One main transport plus named local transports (tempo ratio or free). Tempo map with ramps and meter changes (MIDI file import). Swing and groove templates (from MIDI or extracted onsets). |
| Installations (R81, R82) | Cue list (GO, fades, OSC/MIDI triggers); wall-clock schedule with date exceptions; watchdog that restarts and resumes, with a phone status page. 30 days running: memory flat, control clock < 1 sample drift; a 24-hour accelerated soak test per release. |
| MIDI and controllers (R83–R88) | MIDI 2.0 UMP inside (32-bit values, per-note controllers, MIDI-CI discovery and Property Exchange); MIDI 1.0 converted (Max 9's docs mention no MIDI 2.0). Controller profile files (knobs, pads, names, LEDs), auto-detected, shareable as packages. Every mapping sends feedback (LEDs, motor faders, displays); takeover per mapping: pickup, scale, jump. Mappings have curve, range, invert, relative encoders (3 encodings), 14-bit CC/NRPN, layers/pages. HID, `serial` with line parsing, tablet pressure and tilt. Mappings live in the project and point to device aliases ("main keys"). |
| Plugins vs Max for Live / RNBO (R89–R94) | Opaque Link runs a whole patch inside any DAW (transport, tempo, automation, sidechain, MIDI); the patch runs in the plugin, the app is the editor; the DAW session embeds a copy linked to the project file and asks when they differ. Standard plugin APIs only (CLAP track info, remote controls, note expressions); no DAW-specific API. Exported plugins: resizable, HiDPI, accessible, preset browser, A/B, undo. Any module exports as a Max external and a Pd external (Max SDK is MIT-style; `max-sdk-base` licence still to check). No DRM; one documented hook for the developer's own licence check. |
| Editor reach (R95–R99) | Built-in Vim mode and basic Emacs keys. `opq lsp` (C++) gives any editor opx intelligence; saves from any editor hot-reload. Research notebooks: text, Math/opx cells, live patches, figures, sound players; export HTML/PDF. A `faust` object through libfaust, dynamically linked, after a licence check. The editor connects to a remote `opq` engine (encrypted), e.g. a Raspberry Pi. |
| Teaching (R100–R105) | Silent installers (MSI, pkg) and an admin policy file; never a login. Assignment templates with locked parts, tasks and patch tests. A grading view: run tests, render, diff against the template; near-copy flag off by default. Guided lessons on the same engine. A message-order stepper: matches Max 9's Illustration Mode (slow motion, messages one by one) and adds step back, values on each cord and a savable event list (R104, R140). Read-only follow mode in co-editing. |
| Docs beyond Max (R106–R111) | Every DSP page: source papers as citations, measured plots generated per build (response, THD, noise), CPU per sample, latency. A "Coming from Max / Pd" box (own words) with equivalents and differences. The build fails on any undocumented message, attribute, inlet or outlet. A **measure** tab in DSP help patches. A searchable recipe library (tags, synonyms), tested in CI. Example patches publish to the package index with a chosen licence (CC-BY, CC0, MIT). |
| Performance (R112–R117) | Independent branches run on all cores automatically with a fixed summing order (identical samples at any core count). Offline render: large blocks, all cores, target 10× real time on the 200-node benchmark. GPU only for analysis, ML, long convolution and offline render; live low-latency audio stays on the CPU. AVX2/NEON with runtime choice; SIMD and plain paths equal within −140 dB. Opt-in "can degrade" nodes lower quality on overload (logged; never offline). Reference machines: a 2022 8-core Windows laptop and an M1 MacBook Air; targets include 128 channels of 10th-order ambisonics + 256 voices at 48 kHz / 128 samples. |
| Sample rates (R118) | Guaranteed and benchmarked at 44.1, 48, 96 and **192 kHz** (also the R117 targets); higher rates allowed but not guaranteed. Files: 24-bit default write depth, 32-bit float also written. |
| Security (R119–R123) | Before trusting a project, Opaque lists everything it would run (C++, opx, shell, network objects, hosted plugins). Packages carry signed git tags; first install from a new author asks; updates show their diff. Remote engine and Opaque Link pair with a one-time code, LAN only by default, no port opens without the user. Listening objects bind to localhost by default; a network panel lists open ports; network objects off in untrusted projects. Secrets live in the OS keychain, referenced by name; export bundle and cite-this-patch check for secrets. |
| AI and ML in research (R124–R129) | A match tool: target sound + chosen parameters → CMA-ES search over descriptor distance (R4, R43), no AI model needed. "Explain this patch" is computed from the graph first; AI only adds prose. The render sidecar records AI changes (model, command). Neural audio in real time: RAVE `.ts` natively through libtorch (BSD) as an optional download on first use, ONNX Runtime as fallback and for other models. Only small models train in the patch; large ones train outside via the bridge (R64) and load as ONNX. |
| Controls and UI (R130–R133) | Every control is a full parameter (name, units, range, automation, presets, MIDI learn, plugin exposure) — no plain vs `live.*` split. `opaque::Canvas`: a C++ vector 2D API without JUCE, hot-reloaded; cell-rate GPU views for pixels. Controls are vector, any size, themable per control, redrawn at display rate (≤ 120 Hz) independent of audio. The Play view is served to phone/tablet browsers on the LAN with multi-touch (paired, off by default); Windows touchscreens get multi-touch. |
| Lists, strings (R134) | `list` and `string` value types with one regular object each, used by operation name (`list slice`, `string split`); Max's 41 `zl`/list, 36 `string.*` and 56 `array.*` names are aliases. |
| Image library (R135–R137) | Jitter's ~45 image objects (colorspace, effects, compositing, blur) ship as readable opx cell-rate modules. GPU particles, animation nodes (transform hierarchies, keyframes, paths) and 2D/3D UTF-8 text in 1.0; physics skipped with a recorded reason. Any `matrix` can be sent between Opaque instances over the paired, encrypted connection. |
| Inputs, languages (R138, R139) | Computer keyboard and mouse are controller sources in the Play view. No JS, Lua or Java: opx and C++ for logic, Faust for DSP, the bridge for everything else. |
| From Max 9's own feature list (R141–R148) | The outline shows the full patch hierarchy with search, type/rate filters and multi-select (Max 9 Patcher List View). Controls bind to parameters without cords by drag onto the inspector or "Connect to…", dotted line on hover (Param Connect). A toolbar record button writes 24-bit/32-bit float plus the sidecar (Global Record). No web browser in patches (`jweb~` skipped: size, security). Mesh operations in the 3D stage: subdivide, extrude, displace by matrix, noise, as opx cell code (Jitter Geometry). A studio set (reverb, compressor, EQ, delay, saturation, chorus) compared side by side with Max 9's ABL objects. Snippets and prototypes as text files (quick-add by name; prototypes from the inspector). One documented start-up order (children first, then parent, left to right), shown in the stepper. |
| Scheduler (R149–R152) | No Overdrive or priority settings and no `defer`: heavy work (file loads, matrix resizes, builds) runs on a worker thread automatically and returns time-stamped; the box shows "pending". A runaway loop stops only that event at a depth limit (cords highlighted, linked error), the scheduler keeps running (Max stops it, Pd stops the chain). A status-bar backlog meter and per-object dropped-event counts. "Render this wire…" on any cord renders its subgraph offline with the sidecar. |
| Presets (R153–R156) | One system replaces Max's `preset`, `pattrstorage` and snapshots: module presets and patch snapshots share storage, all morph; subpatches have their own snapshots; recalling a parent recalls its children. Morph mode per parameter (interpolate, switch at 50 %, hold); a 2D morph space across many snapshots (like Max 9 `nodes`), regressor (R7) optional. Hosted-plugin presets embed in the project by default and are also in the user library. Presets are project text, one value per line; an A/B compare lists only differing parameters. |
| Voices and packages (R158–R162) | A voice frees itself when its output stays below −90 dB for 50 ms after release or its envelope ends (override per patch) — no `thispoly~ mute/busy`. A voice strip shows every voice (note, level, CPU), opens any voice live, solos it. Stealing fades over 5 ms; option to steal release tails first. Each project pins packages in `.opaque/packages.lock`, one global download cache, no restart to load. The package index is open; packages passing our CI checks get a "checked" badge. |
| Apps, OSCQuery, copy, init (R163–R166) | A patch exports as a signed standalone app for 3 platforms, bundling everything in its lock file, with user presets saved automatically. An OSCQuery server exposes every parameter (off by default, paired). Copy gives the patch's readable text (paste rebuilds it); "Export image" gives SVG/PDF with a print theme. Edits start only the edited object; "Reinitialize" re-runs the start-up order (no "edits trigger loadbang" setting). |
| Patch habits (R167–R171) | Send/receive and other names are local to their patch by default; `@global` and `@parent` widen them (no `#0`/`$0` needed). Editing a module used in many places asks once: "all N uses" or "only this one" (a marked local copy). Modules declare named arguments with defaults and units, shown in completion and the inspector; `$1`/`#1` accepted as aliases. The console folds repeated lines with a count, rate-limits `print` per object (overflow counted), filters by object, patch and level. Encapsulate and de-encapsulate keep message order exactly; a test checks every example patch before and after. |
| Reaching other systems (R172–R176) | Built-in `http`, `websocket` (client and server) and `mqtt` objects under the network rules (R122). Art-Net and sACN send/receive and USB-DMX, light channels mappable like parameters. Export to FMOD, Wwise and Unity native audio plugins after step 7, each SDK licence checked first. The patch file format is published as a versioned MIT specification; headless `opq` stays free forever. The timeline exports as DAWproject (and Reaper RPP) with rendered stems and automation. |
| Research tools (R177–R181) | Hosts Vamp analysis plugins; results become annotations or matrices. Sounds carry annotation layers (instants, regions, labels) edited on waveform and spectrogram, CSV / Audacity labels / Sonic Visualiser import and export, readable by patches. Speech analysis: formants, pitch, jitter/shimmer, HNR; Praat TextGrid read and write. Impulse-response measurement by exponential sine sweep (multichannel, averaged, deconvolved) with ISO 3382 measures (RT60, EDT, C50, C80, D50). Math statistics on datasets: mean and confidence intervals, t-test, ANOVA, regression, MUSHRA analysis. |
| Synthesis (R182–R186) | Sinusoidal modelling: partial tracking with a noise residual, partials editable as a `matrix`, oscillator-bank resynthesis, SDIF 1TRC export. Physical modelling: modal resonator banks (designed, or extracted from a recording), waveguide strings and tubes, a small mass-interaction set. Every oscillator's measured aliasing on its reference page, plus an "ideal" oversampled mode (aliasing < −120 dB). Wavetable oscillator building anti-aliased tables from any sound or matrix, reading common wavetable WAVs; FM/PM operators with feedback for DX-style algorithms. A filter designer: Butterworth, Chebyshev, elliptic IIR; window and Parks–McClellan FIR; ZDF ladder and SVF; draw a target response; export coefficients as C++ or CSV. |
| From the recurring complaints (R187–R190) | No size limits in opx or C++ modules (a 10,000-line opx test); any real limit gives a named error. File references resolve project folder first, then the patch's folder; a missing file shows every place searched and a "Locate…" that fixes all references. Per-monitor DPI on Windows, tested at 100/150/200 %. Embedded cards and panels have anchor, stretch and minimum-size rules in the inspector, no scripting. |
| Discoverability (R191–R195) | An action menu on every box (Max 9's green arrow): attributes (adds an attached attribute row), messages (adds a message box), files, prototype, transform, inspector, help, reference, plus Analyze, Render this wire, Show math. Undoable transforms: replace keeping cords, extract to module file, inline module, split by channel, promote to patch parameter. One search over objects (and aliases), docs, recipes, examples, project files, settings, commands and the package index; offline first. Every error has a stable code (`OPQ-E1234`) with a cause-and-fix page, linked from the console. Loose patches open without a project; "Make project" collects dependencies into a folder and rewrites paths. |
| From Pd (R196–R200) | A score canvas: data records draw as shapes edited by mouse, readable as `dict`/`matrix`, played by a sequencer (Pd's data structures). Subpatches can be suspended (no CPU, separate from bypass) and have their own block size down to 1 sample for patch-level single-sample feedback (Pd's `block~`/`switch~`); the ≥ 1-block feedback rule stays the default. Palettes are snippet folders shown as drag-in tabs, user-addable. Any 1-D/2-D matrix view is drawable (pencil, line, smooth), undoable. A `pd` object runs Pd vanilla patches unchanged through libpd (BSD); one-way import stays. |
| From Pd, part 2 (R201–R205) | Every module instance saves its non-parameter state (buffers, sequences): small inline, large as project files (Pd's `savestate`). One text format for timed events (time + message per line) serves the cue list, score canvas export and recorded live takes. One `file` object: list, glob, info, paths, folder watching; writes outside the project need trust. FUDI spoken next to OSC, to work with running Pd and plugdata. "Why did this fire?" on any box shows its last event's path back to the source (Pd's `trace`). |
| Multichannel (R206–R211) | Any cord opens a channel-map grid: reorder and group channels by dragging (replaces Max's `mc.interleave~`/`mc.deinterleave~` chains); mismatched counts show a warning on the cord, never a hidden mix. Signal-to-number outputs one `list` with a value per channel (R134); `@each` sends one message per channel with its index. Every parameter has a **distribute** setting over voices and channels: linear, random (seeded, R41), exponential, harmonic series, or from a list/matrix, shown as a small curve next to the parameter (Max's `deviate`/`spread`/`applyvalues`; named "distribute" so it doesn't clash with Spread). Several wires into one inlet **sum**, as in Max and Pd; normalising is an option on the inlet (R211; the engine still defaults to normalise and must change). Channel counts change while playing (R207), unlike Max, which waits for an audio restart because it builds its audio chain once: a count change is a patch rebuild on the message thread (all allocation there), handed to the audio thread at a block boundary and crossfaded over 20 ms; a newer change replaces one not yet played. Proven by tests in test_live.cpp (1,000 changes 2–64 channels, and 500 from another thread): output exact, no allocation on the audio thread, clean under AddressSanitizer; the fade costs ~1.7× a block. To fix: `audio-in`'s channel count is not in the patch signature, so changing it live is ignored. Q210 was not used. |
| Multichannel, part 2 (R212–R216) | Wires of different widths into one inlet add like Max: the narrower wire goes into the first channels only (mono into channel 1; Pd refuses with an error), with a warning badge on the inlet; spreading is explicit through the channel map (R206). Offline `mix` and the engine change too ("mono spread to the widest" goes). Different code per channel = split through the channel map into separate objects (no `mc.gen~ @values` file list). Mixdown/pan use a named `shape` (circle, line) and positions from the speaker layout; numbers take units (`0.25`, `ch 2`, `90°`); equal-power as Max, tested against Max's documented positions. Hovering any cord probes it per channel (values, scope, spectrum via arrow keys): a tap is created for that cord only, built off the audio thread and removed on leave (per-channel taps on every cord would cost ~8 MB per node at 64 channels). One `gain` object opens from one slider into per-channel sliders; Alt-drag draws across, Shift-drag scales all (Max's `mc.multigain~` gestures). |
| Patch as code (user, 2026-11-22) | A whole patch, objects and cords, can be written as pure code; the node view and the code view switch both ways at any time (extends R67 from modules to patches). Users may also code modules and connect them by hand as in Max. Every feature needs a code form. **A code-only workflow, like VS Code with no patch view, is first-class**: a patch written only as code must open in the node view and work. |
| Patch code (R217–R221) | The patch file *is* the patch code (readable opx: objects, cords, parameters); no second export format; `.othread` JSON gets a converter, proven by the old-file corpus (Q72). Box positions live in one section at the end of the file, folded in the code view; boxes written in code are placed next to what they connect to; "Tidy" is one undoable command. Fan-out order is explicit and stored in code order, shown as numbers on fanned cords; moving boxes never changes results; `.maxpat` import converts Max's right-to-left position order once (Max 9 guide, Illustration Mode). Code that makes many boxes (a `for` loop) shows as a group "made by line N"; editing the group edits the loop's numbers; "Unroll" makes plain boxes. Saving or a 0.5 s typing pause applies the change: only changed objects rebuild (`setGraph`), code with errors keeps the last valid patch playing with the error on its line. Proof: every example patch round-trips code → nodes → code with identical output and file; moving boxes leaves output unchanged. |
| Extensions like Cursor (R222–R225, user 2026-11-22) | *Changed by R282 (2026-12-08): Opaque is itself the fork; stage B and "patches get no web browser" are dropped.* Goal: VS Code extensions work in Opaque at least as well as in Cursor. Cursor manages it by *being* VS Code (a fork) with Open VSX as its registry, so Opaque runs the real open-source VS Code too, never a re-implementation (Eclipse Theia shows that path takes years and chases a monthly-changing API). Two stages (detail in Step 5.b): **A**, an Opaque extension for VS Code / Cursor / VSCodium; **B**, the open-source VS Code embedded as Opaque's code view. Rule changes accepted for this: the extension is TypeScript in a **separate repo** (this repo stays C++); Opaque ships Node.js and a web view for the code view only (patches still get no web browser, R143); the VS Code version is pinned and updated on our schedule. |
| Business model (user, 2026-11-22) | **"Opaque by Trivune"**, from studying REAPER and VCV Rack. The main app is free forever. **Opaque Pro** (like VCV Rack Pro) is paid: Opaque Link (patches inside a DAW) plus Trivune's premium module packs (spatial, spectral, ML). Pricing as REAPER: no copy protection (R94), a low price for individuals and education, a higher one for companies, updates for 2 major versions. Third-party paid packages sell through Opaque's package index with a revenue share (like the VCV Library / VCV+). Public on GitHub under the Trivune name: the module SDK and export runtime (MIT), the patch format spec, the VS Code extension, the examples (REAPER's SWS/ReaPack effect). "Cite this patch" (R40) credits "Opaque (Trivune)" in papers. **Open-core option at 1.0:** decide then whether to open the core under GPLv3 with VCV-style exceptions (Trivune owns all code, so it can still sell closed Pro and modules and license other developers); outside contributors would sign a contributor agreement. Unchanged: headless `opq` and the export runtime free, patch format MIT, users' exports theirs. Payments and tax handling before release. |
| Licence (user, 2026-11-22) | **Opaque stays closed freeware until the open-core decision at 1.0.** No GPL or AGPL code from others ever enters it, so Trivune owns all of it and keeps the open-core option (SuperCollider, plugdata: read the source in `Inspiration/` for ideas only, write our own). Permissive code (MIT, BSD, Apache, zlib, Boost; e.g. Pd vanilla and libpd, openvscode-server, Node.js) may be used, each listed in THIRD_PARTY_NOTICES.md; LGPL only as a separate, dynamically loaded library. JUCE stays under its own licence, not the AGPLv3 option. |
| Abstractions (R226–R230) | Inlets and outlets have a stored index shown on the box; moving them never reorders (Max and Pd order by x-position, so moving an `inlet` silently rewires every parent); "Renumber" is one undoable command that updates cords in all parents; inlet names show on hover. Inline UI (Max `bpatcher`, Pd graph-on-parent): every module and abstraction has one panel layout, shown inline at its own size (no `offset` scrolling, no argument limit), the same panel in the inspector card and the Play view; embedding is the R168 local copy. A missing abstraction stays as a red box with all cords and arguments; "Find…" searches the disk and rewrites the path for all uses; saving never drops anything (Pd loses the cords; Max 9 lost Max 8 search paths). Files changed outside Opaque (VS Code, git pull) are watched: every instance reloads through the live rebuild (R207) keeping its state (R201) and the cords whose inlets remain; cords to removed inlets stay red until fixed. Running patches change only through the command API (R5): undoable, visible in the code view, same rebuild path; generated boxes carry a "made by script" mark (Max `thispatcher` scripting and Pd dynamic patching are not undoable). |
| Undo and recovery (R231–R235) | The undo history (last 500 steps per patch) is saved in `.opaque/` beside the autosave, so undo works after reopening or a crash (Max 9 and Pd lose it); "Clear history" is one command. One history per file across code view and node view (R217); typing groups per pause and every step stores cursor/selection (VS Code's model; Max's codebox has a separate undo). Value changes in a locked patch or the Play view go to a separate value history (last 10 minutes, drawn per parameter), recallable or saved as a snapshot (R153); edit undo stays clean (Max and Pd don't undo locked-mode values at all). A crashing module: the crash handler writes a recovery file naming the running module; on restart Opaque offers to reopen with it bypassed and badged, audio off, safety limiter on (Max 9 and plugdata crash outright, COMMUNITY.md); hosted plugins may run out of process per plugin, not by default. Audio watchdog: a module taking over 4 blocks is faded out and bypassed with a time badge, a spare audio callback thread takes over (the stuck thread is lost until restart); a message-thread hang of 5 s writes a recovery file first. Test: an endless-loop module goes silent within 100 ms, the UI responds, the patch is saved. |
| Large patches (R236–R240) | Navigation: an overview map in a corner (shown by itself, R270), "Go to box" (Ctrl+Shift+O or `@` in Ctrl+P, R269) fuzzy over box names, comments and send names, back/forward (Alt+←/→ with nothing selected, mouse buttons; R271) across subpatches, a breadcrumb bar (Max opens each subpatch in its own window with no overview; plugdata uses tabs). Zooming out shows less detail, not smaller text: below 50 % boxes show their name only, below 25 % subpatches and groups become labelled blocks, meters and scopes stay visible, cords fade except the selected box's (Max and Pd scale everything evenly). Selecting a box highlights its cords to their ends; an off-screen end shows an edge arrow that jumps there; "Make wireless" turns a cord into a named send/receive pair (R6) in one undoable step, message order unchanged. Everything drawn as vectors, per-monitor DPI, redrawn sharp when moved between monitors; UI scale and canvas zoom are separate (Max 9 zoom crash, plugdata HiDPI #2279). Tests: screenshots at 100/125/150/175/200/300 % against references; 10,000 random zoom and resize steps while editing without a crash. Find: Ctrl+F in the patch, Ctrl+Shift+F across the project, over box text, arguments, messages, comments and send names, with regex; "Replace all" with a preview, one undoable step; same results in code and node view (Max's Find covers one patch, no replace). |
| Audio devices (R241–R245, restart rule by the user 2026-11-22) | Changing device, driver, sample rate or buffer size **restarts audio**, as in Max 9 and Pd: 20 ms fade-out, rebuild at the new settings, fade-in; buffers, sequences and parameter values kept; the message scheduler keeps running; under 1 s; the status bar shows "Restarting audio". Live channel-count changes (R207) stay live: they are patch changes, not device changes. An unplugged device switches to a silent "no device" mode on its own clock (messages and timeline keep running), a banner names it, and audio restarts on it automatically when it returns; one click switches to the system default. Drivers: Windows ASIO and WASAPI (shared, the default, and exclusive), no DirectSound/MME; macOS CoreAudio; Linux ALSA, JACK, PipeWire; all settings in one popover (Max spreads them over Audio Status, MIDI Setup, Preferences); separate input and output devices allowed with a clock-drift warning. A patch may declare `@samplerate 96000`: a mismatch shows "Switch device to 96 kHz" (a restart), never hidden resampling; offline renders use the declared rate. Audio off closes the device (Max 9 causes system-wide dropouts with DSP off, COMMUNITY.md #3); the dropout log (R13) names the cause, "device" (driver underrun) or "engine" (slow block, slowest node). Test: audio off, another app plays 10 minutes with zero dropouts, Opaque under 1 % CPU. |
| Smoothing and clicks (R246–R250) | Any parameter takes a ramp in the message: `freq 880 ramp 200` (ms, sample-accurate from the event time), curves (`ramp 200 log`) and chains as `line~` (`freq ramp 880 200 440 500`); a ramp replaces the default 20 ms smoothing for that event; a `line` object stays for patching and Max imports (Max needs `line~`, Pd `vline~`). Discrete changes (filter type, wave shape, FFT size) switch at once, as Max 9 does: no crossfade, so no doubled CPU (user, 2026-11-22). Parameters fed by a signal cord are never smoothed. Sample players fade 2 ms on start, stop and seek and crossfade loops over 10 ms by default; `@fade 0` is sample-exact with an "exact" badge (Max's `play~` has `loopinterp`, 50 ms, off by default). Audio on/off fades 20 ms as the restart (R241); box mute and solo fade 5 ms (Max and Pd cut DSP off instantly). Wire probes (Step 9) get a click detector: a sample jump above −40 dB the recent signal does not predict, marked on the timeline with the message that caused it ("freq 880 at 12.341 s, no ramp"). Test: 100 planted clicks found, 0 false alarms in a clean 10-minute session. |
| Patches in git (R251–R255) | **Version control is plain git, exactly as for code in VS Code** (user, 2026-11-22): any git client, the command line or VS Code works on an Opaque project with no Opaque-specific setup, and the patch format must diff and merge cleanly with git's normal line merge by itself. New boxes get random 8-character ids, or the user's name for the box (`osc1`, R217), so two branches never take the same id (Max numbers `obj-12`, `obj-13`; Pd cords use file positions). `opq merge` is an optional merge driver that merges by box id and never lets positions conflict (if both sides moved a box, yours wins); nothing requires it. A patch with standard conflict markers still opens: each conflicted box shows both versions, one click keeps one; the code view shows the usual markers; saving is blocked until none are left (Max can't open a `.maxpat` with markers). The patch diff view colours added, removed and changed boxes ("before → after"), plays old and new live with an A/B crossfade, and "Does it sound different?" renders both with the same seeds (R39) and shows the difference level (≤ −120 dB = same sound). New projects get a `.gitignore` for `.opaque/` (autosave, undo history R231, caches, saved versions); project settings live in a committed file. No Git LFS by default; the Git tab offers it when a sound file over 10 MB is added. |
| Numerical safety (R256–R260) | Flush-to-zero in every audio, parallel worker and offline render thread, on x86 and ARM; exported plugins set it in their callback and restore the host's mode after (Max sets it since Max 6, `gen~` keeps `fixdenorm`). Test: a decaying feedback loop keeps CPU per block flat on each platform. Every object with feedback state checks it once per block: on NaN/Inf it resets, outputs silence for that block and badges the box with a count and the cause ("NaN at 3.2 s: coefficient 1.7 made the filter unstable"); NaN never reaches the device (the output stage writes 0); `clear` stays as the shared reset (Q69) (a blown-up Max `biquad~` stays silent until `clear`). Designed filters (low-pass, state-variable, …) limit settings to the stable range; the raw `biquad` takes any coefficients and R257 catches a blow-up. The engine builds without fast-math with fixed floating-point rules (`/fp:precise`, `-ffp-contract=off`); CI renders the reference patches on Windows, macOS and Linux and compares at −120 dB (R39); a user C++ module may use fast-math and gets a "not reproducible across platforms" badge. Time counters are 64-bit integer samples, never float seconds; oscillator phase is double, wrapped every sample. Test: an accelerated 30-day run keeps oscillator frequency error under 0.001 cents (with R81). |
| Keyboard shortcuts (R261–R268) | Conflicts: VS Code wins Ctrl+P (Quick Open), Ctrl+Shift+P (palette), Ctrl+B (sidebar, holds the file browser) and Ctrl+K (chord prefix) everywhere; Max's Print and Hide on Lock keep their menus without a shortcut, Add to Presentation becomes Ctrl+Alt+Shift+P; every other Max 9 shortcut stays. When-clauses split the rest: canvas focus uses Max's meanings (Ctrl+D duplicate), code-editor focus uses VS Code's defaults (Ctrl+D next match, Ctrl+/ comment, Alt+Up/Down move line, F12, Ctrl+Space). Unlocked canvas: Max's N M B T I F C and Pd's Ctrl+1–5, Ctrl+Shift+B/T both bound, the object placed at the mouse pointer. Locked patch and Play view: plain keys go to the patch's `key`/`keyup` objects; modifier shortcuts and Ctrl+. still work. Ctrl+. stops all sound everywhere (20 ms fade, audio off) and cannot be rebound; Ctrl+/ turns audio on with canvas focus (Pd's keys; Max 9 has no audio shortcut). The keymap stores "mod" = Ctrl on Windows/Linux, Cmd on Mac; Alt = Option. Shortcuts show in menus, tooltips and the palette; Settings ▸ Keymap searches by name or key, records a pressed key, warns on two commands sharing a key under overlapping when-clauses, resets per row; Help ▸ Keyboard Shortcuts opens it (Max's List Key Commands, plugdata's editable shortcuts). Overrides live in one user-level `keymap.json`; projects cannot change shortcuts; no presets, no VS Code import. Keyboard-only patching: Alt+arrows move the selection (Max's Patching Mechanics), Enter edits the box, "Connect…" lists outlet → inlet pairs from the selection with fuzzy search. Test: a 3-object patch built and connected with the keyboard only. |
| Shortcut conflicts (R269–R274) | Ctrl+P is one Quick Open: with canvas focus it lists the patch's boxes first, then files; `@` lists boxes only; Ctrl+Shift+O opens it in box mode (VS Code's symbol search; Max 9 and plugdata have no "go to box"). M stays the message box (Max); the overview map shows by itself when the patch is over 2× the window, toggled from View and a status-bar button, no default key. Alt+arrows move the selection when a box is selected (Max); with nothing selected Alt+←/→ go back/forward (VS Code); Esc clears the selection; mouse back/forward buttons always navigate. R randomizes the control under the mouse in edit mode only; Alt+R in every mode (plain keys go to the patch when locked, R264). Ctrl+drag in edit mode operates a control normally (Max's Ctrl-to-operate); elastic Ctrl+drag works when locked and in the Play view. Help: Alt+click in edit mode (Max; off when locked because objects use Alt+click), Help in the right-click menu in every mode (plugdata), F1 for the selected box or the word at the code cursor; F1 no longer opens the palette. |
| Windows and layout (R275–R281) | One main window with tabs and editor groups (plugdata, VS Code); any tab drags out into its own window on any monitor (VS Code); Opaque never opens a window by itself (Max 9 opens one window per patch and subpatch). Opening a subpatch (Max's gesture) shows it in the same tab with the breadcrumb (R236); middle-click or "Open in New Tab" opens a tab (Max opens a window, plugdata a tab). New View (Max 9) splits the editor group onto the same patch: own zoom, scroll and node/code view per pane, edits shown in both at once, one undo (R217). "Play view in New Window" opens it locked; F11 full screen on any monitor; Esc never leaves full screen (stage safety); F11 or Ctrl+Alt+E leaves; keys go to the patch (R264). Sidebars, bottom panel and inspector stay in the main window (Max 9 gives each patch window its own sidebar); the inspector follows the focused window's selection; a dragged-out window shows the editor and its toolbar only. Layout restored per project from `.opaque/`; built-in layouts Edit, Code, Perform plus "Save Layout As…" in user settings, switched from View ▸ Layout or the top bar (Max 9 and plugdata have none). A window saved on a missing monitor opens on the main display by itself; Window keeps Max's "Move All Windows to Main Display". |
| Channels (R157) | Each object has one setting, "one per channel" (default) or "one for all channels", shown as a badge; no `mc.`/`mcs.` names. |

Made 2026-12-08 (direction: **we fork VS Code and build on top of it**; R282–R288). Where these contradict an
older decision, these win. Rows changed in place: Stack, Design base, Audience, Editor, Debugging, Terminal,
Extensions. Also replaced: the native editor (Step 5), our own terminal (Step 6), Stage B of Step 5.b, and R143
(patches now open in a web view). The work starts with Step F.
| Topic | Decision |
|---|---|
| Product (R282) | Opaque is a fork of Code - OSS (MIT), as Cursor, Windsurf and Positron are. Max-style patching and live audio and video are added inside it. VS Code's editor, Git, terminal, debugger UI, settings and keymap are used as they are. |
| Audience (R283) | The primary user is a developer who codes audio and video modularly: a box is a module source file. Sound designers, composers and researchers get packages of modules, not the default UI. |
| Small fork diff (R284) | VS Code's own source changes only for: product name and icons (`product.json`), Open VSX as the extension gallery, no Microsoft telemetry, the bundled engine, default layout and start screen, and Max-style top menus. Everything else lives in built-in extensions (`extensions/opaque-*`). The fork tracks a VS Code release tag (first: 1.149.0) and merges each new release. |
| Engine (R285) | The engine stays C++ in this repo, without JUCE. The fork starts it as its own process and talks to it over a local pipe, like a language server; a crashing module never takes the editor down. Real-time audio stays native. |
| Patch canvas (R286) | Patch files open in a custom editor (a web view). Double-click on a box opens its source in a normal tab; saving a module rebuilds it and swaps it in live with its state kept. Hovering a cord shows its data (scope, picture, numbers). |
| Video (R287) | The engine draws video into native output windows; the web view shows thumbnails and previews only (full-rate 1080p frames are too heavy for a web view). |
| Repos (R288) | The fork is a separate TypeScript repo; this repo stays C++. The JUCE app in `app/src` is frozen: it keeps building, gets no new features, and retires once the fork does what it does. |

## Quality and longevity (decided 2026-11-20: on par with Max, maintainable for 10+ years)
**Code quality goal:** efficient, human-readable code on par with Max's — clear names, short functions, a
one-line comment on every non-obvious part saying *why*, no duplication, no dead code.
| Rule | What it means |
|---|---|
| Dogfooding (Q68) | Built-ins are written against the same public module SDK as users and plugins; existing processes move to it family by family. |
| Object conventions (Q69) | Hot left inlet; arguments = attributes (`@freq 440`); `reset`/`clear`/`set` mean the same everywhere; uniform bypass; declared multichannel behaviour; help patch + reference page. A lint test fails the build on any violation. |
| One document, commands only (Q70) | The document is the single source of truth; every change (mouse, keys, API, agent, script) is a named command through one path — undo, API, macros, tests for free. |
| Layers (Q71) | `engine` (no JUCE) ← `document` ← `app`; OS code only in `platform/<os>/`; CI fails on an upward include. |
| Old-file corpus (Q72) | `tests/corpus/` keeps sample files of every format version; every release opens and renders them identically. |
| Fuzzing (Q73) | Patch parser, opx compiler, state loaders and file readers fuzzed nightly. |
| Real-time rules (Q74) | The real-time checker runs on every built-in in CI; allocation, locks or file I/O on the audio thread fail the build. |
| Live = offline (Q75) | Every object, including user modules, is tested to sound the same live and offline. |
| Dependencies (Q76) | Pinned, licence-checked, an owner note and an exit plan each; JUCE upgraded yearly; no dependency for a few hundred lines of our own. |
| ADRs + glossary (Q77) | `docs/adr/` records each significant decision (why, what was rejected); `GLOSSARY.md` gives one name per concept. |
| Symbols (Q78) | Every release's `.pdb`/`.dSYM` archived privately so any crash report decodes. |
| Bug reports (Q79) | "Report a bug" packages patch, module sources, log, version, system info into a zip after showing its content. |
| Complexity budget (Q80) | Files > 800 lines and functions > 80 lines flagged; ponytail audit after every step; jscpd duplicate report. |
| Deprecation (Q81) | Nothing removed silently: deprecated with a replacement, working for ≥ 2 major versions; old patches still open. |
| Errors (Q82) | No exceptions on the audio thread; user-readable error values naming the object and the fix; shown in the console (linked) and as a badge on the box. |
| Releases (Q83) | Reproducible builds from a tag; signed releases; a verifying updater; the 8 scenarios run headless on 3 platforms before publishing. |
| AI workers (Q84) | Every worker change passes the full CI (tests, lint, real-time, layers, corpus); changes to tests need an explicit review line. |
| Max quality bar (Q85) | An object is done only after a side-by-side comparison with its Max/Atelier counterpart: same musical result, inspector and help at least as good, differences documented. |

## Rules for the work
- **Finish, check, continue:** at most 2 steps in progress at once.
- **Done means:**
  1. tests and benchmarks pass in CI on Windows, macOS and Linux;
  2. the parts of the 8 scenarios the step touches work by hand on Windows;
  3. a duplication audit ran and its merges are done;
  4. the boxes here are ticked; the step ships as a 0.x release.
- **Reuse before writing:** every worker task says "Before writing a helper, search the codebase for one (grep
  the names you would use); reuse it. List in your report what you reused and anything new you had to add."
- From step 3 on, every new object ships with its reference page and example patch.
- The interface never runs on the audio thread; the canvas draws only what is visible (Q15).

## The 8 scenarios (the check for 1.0)
1. **Developer:** write a C++ filter, hear it while editing, export it as VST3 and CLAP, load it in a DAW.
2. **Sound designer:** build an installation chain from ready modules, save it, reopen it.
3. **Composer:** compose an 8-speaker piece on headphones (binaural), then switch the layout to a
   16-speaker dome and play it unchanged, with calibration loaded (Q189).
4. **Mathematician:** open a filter and read its formula, frequency response and pole-zero plot.
5. **Board:** an oscillator → filter → delay patch flashes to a Daisy Seed and plays, exported from each of
   the 3 platforms.
6. **Researcher:** render a patch twice from its reproducibility record and get identical samples; run a
   batch over 20 files (Q56).
7. **Max user:** import a Max patch with 15 audio objects, play it, edit it with the inspector (Q56).
8. **Audio-visual artist:** a patch drives a GPU scene from a sound's spectrum matrix, plays it fullscreen on a
   second monitor, then renders 60 s offline to MP4 frame-exact with its audio; a re-render gives the same
   samples and frames (R19, R22, R30).

## Order
### Step F: fork VS Code and build on top of it (first; R282–R288)
Each box is one or two worker tasks; each check is run by Claude, not taken from the worker's report.
- [ ] Prerequisites on the dev machine: Node.js 24.22.3 (VS Code 1.149.0 pins it) and Visual Studio's "MSVC
      Spectre-mitigated libs" (x64) in Build Tools 18. *Check:* `node --version`; the libs folder exists.
- [ ] Repo `opaque-code` (working name, beside this repo): Code - OSS at tag 1.149.0, remote `upstream` =
      microsoft/vscode. *Check:* the development build starts.
- [ ] Identity in `product.json` and icons only: name Opaque, its own data folder, Open VSX as the gallery, no
      Microsoft telemetry. *Check:* the window says Opaque and installs an extension from Open VSX.
- [ ] `OPAQUE_CHANGES.md` in the fork lists every change outside `extensions/opaque-*` (R284). *Check:* a
      `git diff upstream-tag --stat` outside `extensions/` shows only listed files.
- [ ] `opq serve` in this repo: the engine as its own process; one JSON message per line on stdin/stdout (load
      patch, audio on/off, set parameter, level and scope taps, errors); audio devices through JUCE inside the
      executable only. *Check:* a Catch2 test drives `opq serve` and reads levels back.
- [ ] C++ module building moves from `app/src/CppBuilder` into the engine or CLI, so `opq serve` builds and
      swaps modules itself. *Check:* the existing module build tests pass through `opq`.
- [ ] Built-in extension `extensions/opaque-patch`: patch files open as a canvas (custom editor, web view); it
      starts `opq serve`; audio on/off in the status bar. *Check:* a sine patch plays; a knob change is heard
      within 20 ms.
- [ ] A box is a code file: double-click opens its source in a tab; saving rebuilds it and swaps it in live
      with its state kept (R286). *Check:* edit a gain module while playing; the change is heard in under 1 s
      without a dropout.
- [ ] Cord probes: hovering a cord shows its scope or numbers (at least 30 frames/s, measured).
- [ ] Upstream merge routine: merge the next VS Code release; *check:* the merge plus the smoke test above
      take under 1 day.
- [ ] Windows release build of the fork with `opq` bundled; macOS and Linux through CI.
- After Step F, Steps 3, 4, 8, 9 and 12 are built as built-in extensions in the fork; their behaviour stays
  Max 9 / plugdata.

### Step 0.b: clean up
*R288 (2026-12-08): items that only concern the frozen JUCE app (`app/src`) are dropped; engine items stay.*
- [ ] The user commits the current work as "WIP: multi-file C++ modules". [x] Deleted `build_tests.bat`,
      `debug_export.obj` and `build2/` from the repo root.
- [x] Merge ROADMAP.md and PLAN.md into this file.
- [ ] Math library helpers repeated per file (`one`, `two`, `sizeArgs`, transpose, element-wise loops): one
      shared internal header.
- [ ] Three FFTs (`dsp::RealFft`, Opaque Math's own, the DSP kit's): one tested implementation in the engine;
      the others call it. The DSP kit may keep a small copy generated from the same source.
- [ ] Figure drawing (axes, ticks, labels) repeated in `Figure.cpp`, `MathFigure.cpp`, `PreviewPanel`,
      `LiveFigures` and the SVG export: one shared axis and tick layout.
- [ ] Parameter controls: the Inspector's ParamSlider row and the Modules view's ModuleSlider become one
      parameter-row component.
- [ ] Module measurement (impulse, settings parsing, runner setup) in MainComponent: one engine function
      (step 8's analyzer needs it).
- [ ] CI runs all 3 platforms on every push to main (today a push runs Ubuntu only).

### Step 0.a: audit the whole repo
- [ ] `/ponytail-audit` over app/ and engine/; a duplicate-code report (jscpd, run from the scratchpad).
- [ ] Fix the findings in small worker tasks, each approved first: efficiency, dead code, readability.
- [ ] Make the code efficient and human-readable (on par with Max; see "Quality and longevity"): clear names, short functions, and a one-line comment on every non-obvious
      part explaining why it is done that way (ponytail rule: explain the why the code cannot show).

### Step 1: finish the C++ module work
- [ ] C++ modules with several files and libraries (`build.txt`: include, define, libdir, lib, runtime,
      flags); DLLs next to a module are found at load.
- [ ] `opaque/dsp_kit.h`: header-only DSP blocks (biquad, one-pole, PolyBLEP oscillators, delay line,
      smoother, ADSR, envelope follower, FFT, dB/MIDI helpers), shipped to every C++ build.
- [ ] Optional JUCE: `use: juce_dsp` in build.txt, JUCE compiled once into a cache, `opaque/juce_bridge.h`.
- [ ] A missing compiler is reported with the install link for the platform.
- [ ] "Select a toolchain": a quick pick that scans for compilers (vswhere for Visual Studio, clang, gcc).
- [ ] **New module** wizard: C++ or opx; effect, generator or analyzer; creates the source, a test, a help
      patch and a reference page, filled in (Q1).

### Step 2: research (no code) — done 2026-11-20
- [x] Max 9 (inspector, patching, docs, all objects, architecture by decompiling), plugdata, SuperCollider,
      Atelier, Warp, VS Code, Obsidian, SoundThread, CDP, Soundshaper; community complaints and wishes →
      docs/research/ (index in its README.md).
- Not checked by hand yet: a PlatformIO Daisy build end to end (first box of step 13).

### Step 3: the patching and audio model (Max + Atelier)
*R282 (2026-12-08): the canvas and its UI are built in the fork's `extensions/opaque-patch`; the engine side
stays in this repo.*
- [ ] Audio on/off is one global switch (toolbar, status bar, the `out` object, Space); edits crossfade in.
- [ ] Edit / locked mode (Ctrl+E); **Play view** (Ctrl+Alt+E) = Max's presentation + Atelier's Modules view:
      module cards (display, sliders, presets 1–8, dice) and free panels (Q38).
- [ ] `out` (device: channels 1–128, volume, mute, meter, audio switch), `record` (files), `in`, `play`; the
      Output node splits on load; Render to file is an explicit command.
- [ ] **Message layer**: typed events (number, list, symbol, bang); hot left inlet, cold others; right-to-left
      outlet order; a time-stamped scheduler (logical time + latency) delivering events sample-accurately
      into the audio engine; send/receive by name.
- [ ] Message rules (Q86–Q97): depth-first; fan-out in explicit stored order (R219; Max sorts right to left by box
      position, Pd by connection order), numbered on fanned cords, with a warning icon suggesting `trigger`; **sample-accurate by default** (time-stamped events applied inside the audio
      block; UI events on a low-priority queue); **one number type** (64-bit float; `@int 1` for integer
      inputs/display; Max imports keep their int behaviour); selector messages declared per object (inspector,
      help, completion; unknown selectors name the valid ones); message box `$1`–`$9`, commas, `; receiver`,
      `set`; loops stopped at depth 10,000 with the loop's cords highlighted, audio keeps running; UI floods
      coalesced to the latest value (MIDI notes kept); every parameter inlet takes a message or a signal;
      named storage `dict`, `string`, `array`; time in ms, samples, Hz, ticks, bars.beats.units and note values
      on one transport (Link-synced); presets 1–8 per module plus named patch **snapshots** with morph
      (pattrstorage without setup; locked parameters skipped).
- [ ] Core object behaviour (Q98–Q110): `out` = dac~ + ezdac~ + gain~ (layout channels, `@map` remap,
      volume, mute, audio switch, per-channel meters, safety limiter on by default, binaural; several sum);
      `record` (16/24/32f, dither on for 16/24, 5 ms fades, auto-numbered names, live / during render / loop,
      reproducibility record); timing objects share interval/quantize/autostart in any unit, transport-aware,
      sample-accurate; `line` = line + line~ + curve~ (pairs, `@grain`, `@curve`, pause/resume/stop);
      `voices` (`@voices`, `@steal oldest|quietest|none`, MIDI/MPE, `target`, `@resample`, `@parallel`,
      finished voices idle, per-voice Spread); `trigger`/`t` with explicit types; one-line descriptions for
      every inlet/outlet (lint-checked); positional arguments and `@attr` both, box text kept in sync with the
      inspector; files store only non-default values; uniform bypass (latency-compensated, 20 ms crossfade,
      dimmed box); latency reported, aligned and shown, reported to hosts; flush-to-zero and NaN/Inf replaced
      at the producing object's output with a badge; message-set parameters smoothed 20 ms by default
      (linear for gain, logarithmic for frequency; `@smooth 0` to disable).
- [ ] Play view and modulators (Q111–Q124, from Atelier): **Spread = channel-locality** (0% each voice on its
      own channels, 100% every voice on all channels; object Spread added to each voice's); **relative
      randomize** (by the random amount from the current value, max travel; scopes: control (R), module, all);
      one **morph time** for recall and randomize (global, per-module override); a **snapshot parameter**
      (moving it recalls with morph — sequenceable, mappable); modulators `control` (smoothing, looping,
      contour with probability), `agitation` (amplitude, periodicity, up/down ratio, step randomness,
      independent or unison per destination), `peak` (follower), `lfo` (transport sync, phase per
      destination) — offset-based; **depth per modulation wire** (bipolar), summed, ghost cursor; modulators
      are also patch objects (two views, one mechanism); a global **minimum fade time** (5 ms); output limiter
      on by default (affects recordings; off in exports unless enabled) with a gain-reduction meter; resampling
      quality choice with SNR/bandwidth shown (zero-order … sinc best; renders use best); circular or linear
      knob dragging; loops refused with the reason and highlighted, deliberate feedback through a
      `feedback`/`delay` object (≥ one block); a Play-view card generated for every object; `gain` distance
      mode (muffling, delay, reverb → Doppler when modulated).
- [ ] The message vocabulary (~30 objects, MAX_OBJECTS.md): message, number, slider, dial, toggle, button,
      comment, send/receive, trigger, route, select, gate, pack/unpack, metro, delay, line, counter, random,
      scale, expr, print, loadbang, inlet/outlet, notein/ctlin/midiout, makenote, poly, transport, value,
      preset.
- [ ] **`voices`** (N copies of a module per note or grain, Max's poly~) and **`dict`** (Q16).
- [ ] Modulators (LFO, random, envelope follower; Atelier's control/agitation/peak) wired to any parameter;
      per-voice instances, coloured indicator dots, ghost cursor for the modulated value.
- [ ] **Gesture recording** on any control, modulator or the global strip → editable breakpoint envelope (Q40).
- [ ] Subpatches: Encapsulate (Ctrl+Shift+E) / De-encapsulate (Ctrl+Shift+D); a patch in `modules/` is a
      reusable module with arguments, help and presets; inline controls (bpatcher / module card) (Q25).
- [ ] Controllers: Learn MIDI on any control + a mappings table; MIDI and MPE objects; OSC in/out with address
      learning; Ableton Link (Q26).
- [ ] Audio settings popover (Atelier): device, Test tone, input meter, active channels, sample rate, buffer
      in samples and ms, MIDI ports, mute-input guard; oversampling per node; measured round-trip latency
      (Q27).
- [ ] Sound files: read WAV, AIFF, FLAC, MP3, OGG; write WAV, AIFF, FLAC; a high-quality resampler for any
      sample rate (Q50, Q51).
- [ ] A simple sample editor (in `buffer` and when opening a sound): cut, copy, paste, fade, normalise,
      reverse, regions with markers, non-destructive with undo (Q42).
- [ ] **Batch**: apply a patch or module to a folder of files in the background (Q41).
- [ ] **Reproducibility record** next to every render (version, patch hash, seed, parameters, input hashes);
      "Run again" replays it (Q14).
- [ ] **Autosave** every 30 s into `.opaque/`; restore offer after a crash (Q9).
- [ ] Undo: one history per patch (structure, values, embedded code); agent edits and reloads are one step;
      settings not in undo (Q28).
- [ ] Project folder and **text patch format** (one object per line, stable ids, fixed key order, positions
      apart) (Q24); copy a selection as readable text and paste it back (Q43).
- [ ] Commands with ids and when-clauses; menus, palette and shortcuts refer to ids; an editable keymap (Q15, R261–R268).
- [ ] Canvas: N / double-click / Ctrl+1 to create; fuzzy completion with kind badges, descriptions, argument
      help; Max/Pd name aliases; the object browser and the Atelier picker grid (Q36, Q47).
- [ ] Cords: straight or segmented; Auto-align and Tidy selection; inlet descriptions on hover (Q37).
- [ ] Patching gestures (SoundThread): right-click replace node, Shift+right-click add connected node,
      Shift+drag onto a wire inserts, double-click resets a slider.
- [ ] Sliders (Atelier): Ctrl elastic (locked/Play only, R273), Shift fine, Alt+wheel step, R randomize (edit mode; Alt+R any mode, R272); right-click Randomize, Lock,
      Learn MIDI; value bubble on hover.
- [ ] Snap to grid; Ctrl+wheel zoom; duplicates auto-number their names (Q15).
- [ ] Visual style (Q35): dark graphite with the Trivune red accent; Max-like boxes with ports coloured by
      kind; cords coloured by channel / striped when multichannel; displays on boxes only when turned on.
- [ ] Status bar: zoom, CPU average/peak, nodes, voices, volume, limiter, mute, record, audio on/off.
- [ ] Hint bar: bold name + description + modifier keys (Atelier).
- [ ] Workspace trust (Q29).
- [ ] **Menu bar** (Q139–Q140, MAX_MENUS_SETTINGS.md): File · Edit · View · Object · Arrange as Max (order and
      shortcuts) · **Play** (audio, transport, render, record, batch, snapshots, randomize, morph) ·
      **Module** (new, build, test, real-time check, analyze, convert to opx, export plugin / board) · Debug
      (Max's probes, watchpoints, step, illustration mode + code debugging) · Tools (user utilities,
      packages) · Window · Help. Copied exactly from Max: Copy Attributes, Paste Using Defaults, Paste
      Replace, Send Message…, Route Patch Cords, Auto Align, New From Clipboard, Illustration Mode, Convert
      Last Message to Object, Event and Signal Probes, Magnifier. Menus follow focus; unavailable items
      greyed with the reason as a tooltip (Q147).
- [ ] **Settings** (Q141–Q146) in the inspector's table design (categories, Filter, "•", reset per row, ⓘ);
      user settings overridden by project settings (`.opaque/settings.json`, JSON text); no engine tuning
      knobs (automatic; an Advanced category for block size, worker threads, UI frame rate, queue limits);
      categories Audio, MIDI and OSC, Appearance, Patching, Editor, Terminal, Files and Folders, Plug-ins,
      Boards and Toolchains, Recording and Render, Privacy and Updates, Accessibility and Language, Keymap,
      Advanced; every setting a command (palette, `opq settings set …`); the audio popover, Settings ▸ Audio
      and the `out` inspector show the same data.

### Step 4: an inspector like Max's
*R282 (2026-12-08): a web view in the fork's secondary sidebar; behaviour as below.*
- [ ] Docked in the right sidebar; header "<class> inspector"; Filter box; tabs Basic / Layout / Recent / All
      (All sorts categories and rows alphabetically; Basic keeps the declared order) — MAX_INSPECTOR.md §0.
- [ ] Rows: collapsible categories, striped rows, label left / editor right; editors: checkbox, ▲▼ choice,
      number drag-and-type, colour pill, edit / choose buttons, breakpoint envelope inline, file browse.
- [ ] Modified values marked with "•"; reset per row; disabled rows greyed when another setting makes them
      meaningless; ⓘ help on hover; selected row highlighted.
- [ ] Several selected nodes: only shared rows, the first node's values; edits apply to all.
- [ ] Parameter metadata in the spec as Max's attributes: label, category, basic, order, style, default,
      range, exponential, units, time, "disabled when".
- *Check:* select two gain nodes, change both; a modified value shows its bullet and resets.

### Step 5: the editor and workspace (VS Code + Obsidian)
*Superseded by R282 (2026-12-08): the VS Code fork is the editor and workspace. Only the Opaque-specific items
below remain (sound-file browser, patch diffs in the Git view, start screen), built as extensions in the fork.*
- [ ] Piece-table text buffer; tracked decorations; undo with cursor state; incremental per-line tokenizers
      (C++, opx); view model for wrap and fold; only visible lines drawn.
- [ ] Syntax colours, auto-indent, bracket matching, line numbers, folding, multi-cursor, find/replace (file
      and project), go to line or symbol, minimap, tabs, split view.
- [ ] LSP client with clangd (`compile_commands.json` per module); opx intelligence from the compiler.
- [ ] Workspace: activity bar, side bars, editor groups, bottom panel; layout as a tree restored per project (R275–R281).
- [ ] Sidebar: files, project, search, outline, problems, processes, my modules, **sound-file browser**
      (preview, play, drag in) (Q12).
- [ ] Git tab like VS Code's Source Control (changes and diffs — patch diffs shown as objects and wires —
      stage, commit, sync, branches, stash, history graph, merge editor, gutter markers).
- [ ] Start screen: Play with sounds / Write a module / Open an example; tutorials as help patches (Q31).
- [ ] Accessibility: every action from the keyboard, screen-reader labels, UI scale, high-contrast theme; UI
      text in one table for translations (Q32).
- *Open point, decide before Step 5 starts:* once stage B of Step 5.b exists, the native editor above overlaps
  with it. Either keep it small (fallback when no web view is available, quick edits) or drop the parts B covers.

### Step 5.b: VS Code extensions at Cursor's level (R222–R225; not started)
*Changed by R282 (2026-12-08): Opaque is itself the fork. Stage A's parts become the fork's built-in extensions
(and can still ship separately for VS Code and Cursor users); Stage B is dropped.*
How Cursor does it (checked 2026-11-22, cursor.com/docs/configuration/extensions): it is a fork of VS Code, gets
third-party extensions from Open VSX through its own proxy that scans them for malware and supply-chain
problems, and cannot use Microsoft-only extensions (C/C++ extension, Pylance, Live Share, Remote): their
licences allow Microsoft's VS Code only. Opaque matches that in two stages.

**Stage A: Opaque inside VS Code / Cursor** (needs `opq lsp`, R96; first, because it is cheapest)
- [ ] Separate repo `opaque-vscode` (TypeScript, MIT licence), versioned with Opaque, published to Open VSX
      and the VS Code Marketplace (some extensions are listed in only one, so both).
- [ ] Declarative parts: opx TextMate grammar, language configuration (comments, brackets, folding), snippets
      for module and patch skeletons, file icons for `.opx` and patch files.
- [ ] LSP client starting `opq lsp`: completion, hover docs from the reference pages, go to definition,
      rename, errors as you type; inlay hints show live parameter values.
- [ ] `opq dap` (C++): a debug adapter for opx and C++ modules (breakpoints, logpoints, values; Q148–Q161).
- [ ] Engine connection through the bridge (R64), paired with a one-time code (R121): play/stop, render,
      solo a module, a status-bar CPU and level item; code lenses above modules ("▶ play", "scope").
- [ ] A scope/meter panel fed by engine taps over the bridge (target ≥ 30 frames/s, measured).
- [ ] "Show as patch" opens the same file in Opaque's node view, with the selection kept (R217–R221).
- [ ] Tests: the extension's own CI runs VS Code's extension test runner on Windows, macOS, Linux;
      `opq lsp` and `opq dap` have C++ tests in this repo.

**Stage B: the real VS Code as Opaque's code view**
- [ ] Base: openvscode-server (Gitpod, MIT) or code-server (Coder, MIT); pick one after comparing update
      speed, size and Open VSX support. Pin one VS Code version; update about every 3 months after the smoke
      test below passes. Licences listed in THIRD_PARTY_NOTICES.md.
- [ ] Runtime: Opaque starts a local server (Node.js, MIT) bound to 127.0.0.1 with a random token, one per
      Opaque instance, stopped with Opaque; shown in a JUCE web view (WebView2 on Windows, WKWebView on
      macOS, WebKitGTK on Linux) inside an editor group, beside the native patch canvas.
- [ ] Size: measure the added download; decide between bundled and an optional download on first use (like
      libtorch, R127).
- [ ] Extensions: an Extensions panel in Opaque searches and installs from Open VSX; before install, a scan
      step like Cursor's (publisher verification, Open VSX signature check, a block list); updates show their
      changes; extensions are off in untrusted projects (VS Code's Restricted Mode follows Opaque's trust,
      R119). Microsoft-only extensions are listed with open alternatives (clangd for C/C++, basedpyright).
- [ ] The Opaque extension from stage A comes preinstalled; theme, font, keybindings and UI scale sync both ways
      between Opaque and the code view; one command palette reaches both.
- [ ] Code view ⇄ node view switch in the same editor group; selection follows (box ↔ code line); errors,
      "Why did this fire?" (R205) and probes (R215) link to code lines.
- [ ] Fallback: without a web view (e.g. WebView2 missing), files open in the native editor (Step 5).
- [ ] Smoke test per update, on 3 platforms: install and use 20 popular Open VSX extensions (clangd, Vim,
      GitLens, a Python language server, themes, a Faust and a GLSL extension, …); all must load and work.
- [ ] Latency check: inline scopes in the code view against the native patch view; document the difference.

### Step 6: the terminal (Warp)
*Superseded by R282 (2026-12-08): VS Code's terminal is used as it is. Only the Opaque items below remain, as
extension features: `opq` knows the open project and streams playable results; a command line aimed at the
selected box.*
- [ ] ConPTY / forkpty and our own VT parser and renderer; full-screen programs take over the panel.
- [ ] Blocks cut by OSC 133 marks (shell bootstrap per shell): copy, rerun, collapse; background find.
- [ ] Folder and branch chips; key-hint labels; an input line editable with the mouse; history search.
- [ ] A command line aimed at the selected object (Q15).
- [ ] Terminal depth (Q168–Q172): PowerShell, cmd, Git Bash, WSL / zsh, bash / bash, zsh, fish with OSC 133
      bootstraps (unknown shells work without blocks); block actions (rerun, copy command/output, collapse,
      share), clickable paths with line and column, "explain" on failure; `opq` knows the open project and
      streams results as blocks (renders as playable waveforms); terminal tabs and splits remembered per
      project; ligatures optional, true colour, Unicode/emoji, sixel/kitty inline images, scrollback setting.

### Step 7: plugins (export and hosting)
- [ ] C++ and opx modules export to CLAP, VST3 and AU, own wrappers, no JUCE; generated UI; "expose";
      channel count 1–128 (AU limited by the host); an Export command; missing tools named.
- [ ] Validators (clap-validator, pluginval, auval), macOS signing and notarization, installers (Windows
      installer, macOS package, Linux tarball), a GitHub Actions template in the plugin's folder (Q7, Q11,
      Q63).
- [ ] C++ packages through vcpkg (`package:` in build.txt) (Q3).
- [ ] `plugin` object: CLAP, VST3, AU on macOS; scanning in a separate process; **run isolated** option
      (Q8, Q21, Q22, Q64).
- [ ] Plugins and presets from code: opx `plugin("…", preset: "…")`, C++ `opaque::HostedPlugin`; plugin and
      Opaque presets by name; export with a declared dependency, boards refuse (Q18–Q20).
- [ ] **Opaque Link**: a CLAP/VST3 plugin running a module from Opaque inside a DAW, reloading on save (Q13). Part
      of the paid Opaque Pro (Business model row).

### Step 8: math and analysis
- [ ] Finish Opaque Math (figures, file I/O, typeset opx formulas; [MATH.md](MATH.md)).
- [ ] Analyzer for any module: impulse/step/frequency response, latency, THD and intermodulation, transfer
      curve, noise floor; fitted H(z) and poles/zeros; "Analyze" on a node and as Math functions.
- [ ] C++ modules: measured math in the reference page; optional `/// math:` comments.
- [ ] Module cards draw declared figures.
- [ ] A/B null test against a reference file or another node (Q14); audio descriptors (centroid, flux, MFCC,
      onsets, pitch) (Q17).
- [ ] Listening-test panel over renders: A/B/X, MUSHRA (Q64).

### Step 9: debugging, testing, profiling
*Changed by R282 (2026-12-08): VS Code's debugger, editor features and Testing view are used as they are; the
items below that VS Code already has (breakpoints, logpoints, call stack, watch, breadcrumbs, sticky scroll,
peek, rename, outline, local history) come free. Opaque builds `opq dap`, the DSP-specific views and probes.*
- [ ] opx trace runs and the trace view (scrub, values beside lines, plots, jump to NaN/clip, conditional
      breakpoints).
- [ ] Module harness; DAP client with `lldb-dap` (breakpoints, step, variables, call stack, watch); arrays
      drawn as waveform or spectrum; a dictionary/array viewer.
- [ ] Build configurations: Debug, Release, RelWithDebInfo, AddressSanitizer (Q2).
- [ ] DSP test runner: golden renders, null tests, property checks — Test panel and CLI (Q4).
- [ ] Real-time safety check: allocation, locks, file access on the audio thread, with file and line (Q5).
- [ ] Profiling: CPU per node, per-block timing graph, function-level profiler (Q6, Q64).
- [ ] Wire probes; NaN/denormal/clip/click detector (R250); the Problems list.
- [ ] Editor and debugger depth (Q148–Q161): line, conditional, hit-count breakpoints and **logpoints**;
      inline values (buffers as tiny waveforms); a breakpoint in a playing module crossfades only that module
      to silence; "Record block" replays one C++ block deterministically (opx keeps time-travel traces);
      inlay hints (units, computed values, live parameter values, ramp times); code actions and quick fixes
      (suggestions, missing `use`, expose, extract function, convert opx/C++); DSP snippets in opx and C++;
      breadcrumbs, sticky scroll, peek, references, rename, outline, box ↔ source navigation; hover help with
      signature, units, math and a figure (Ctrl+click opens the help patch); clang-format and clang-tidy
      with real-time checks for C++; change gutter, compare with saved, 30-day local history in `.opaque/`;
      Max's event/signal probes, watchpoints (with value conditions), message stepping, Illustration Mode;
      one Problems list (compile, lint, real-time, NaN/clip, missing files/plugins) linked to lines and boxes;
      cost per line in the gutter and a cost heat map on the patch.
- *Check:* a lowpass with a deliberate NaN: the trace stops at the line and sample.

### Step 10: multichannel (Atelier's model, Max's control)
- [ ] Project channel layout (1–128, ambisonic up to 10th order) set once; every object that wide automatically.
- [ ] Spread per voice and per object; channel colours everywhere; channel chips and per-channel readouts on
      every display.
- [ ] Per-object width override; `split`, `merge`, `matrix`; channel counts on wires.
- [ ] Ambisonics encode/decode/rotate; N-speaker pan; binaural headphone mode on `out` (Q52).
- [ ] Spatial depth (Q176–Q188): a speaker layout editor (azimuth/elevation/distance, top and side views, a
      table; presets mono … 7.1.4, octophonic ring, 16/24 domes, ambisonic orders 1–10; layouts as shareable
      text files); **swap the layout and the piece adapts** (re-spread, re-pan, re-decode); `pan` with VBAP,
      DBAP, ambisonics (AllRAD and energy-preserving decoders) and binaural, same position parameters; AmbiX
      (ACN/SN3D) everywhere with FuMa conversion; default HRTF plus any SOFA file, OSC head tracking; drawn
      trajectories → position automation (timeline, live); distance model (air absorption, delay/Doppler,
      reverb send; off per source); per-speaker delay and gain calibration with a measurement helper; a monitor
      section (solo/mute, stereo/binaural downmix, mono check, speaker identification); per-channel peak/RMS,
      multichannel LUFS (BS.1770), correlation, a sound-field view; WAV/RF64 with channel masks and AmbiX tags
      or one file per channel, read and written; per-channel or linked mode per object; channel names from
      the layout on meters, chips, wires and file metadata.
- [ ] Ambisonics to **10th order** (Q190–Q202; E4L, IEM, SPARTA — docs/research/apps/SPATIAL_PLUGINS.md,
      ENVELOP.md): `decode` with AllRAD (default), EPAD, MMD, SAD, dual-band crossover, max-rE on, automatic
      imaginary speakers, optional near-field compensation, order per band (advanced); binaural MagLS + TAC
      (default), LS, TA, SOFA, diffuse-field EQ, OSC head rotation, rendering the ambisonic signal or a
      virtual speaker layout; a COMPASS-style parametric decoder/upmixer (direct/ambience per band);
      microphone-array encoding (tetrahedral, Eigenmike, Zylia; array files); one ambisonic bus decoded once
      at `out`; ambisonic `rotate`, `focus`, `mirror`, directional gain/compression, `eq`, convolution and
      FDN `reverb`, `energy map`; spatial generators (orbit/spin, probabilistic slicer, flock, random walk);
      `pan` in polar or cartesian with width per axis and linked stereo points; an image-source room encoder;
      every spatial parameter OSC-addressable, ADM-OSC in and out; a decoder quality sphere map
      (Hammer-Aitoff); order and normalisation in every spatial card header, mismatches refused with the
      reason.
- *Check:* scenario 3.

### Step 11: performance (new)
- [ ] Multi-core: independent branches and `voices` copies on a worker pool; parallel groups (Q60).
- [ ] SIMD in the hot DSP paths (Q64).
- [ ] opx native: through C++ with the user's compiler, swapped in with a crossfade; then our own code
      generator for x86-64 and arm64 (Q59, Q64).
- [ ] Streaming convolution (partitioned), streaming STFT for spectral and morph, live granular (Q62).
- [ ] The benchmarks of the Decisions table in CI.

### Step 12: Play view, panels, timeline
*R282 (2026-12-08): web views in the fork; the Play view can open in its own window.*
- [ ] Panel editor (Max 9 presentation): place controls and displays freely; generated UI or panel per export.
- [ ] Whole patches as plugins, with the Play view as their UI (Q61).
- [ ] Timeline: clips of rendered or recorded sound on multichannel tracks, automation lanes, playback through
      the patch, render (Q39).

### Step 13: boards
- [ ] Check PlatformIO + Daisy end to end; our libDaisy package for PlatformIO.
- [ ] Daisy via Electrosmith's toolchain (detected or downloaded from our versioned toolchain repository;
      Windows USB driver; dfu-util errors read from output) or via PlatformIO, chosen per export.
- [ ] Patch → one self-contained C++ program; an embedded Opaque runtime; compiled mode with reasons.
- [ ] Board files and presets: Daisy Seed, Pod, Patch, Patch.Init(), Field, Petal; custom board files; memory
      size presets; export types (source, binary, flash, bootloader).
- [ ] Control mapping at export; build, flash, monitor; on-board debugging (OpenOCD + gdb) (Q10).
- [ ] Bela, OWL, ESP32 (Q57).
- [ ] Board depth (Q203–Q215): a board view with the real panel drawing, drag parameters onto controls;
      **live tweaking over USB** (parameters to the running board, CPU/meters/NaN back); automatic memory
      placement (SDRAM for large buffers, flash/SRAM/QSPI chosen and explained; manual override); a CPU
      budget per board from measured per-object costs (refuse over 100%, name the heaviest objects); OLED
      pages and a `display` object; snapshots in board flash, switched by buttons or program change with
      morph; USB and TRS/DIN MIDI; per-board sample rate and block size defaults; Bela (cross-toolchain or
      on-board build, analog channels as controls, scope back to Opaque); OWL patches sent by MIDI sysex into
      patch slots; ESP32-S3 codec board files with a PSRAM check (PlatformIO); one patch for every board
      (only mapping and board file differ); CI builds and size checks for every board, a real Daisy Seed
      check before each release.
- *Check:* scenario 5.

### Step 14: C++ ↔ opx
- [ ] opx loops, control and spectral ports; rates: audio, control, init, demand (Q44).
- [ ] opx language (Q125–Q138, compared with gen~ and SuperCollider): guaranteed one-sample feedback
      (`state`, `prev`, `delay`); bounded `for` loops with `break`/`continue` (unbounded rejected);
      multiple return values (`let (lp, _, hp) = svf(…)`); `use "file.opx"` / `use name` (project, user,
      standard library); fixed arrays in state, shared named `buffer`s with interpolated read/write, `data`
      tables; types number, bool, complex, fixed arrays (no strings); `spectral` ports with per-bin code
      (`bin`, `mag`, `phase`, `freq`, `frame`; Opaque does the streaming STFT); event handlers (`on note`,
      `on message freq(f)`, `on bang`) run sample-accurately; checked units with suggested fixes; friendly
      Rust/Elm-style errors everywhere; `opq fmt` canonical formatter on save; a gen~-complete standard
      library written in opx (each function with doc, example, typeset math and a test); GenExpr aliases
      (`history`, `accum`, `phasewrap`, `mstosamps`) and paste conversion; demand-rate sequences
      (`seq([60, 64, 67], trig)`).
- [ ] C++ → opx for the DSP subset; refused lines named; opx calls C++ functions.

### Step 15: optional AI
- [ ] Agent API as a local MCP server; the terminal agent and Claude Code use it; built-in agent with your own
      keys; AI panel with the selection as context.
- [ ] AI governance (Q162–Q167, Q173–Q175): every agent change is one named, undoable command shown as a diff
      ("ask first" by default, or "apply, then show"); a per-project allow-list (read/edit by default; ask
      before build, export, flash, shell); the MCP API is exactly the command registry plus read access; any
      model incl. local (Ollama, LM Studio), keys in the OS keychain, no account or proxy; `OPAQUE.md` project
      rules with a generated starter containing the object conventions; AI panel actions (explain, why
      clipping, write a module, make cheaper) inserted as reviewable changes; secrets masked for agents, bug
      reports and run records; offline-first (only cloud AI, update check, package index and online docs need
      a network); agents may run checks and report but never tick plan boxes.

### Step 16: extensions, import, publishing → 1.0
- [ ] File packages and `opaque_plugin.h` code plugins; a package index online (Q64). Editor extensions come
      from Open VSX (Step 5.b); Opaque packages (objects, modules, patches) stay git repos (R11, R50).
- [ ] Version checks and one-step converters for every file kind.
- [ ] Themes beyond dark and light; a gallery of example projects (Q1).
- [ ] Max `.maxpat` and Pd `.pd` import (audio subset, placeholders) (Q48).
- [ ] WebAssembly export; a docs website generated from the in-app docs (Q64).
- [ ] Update check and opt-in crash reports (Q30).
- [ ] 1.0 when the user judges it stable: 8 scenarios and benchmarks pass on all 3 platforms.

### Research level (decided 2026-11-21, R1–R60; in this order, each needs the one before)
Fits into the steps above where they overlap (the message layer is step 3, profiling step 9, multichannel step
10); this list fixes the order of the new work (R60). Every item states what Max 9 and Pd do and what Opaque
does that they don't.
- [ ] 1. Message layer (step 3), with float-default numbers and unit/expression entry (R12, R15) and no `~`
      split (R35, R44).
- [ ] 2. Wiring gaps: gate/selector, signal → number, wireless audio, Hilbert + frequency shifter, crossover,
      lookahead limiter (R6).
- [ ] 3. Analysis: pitch tracking, LUFS, descriptor library (R4).
- [ ] 4. `spectral` subpatch (R3).
- [ ] 5. One `matrix` type for sound, spectra and data; `dict` (R38, R22, R45).
- [ ] 6. Jitter-type engine, stage 1: Dawn GPU, opx cell rate, matrix on CPU/GPU, cord thumbnails, view box,
      GPU profiling (R19–R21, R25, R36, R37).
- [ ] 7. Stage 2: FFmpeg video, OS cameras, Spout/Syphon/NDI, output windows with projection tools, offline
      frame-exact video render (R26–R28, R30).
- [ ] 8. Stage 3: 3D — meshes, cameras, lights, PBR, glTF (R29).
- [ ] 9. ML and corpus: `dataset`, kNN, regressor, novelty slicing, ONNX; `corpus` with map view (R7, R8).
- [ ] 10. Reproducibility: render sidecar, cite this patch, seeded randomness, live-take replay, experiment
      runner (R39–R43).
- [ ] 11. Everyday fixes: dropout log, send/receive partners, cord handling, inspector multi-edit, device
      changes, one stream per device, safe saves, settings import on upgrade, no hidden processes (R13, R14,
      R16–R18, R52–R54, R57).
- [ ] 12. Sharing: module list per patch, one-click install, export bundle, git package index, source packages
      (R11, R49, R50); public command API with one reference page (R5).
- [ ] 13. Perceptual spatial page (R10); piano roll with MIDI/MusicXML export (R9); accessibility (R48);
      research tutorials offline (R24, R56); "Import from Max…" report (R33).
- [ ] 14. Coverage tool against Max 9's refpages in CI, with targets and skip reasons (R59).
- [ ] 15. Live co-editing, LAN then internet (R46), last.
- [ ] 16a. Later decisions, slotted by the same rule (needs what comes before): 64-bit audio (R61) with item
      1; data formats and bridge (R63, R64) with item 5; opx graph view and console (R67, R68) with item 1;
      displays and figure export (R69, R70) with item 3; sound files (R71–R76) with item 3; tuning, sync,
      transports (R62, R77–R80) with item 1; installations (R81, R82) and Raspberry Pi (R65) with item 11;
      name resolution (R66) with item 12; MIDI and controllers (R83–R88) with item 1; Opaque Link, plugin
      UI, Max/Pd externals, licence hook (R89–R94) with step 7; Vim/Emacs, `opq lsp`, remote engine, `faust`
      (R95, R96, R98, R99) with step 5; message-order stepper (R104) with item 1; installers and policy file
      (R100) with step 16; notebooks (R97), assignments, grading, lessons (R101–R103) and follow mode (R105)
      after item 13, before co-editing.
- [ ] 16. Licence text for the free-for-research / paid-commercial model, checked by a lawyer (R51, R58).

### Ongoing from step 3: the reference library
- [ ] One source per object: description, inlets/outlets, parameters, math, figures, example code, see also.
- [ ] Help patches as Max: basic tab first, topic tabs, "?" tab last; generated banner, details and arguments
      (MAX_DOCS.md); an attribute-row object; safe output (gain + `out`).
- [ ] Example modules to copy and learn from; a versioned C++ module SDK usable outside Opaque.
- [ ] A test: every object has a help patch that loads and renders without errors.

### Paused (finished inside the steps above)
- M18 Modules view → step 3 (Play view, modulators, record) and step 8 (figures).
- M19 See the math → step 8. M20 Terminal and agent → steps 6 and 15.
- UI v2 workspace → Step F (the fork is the workspace).

## Done so far
| # | Milestone | Done |
|---|---|---|
| M0 | Scaffold: CMake + JUCE + Catch2, engine/cli/app/tests, CI on Win/Mac/Linux | ✅ |
| Packaging | Windows zip + installer, macOS universal DMG, Linux AppImage + tarball; `release.yml` for version tags | ✅ 2026-11-16 |
| M2–M5 | Engine core, test harness, phase vocoder, graph executor, `.othread` threads, headless rendering | ✅ |
| M6 | App MVP: canvas, process list, inspector, render, play, save/load | ✅ |
| M7 | Our own engine: own process set, ids, CLI, conventions, phase vocoder and tests; no CDP code | ✅ 2026-11-16 |
| M8 | New process families: 81 processes in 19 categories; generators in threads | ✅ 2026-11-16 |
| M9 | Live engine: streaming nodes, device I/O, glitch-free swaps, latency compensation, 29 streaming processes, live equals offline | ✅ 2026-11-17 |
| M10 | Everything live: whole-sound processes play from rendered nodes; all 81 sounding reference cases equal live and offline | ✅ 2026-11-17 |
| M11 | Language v1 core: compiler, interpreter, Code nodes, live recompile, inline errors ([LANGUAGE.md](LANGUAGE.md)) | core ✅; loops and ports → step 14 |
| M12 | Export core: opx → one C++ class; CLAP built and hosted in tests; VST3 passes Steinberg's validator; AU and VST2 generated ([EXPORT.md](EXPORT.md)) | core ✅; C++ modules → step 7 |
| UI | Menu bar, context menus, sidebar, hint bar, reference pages | ✅ |

## Architecture
```
engine/            opaque_engine (static lib, plain C++20, no JUCE)
  core/            Sound (interleaved float), Spectrum (magnitude/frequency bins), TextData, Breakpoints, Value
  io/              WAV read/write (full scale 2^(bits-1)), Opaque spectral files (.ospec)
  dsp/             real FFT, phase vocoder, mixing/channel helpers
  process/         ProcessSpec (id, category, ports, params), Process, Registry, params, command lines
  processes/       one file per category + common.h helpers
  graph/           thread model (.othread), ports/connection checks, executor with per-node cache, presets
  live/            live engine: streaming patches built from threads, edits while playing, rendered nodes
cli/               opaque-cli: list/describe/run a process, render a thread, export a module; `opq serve` (Step F)
app/               Opaque (JUCE GUI), frozen since 2026-12-08 (R288)
../opaque-code/    separate repo (working name): the VS Code fork, Opaque's UI; Opaque code in extensions/opaque-*
tests/             Catch2 unit + property tests, reference renders, fixtures
tools/             C++ developer tools: opaque-make-fixtures, opaque-make-icon
```
All code in the repository is C++; there are no scripts in other languages.

### Patching logic
1. **Validate**: an Output fed (through at least one non-bypassed process) from an Input or a generator; no
   loops; nodes with an unconnected inlet, or not leading to an output, are skipped; notes are ignored.
2. **Inputs**: sample rates must match (no resampler yet); the thread's format is the highest-resolution input
   format.
3. **Topological order**; ports are typed (audio, spectral, data).
4. **Inlets**: several wires into one inlet are mixed (mono spread to the widest; summed by default as in Max and
   Pd, normalised as an option on the inlet, R211); several sound inlets are channel-matched; variadic inlets take one input per wire.
5. **Bypass** passes the (mixed) input through.
6. **Channels**: a mono-only process (spectral analysis) on a multichannel sound runs once per channel; spectra
   stay per channel until resynthesis, then the channels are interleaved again.
7. **Output** mixes everything wired into it, in its own format or the thread's; files are written on render.
8. **Automation**: breakpoint envelopes (seconds into the input).
9. **Cache**: each node's result is kept with a signature of its process, params, bypass, options, seed and
   upstream signatures; a re-render recomputes only what changed.

### Engine core
* **Processes**: a stable id (`granulator`) and a category; `ProcessSpec` declares typed ports and parameters
  (number, integer, switch, choice, text; numbers may be automatable), every one with a default.
  `Process::run()` validates inputs and parameters; `ProcessContext` gives progress/cancel, a seed and
  warnings. `Registry::builtin()` holds all processes (`processes/builtin.cpp`).
* **Command lines** (`process/command.h`): `<process> <inputs…> -o <output> [--param value]`, values as numbers,
  breakpoint files or inline `time:value,…` tables, choices by name, text or `@file`, switches
  `--name[=on|off]`.
* **Sample conversion**: full scale is 2^(bits-1); integer files round-trip losslessly. Float headroom is kept
  between nodes; integer files clip when written.
* **Randomness**: `detail::Random` (xoshiro256** seeded by splitmix64) from `ProcessContext::seed`; each node's
  seed comes from the render seed and the node id, so renders repeat.
* **Phase vocoder** (`dsp/phase_vocoder.h`): periodic Hann window, frames centred on multiples of the hop,
  magnitudes scaled so a sine of amplitude A at a bin centre reads A, instantaneous frequencies from the phase
  advance; resynthesis accumulates phases, windowed overlap-add normalised by the summed window power. FFT
  sizes 64–32768, overlap 2/4/8.

### Tests
* **Unit and property tests** (`tests/engine`): params, command lines, breakpoints, audio files, FFT, phase
  vocoder, graph executor, and properties of every process (`test_processes.cpp`).
* **Reference renders** (`tests/reference`): cases in opaque-cli syntax; expected outputs are Opaque's own
  renders, reviewed when made and compared within 1e-4. Re-render with `--update` only for intended changes.
* **Examples** (`ctest -L example`) render the example threads; **GUI** (`ctest -L gui`) drives the real app UI.
