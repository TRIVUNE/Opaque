# Writing a C++ module for Opaque

Opaque modules can be written in opx (docs/LANGUAGE.md) or in C++. A C++ module is a folder `name/` holding
`name.cpp`, written against `opaque/module.h`. It is compiled into a shared library and loaded like any other
module: the same ports, parameters and figures, and it plays in a patch the same way.

## What a C++ module is

A module folder `name/` holds `name.cpp`, plus optional `figures/` and `help/`. The file includes
`opaque/module.h` and ends with `OPAQUE_MODULE(ClassName)`.

A C++ module gives the same kind of module as opx: the same inputs and outputs, the same parameters, the same
figure declarations. It plays in a patch the same way, in a C++ effect or a C++ generator process.

Choose C++ when you need full freedom: any algorithm, the standard library, your own data structures. Choose
opx when you want to try an idea quickly.

## A complete example

A gain effect: one input, one output, one parameter, a `wave` figure on the output, and `state()` reporting
the gain.

```cpp
// A gain effect written as a C++ module (opaque/module.h).
#include "opaque/module.h"

#include <algorithm>
#include <cstddef>
#include <string_view>

namespace {

class cpp_gain final : public opaque::module::Instance {
public:
    static opaque::module::Info info()
    {
        static const opaque::module::PortInfo inputs[] = {{"x", "The sound."}};
        static const opaque::module::PortInfo outputs[] = {{"y", "The output."}};
        static const opaque::module::ParamInfo params[] = {
            {"gain", "", "The gain applied to the input.", 0.5, 0.0, 1.0, false, 0.0}};
        static const opaque::module::FigureInfo figures[] = {
            {"wave", "y", "The output."}};
        return {"cpp_gain", "Multiply the input by a gain.", inputs, 1, outputs, 1, params, 1, figures, 1};
    }

    void prepare(double sampleRate, int channels, int maxBlock, std::uint64_t seed) override
    {
        (void)sampleRate;
        (void)maxBlock;
        (void)seed;
        channels_ = channels;
        gain_ = 0.5f;
    }

    void reset() override {}

    void setParam(int index, double value) override
    {
        (void)index;
        gain_ = static_cast<float>(std::clamp(value, 0.0, 1.0));
    }

    void process(const float* const* inputs, float* const* outputs, int frames) override
    {
        const float* x = inputs[0];
        float* y = outputs[0];
        const std::size_t total = static_cast<std::size_t>(frames) * static_cast<std::size_t>(channels_);
        for (std::size_t i = 0; i < total; ++i)
            y[i] = x[i] * gain_;
    }

    double state(const char* name, int channel) const override
    {
        (void)channel;
        if (std::string_view(name) == "gain")
            return gain_;
        return 0.0;
    }

private:
    int channels_ = 1;
    float gain_ = 0.5f;
};

} // namespace

OPAQUE_MODULE(cpp_gain)
```

`info()` describes the module: name and doc, ports, parameters, figures. The tables are `static`, so
`info()` returns pointers into storage that outlives the call — that is what module.h requires.

`process` reads `inputs[0]` and writes `outputs[0]`; each port is one buffer, interleaved by channel.
`setParam` stores the gain; the value already arrived clamped to `0..1`. `state` feeds a `figure state`
scope while the patch plays (see "Figures"). The last line, `OPAQUE_MODULE(cpp_gain)`, names the class and
exports the entry points the app loads.

## The rules

- A module's buffers are one per port, interleaved by channel: the sample of `frame` on `channel` is at
  `[frame * channels + channel]`.
- Inputs are read before any output is written, so an input and an output may alias.
- `prepare()` may allocate. `process()`, `setParam()` and `reset()` run on the audio thread: no allocation,
  locks or waiting.
- `setParam` receives values already clamped to the declared range.
- NaN or infinity silences the module until it is reset (as with opx).
- `info()` returns pointers into static storage.
- The file ends with `OPAQUE_MODULE(ClassName)`.
- The interface version is `OPAQUE_MODULE_API` (1). A module built against another version is refused when it
  is loaded.

## Figures

