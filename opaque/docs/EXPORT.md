# Export: opx modules as C++ and plugins

A module written in opx (a Code effect or Code generator node, or a `.opx` file) can leave Opaque as code you own:
plain C++ or a plugin project that builds with CMake alone. Nothing from Opaque is needed to build or ship it
(see [DEPENDENCIES.md](DEPENDENCIES.md) for the licences).

```
opaque-cli export filter.opx --target cpp  --out exports/filter-cpp
opaque-cli export filter.opx --target clap --out exports/filter-clap --vendor "Me" --id com.me.filter
```

Options: `--name` (class and product name; default the module's name), `--vendor`, `--id` (reverse DNS, default
`com.opaque-user.<name>`), `--channels` (the plugin's main input and output, default 2).

## Targets
| Target | What you get | Builds with | Status |
|---|---|---|---|
| `cpp` | `<name>.h` (the module), `example.cpp` (renders 2 s to a WAV), `CMakeLists.txt` | any C++17 compiler | tested on every build: sounds exactly as in the app |
| `clap` | `plugin.cpp` (our CLAP wrapper), `CMakeLists.txt` | CMake; fetches the CLAP headers (MIT) | tested on every build: built, loaded by our test host, same samples as the app, state round trip |
| `vst3` | `source/plugin.cpp` (our wrapper: processor and controller in one component), `CMakeLists.txt` | CMake 3.25; fetches Steinberg's VST3 SDK (MIT since 3.8) | checked by hand: builds, Steinberg's validator passes (it runs after every build of the project) |
| `au` | the VST3 wrapper plus `resource/au-info.plist`; Steinberg's AUv2 wrapper makes `<name>.component` | macOS, Xcode generator; fetches the VST3 SDK and Apple's AudioUnitSDK (Apache 2.0) | generated only: not built here (needs a Mac); check with `auval` |
| `vst2` | `plugin.cpp` (our wrapper over the VST 2.4 C interface), `CMakeLists.txt` | needs a VST2 SDK you are licensed to use (`-DVST2_SDK_DIR=...`); Opaque ships no VST2 headers | generated only: not built here (no VST2 SDK) |

The VST3 and AU plugins have 1 or 2 channels; CLAP, VST2 and plain C++ take any count from 1 to 64. Plugin ids are
derived from `--id`: keep it the same between versions so hosts recognise the plugin and its saved settings.

## The exported class
`opx::exportCpp` (engine/src/opx/emit_cpp.cpp) writes one header with one class in `namespace opaque_export`:

```cpp
opaque_export::filter m;
m.prepare(sampleRate, channels, maxBlock, seed);   // allocates; then reset()
m.setParam(index, value);                          // clamped; param(index) gives name, unit, range, default
m.process(inputs, outputs, frames);                // one interleaved buffer per port; no allocation
m.reset();                                         // state, delays and noise back to the start
```

It is a straight translation of the compiled module: values that change only with parameters are computed once
per block, everything else per sample, in 64-bit floating point, with the interpreter's exact formulas (noise
sequences, delay interpolation, smoothing, NaN protection). `tests/export/` exports three modules during the build
and checks that the compiled classes give the same samples as the app (within 1e-6).

## What can be exported
Modules written in opx. Built-in processes are not opx yet; they become exportable as they are rewritten in opx
(M15). The plugin wrappers expose every `param` as an automatable plugin parameter; the module's first input and
first output are the plugin's main bus.
