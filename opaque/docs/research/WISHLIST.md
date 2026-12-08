# What people want from a better Max — and how Opaque answers

Researched 2026-11-20. Goal from the user: **an audio developer's paradise** — code as efficiently as in VS
Code, Max's versatility, deep sound design, plugin creation, research; accessible for those who want help,
out of the way for those who don't. Each wish has its source, Opaque's answer, and whether the plan already
has it (**planned**, with the step) or it is **new** (needs the user's approval before it enters PLAN.md).
Complaints are in [COMMUNITY.md](COMMUNITY.md).

## Developers (plugins, DSP code)
| Wish | Source | Opaque | Plan |
|---|---|---|---|
| No write → compile → load → test loop; change DSP while it runs | [Faust→CLAP paper](https://arxiv.org/pdf/2606.13193), [Cmajor](https://cmajor.dev/), [PIPES, DAFx 2024](https://dafx.de/paper-archive/2024/papers/DAFx24_paper_35.pdf) | opx and C++ modules hot-reload while audio plays (exists for opx; C++ rebuild + crossfade) | planned (1, 5) |
| Hot reload **inside the DAW**, not only standalone | [Faust→CLAP paper](https://arxiv.org/pdf/2606.13193), [faust2clap](https://github.com/cucuwritescode/faust2clap) | an "Opaque Link" plugin: a CLAP/VST3 shell in the DAW that runs the module live from Opaque and reloads on save; export the final plugin when done | **new** |
| See inside the signal: buffers as waveforms/spectra in the debugger | [ADC 2024 talk](https://conference.audio.dev/session/2024/debugging-audio-content-with-visuals-a-debugger-extension-and-some-other-helpful-tools/), [JUCE forum](https://forum.juce.com/t/tips-for-debugging/40688) | debugger variables view draws any float array as waveform / spectrum; wire probes; NaN/clip detector | planned (9); array plots **new** |
| Compare against a reference signal | [JUCE forum](https://forum.juce.com/t/tips-for-debugging/40688) | A/B a node against a reference file or another node: difference signal, error in dB, null test | **new** |
| Test helpers (DC, impulse, sweep, noise) one click away | [JUCE forum](https://forum.juce.com/t/tips-for-debugging/40688) | analyzer test signals (step 8) also usable as sources | planned (8) |
| Export C++ for any app or bare metal | [Cmajor](https://cmajor.dev/) | C++ export, plugin export, boards | planned (7, 12) |
| Plugin UI without recompiling C++ | [Vector DSP](https://vector-dsp.com/blog/audio-plugin-ui-design-workflow/) | generated UI + panel editor, live in Opaque | planned (7, 11) |

## Max users (patching, versatility)
| Wish | Source | Opaque | Plan |
|---|---|---|---|
| A command line for the patch (send to objects, query docs, run code) | [Max 9 release](https://cycling74.com/forums/max-900-released) | the status-bar command line aimed at the selection (as plugdata) + Max 9-style console input | **new** (fits 6) |
| Text editing good enough for live coding | [Max 8 wish list](https://cycling74.com/forums/max-8-wish-list) | our own editor (step 5) in code nodes | planned (5) |
| Remappable key bindings; keyboard-toggled sidebars | [Max 8 wish list](https://cycling74.com/forums/max-8-wish-list) | a keymap file and editor; every panel has a shortcut | **new** |
| Global colour scheme; patch-level themes | [Max 8 wish list](https://cycling74.com/forums/max-8-wish-list), [Max 9 colours](https://cycling74.com/forums/max-9-old-patchers-open-with-new-colors) | themes (step 15) + per-patch overrides | planned (15) |
| Snap to grid, mouse-wheel zoom | [Max 8 wish list](https://cycling74.com/forums/max-8-wish-list) | grid snap, Ctrl+wheel zoom | **new** (small) |
| Duplicate named objects with auto-increment ("bill" → "bill1") | [Max 8 wish list](https://cycling74.com/forums/max-8-wish-list) | duplicate renames send/receive names | **new** (small) |
| Fast UI; modern graphics | [Max 8 wish list](https://cycling74.com/forums/max-8-wish-list) | only visible boxes drawn; GUI never on the audio thread | **new** (rule) |
| Loops, branches, arrays without pain | [HN](https://news.ycombinator.com/item?id=22788071) | opx loops (step 13) and C++ modules | planned (13) |
| Programmatic voices / polyphony | [ModWiggler](https://modwiggler.com/forum/viewtopic.php?t=262607) | a `poly` object: N copies of a module, voices allocated by notes or by count | **new** (gap #6 in MAX_MSP_OBJECTS.md) |
| Real data structures (hash tables, dictionaries) for composition | [HN](https://news.ycombinator.com/item?id=22788071) | a `dict` object and dictionaries in opx/Math | **new** |
| Dictionary viewer with collapse and click-to-output | [dict.view request](https://cycling74.com/forums/dict-view-feature-request-again) | data inspector for dictionaries/arrays | **new** |
| Machine-learning graphs inside the patch | [Max 8 wish list](https://cycling74.com/forums/max-8-wish-list) | load ONNX models as nodes | **new** (after 1.0) |
| Fast results like Bitwig Grid without its limits | [KVR Grid thread](https://www.kvraudio.com/forum/viewtopic.php?t=554481) | ready modules + opx/C++ when the module isn't there | planned |

## Researchers (analysis, reproducibility)
| Wish | Source | Opaque | Plan |
|---|---|---|---|
| MATLAB-strength visualisation and signal libraries, but connected to music tools | [corpus tools survey](https://arxiv.org/pdf/2111.03895), [Maynooth paper](https://mural.maynoothuniversity.ie/id/eprint/4115/1/40.pdf) | Opaque Math + figures, reading the live patch | planned (8) |
| Audio descriptors (timbre, tonality, rhythm) | [MIRtoolbox](https://www.jyu.fi/music/coe/materials/mirtoolbox), [Timbre Toolbox](https://www.mcgill.ca/mpcl/resources/research-tools) | a descriptor library in Math (centroid, flux, MFCC, onset, pitch) | **new** |
| Reproducible experiments; versioned pipelines | [AQP paper](https://arxiv.org/pdf/2110.13589) | every render writes a sidecar: Opaque version, patch hash, seed, parameters, inputs — re-render gives the same samples | **new** (renders already repeat per seed) |
| Same results across languages | [libACA](https://arxiv.org/pdf/2206.15219) | opx ↔ C++ parity tests (exists for export) | planned (13) |
| Listening tests without coding | [AudExpCreator](https://arxiv.org/pdf/1709.00098) | an A/B/X and MUSHRA listening-test panel over renders | **new** (after 1.0) |

## Accessibility: help for those who want it, invisible for those who don't
- Off by default for experts, one switch for learners: hint bar, argument help while typing (plugdata),
  inlet tooltips while wiring, example patch from any object, "explain this" (optional AI).
- Nothing is hidden behind a beginner mode: the full inspector (All tab), code and terminal are always one
  step away (decision Q8).