A module declares figures in `info()`, exactly as in `opaque/module.h`:

| kind    | target                        |
|---------|-------------------------------|
| wave    | an output port                |
| spectrum | an output port              |
| state   | a module-level state name     |
| response | empty (no target)           |

`wave` and `spectrum` plot an output port from the last render.

`state` plots a module-level state while the thread plays: `state(name, channel)` is read once per block and
drawn as a live state scope. Return 0.0 for names the module does not track.

`response` is the frequency response; it is drawn in a later step (M19's analysis). Declare it with an empty
target.

## Building and using it in Opaque

File > New C++ module creates the folder from a template and opens `name.cpp`.

Saving the file (Ctrl+S) builds it with the compiler found on the machine: Visual Studio's C++ tools on
Windows (found with vswhere), `c++` elsewhere. Build output appears in the Console.

A module that builds appears in Modules under "My modules". Drag it onto the patch.

Saving again rebuilds it, and every node using it switches to the new build while it plays.

File > Build C++ module (Ctrl+B) builds the open module without changing it. Each build gets a new file
name, so a playing node crossfades to the new build instead of stopping.

## Several files and libraries

A module folder can contain multiple source files and use external libraries. The layout is:

```
name/
  name.cpp           # entry point (must exist)
  name.h             # optional headers in the module folder
  src/               # additional .cpp/.cc/.c files (recursive)
    gain.cpp
  include/           # header-only libraries (added to include path automatically)
    dsp/
      biquad.h
  build.txt          # optional build configuration (see below)
  lib/               # compiled libraries (referenced from build.txt)
  bin/               # runtime DLLs (referenced from build.txt)
```

**Sources** compiled are `name.cpp` plus every `.cpp`, `.cc`, `.c` directly in the module folder and in `name/src/` (recursively), sorted by path for stable builds.

**Include path, in order:**
1. The generated folder holding `opaque/module.h`
2. The module folder (`name/`)
3. `name/include/` if it exists
4. Every `include:` path from `build.txt` (relative to the module folder)

**Header-only libraries:** Drop them into `include/` (or any folder listed in `include:`). They are found because `name/include/` is on the include path.

**build.txt** (optional, in the module folder). One `key: value` per line; `#` starts a comment; blank lines ignored. Keys may repeat. Relative paths are relative to the module folder.

| Key       | Meaning |
|-----------|---------|
| `include: path` | Add `path` to the include path. |
| `define: NAME` or `define: NAME=value` | Preprocessor define. |
| `libdir: path` | Add `path` to the library search path. |
| `lib: name` | Link a library. On MSVC `name.lib` (`.lib` added if missing); elsewhere `-lname`, or the path as given if it contains a slash or ends in `.a`/`.so`/`.dylib`. |
| `runtime: path` | A DLL / `.so` / `.dylib` the module needs at run time. It is copied next to the built library. |
| `flags: ...` | Extra compiler flags, split on spaces, added last. |

An unknown key is an error: the build fails with `"build.txt line N: unknown key 'x' (use include, define, libdir, lib, runtime, flags)"`.

**Example `build.txt` linking a compiled library and copying its DLL:**

```
# Define used by the module
define: MY_SCALE=2

# Header-only library in include/
include: include

# Compiled library in lib/
libdir: lib
lib: mylib

# Runtime DLL to copy next to the module
runtime: bin/mylib.dll

# Extra warning flags
flags: /W4 /WX
```

No JUCE or other framework is needed: a module needs only `opaque/module.h` and the C++ standard library; any library you can compile can be used.

## Building it yourself

MSVC:

```
cl /LD /std:c++20 /O2 /EHsc /MD /I<include> name.cpp
```

clang or gcc:

```
c++ -std=c++20 -O2 -shared -fPIC -I<include> name.cpp -o name.so
```

`<include>` is the folder holding `opaque/module.h`. The output is a shared library (`.dll` on Windows,
`.so` on Linux, `.dylib` on macOS). Opaque builds into its own folder (`Opaque/Build` in the user's application
data), with a new file name for every build, so a rebuilt module can replace one that is playing.
