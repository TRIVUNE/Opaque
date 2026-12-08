# opx — Opaque's DSP language (design draft)

*Name: opx (Opaque expressions), files `*.opx`. Status: v1 core implemented (2026-11-17), see below; the rest of
this page is the target design.*

One language for everything:
* **Modules**: every built-in module is an opx source file the user can read, copy and change (from M15).
* **Code nodes**: write DSP inside a patch and hear it while typing.
* **Patches**: the text patch format is the same language (a `patch` block wiring modules together).
* **Export**: the compiler turns a patch into plain C++ (and plugins); the same source runs in the app.
* **Documentation**: doc comments and parameter declarations become the reference page.

## What works now (v1 core)
Code: `engine/src/opx/` (syntax, compiler, runtime), API `engine/include/opaque/opx/opx.h`, tests
`tests/engine/test_opx.cpp`. In the app and CLI: the **Code effect** (`code`) and **Code generator**
(`code-generator`) processes take a module's source and `name=value` settings. In the app, selecting one opens
the **code node** editor in the inspector: opx with colours, compiled a quarter second after typing pauses, a
problem marked at its line and described underneath (a source that does not compile stays in the editor as a
draft; the node keeps its last working source). The module's `param`s become sliders (their `///` comments show
in the help bar) that write the node's settings, and with *Thread > Render after every change* (on by default)
each edit is rendered and played about 0.3 s later. With **Live** (F6) the thread plays in real time instead: settings
reach the running module at the next block, and new code crossfades in over 20 ms without restarting the sound.

* **Modules**: `in`/`out` audio ports, `param name: unit = default in lo..hi [log] [smooth 10ms]`, `state`,
  `figure` declarations, one `process` block; `///` doc comments on the module, ports, params and figures
  become ModuleInfo (for the app and docs).
* **Figures**: a module names what the app should draw of it: `figure wave out`, `figure spectrum out`
  (an output port), `figure state low` (a module-level state), or `figure response` (no target). The `///`
  comment above a figure is its caption; the Figures panel draws the wave and spectrum kinds from the last
  render, and while the thread plays, the live figures draw each declared state as a scope (read once per
  block from the running instance, `Program::stateSlot` / `Instance::state`). The module's reference page
  lists its figures. Response figures are declared now and drawn in a later step (M19's analysis).
* **Statements**: `let`, `=`, `+=` `-=` `*=` `/=`, `if … else if … else`, function calls; functions
  `fn name(a, b: unit = default) { …; return x }` with named and default arguments.
* **Expressions**: `+ - * / %`, comparisons, `&& || !`, numbers with units (`10ms`, `2s`, `440Hz`, `1.5kHz`).
* **Built in (native)**: sin cos tan asin acos atan atan2 sinh cosh tanh exp log log2 log10 sqrt abs floor ceil
  round trunc sign min max pow select, `noise()`, `delay(x, time, max: 1s)`; names pi tau e true false
  samplerate blocksize channel channels elapsed.
* **Built in (written in opx, the prelude in `compiler.cpp`)**: clamp mix db gain_to_db mtof ftom wrap fold
  smoothstep prev phasor sine saw square triangle dc_block smooth spread.
* **Semantics**: every function call is inlined, so each call site has its own `state`; `if` computes both
  branches and selects per sample (no jumps, so the cost per sample is fixed); constants are folded, values that
  depend only on params, sample rate or channel run once per block, the rest per sample; code that reaches no
  output is removed. All maths in 64-bit double. Multichannel: a module runs on every channel of its input.
  NaN or infinity silences the module and reports it; denormals in state are flushed.
* **Speed**: the block interpreter runs the filter in *A taste* on 60 s of stereo in under a second (about
  60 times real time on one core). Native code generation (M17) is the step to hand-written C++ speed.
* **Not yet**: `control`/`spectral`/`event` ports, `for` loops, `buffer`, `patch` blocks, C++ export (M12).

## Goals
1. **Readable first.** A newcomer reads a module and understands it; no hidden magic.
2. **Real-time safe by construction.** No allocation, no unbounded loops, no locks in processing code; the
   compiler rejects what cannot run in real time.
3. **One source, identical results** live, rendered offline and exported (up to floating-point rounding).
4. **Multichannel without effort.** Code is written for one channel and expands over N channels.
5. **Small.** A few dozen built-ins; everything else is library code in opx.

## A taste

```opx
/// A resonant low-pass filter with soft saturation.
/// @example  noise -> drive_lowpass(cutoff: 800, resonance: 0.7) -> out
module drive_lowpass {
    in  x: audio
    out y: audio

    /// Cutoff frequency.
    param cutoff: Hz = 1000 in 20..20000 log smooth 10ms
    /// Resonance; near 1 the filter rings.
    param resonance = 0.3 in 0..0.99
    /// Drive before the filter.
    param drive: dB = 0 in 0..36

    // state persists from sample to sample (one copy per channel)
    state low = 0
    state band = 0

    process {
        let f = 2 * sin(pi * cutoff / samplerate)
        let q = 1 - resonance
        let input = tanh(x * db(drive))
        low  += f * band
        let high = input - low - q * band
        band += f * high
        y = low
    }
}
```

Stateful helper functions get their own state at every place they are called:

```opx
fn smooth(x, time: s) {
    state y = x
    y += (x - y) * (1 - exp(-1 / (time * samplerate)))
    return y
}
```

A patch is the same language:

```opx
patch shimmer {
    layout: ring(8)                       // the patch's speaker layout
    src   = input(1)
    grains = granulator(src, density: 12, pitch_random: spread(0, 7))   // a different value per channel
    verb  = echo_cloud(grains, echoes: 40)
    out <- mix(src, verb, 0.4)
}
```

## Concepts
* **Ports**: `in`/`out` with a kind: `audio` (per sample), `control` (per block), `spectral` (frames of bins),
  `event` (notes, triggers, OSC; later).
* **Parameters** declare unit, default, range, scale (`log`), smoothing and automation; the app builds controls,
  the docs build the parameter table, export builds the plugin parameters.
* **Rates** (inferred, can be written): `const` (compile time), `init` (once at start), `control` (once per block),
  `audio` (per sample). Work moves to the slowest rate that is correct.
* **State**: `state` variables persist across samples; `prev(x)` is the previous sample; `delay(x, time)` a
  delay line; `buffer` names a sound buffer shared with the patch (record, play, read with interpolation).
* **Multichannel expansion**: a module written for one channel runs once per channel of its input. `channel`
  and `channels` give the index and count; `spread(center, width)` (and `spread_list`, `spread_random`) give
  each channel its own value; `mix`, `split`, `pan_n`, `rotate` change channel counts explicitly.
* **Spectral blocks**: `spectral { … }` runs once per analysis frame with `magnitude[k]` / `frequency[k]`; the
  compiler wraps it in a streaming analysis/resynthesis with a known latency.
* **Safety built in**: denormals are flushed, NaN/inf are caught per block (the node goes silent and reports),
  loops must have compile-time bounds.

## Compiler pipeline
`source → parse → names, types, rates, units → SSA IR → back ends`
* **Block interpreter** (M11): executes the IR over whole blocks of samples (vectorised operations), fast
  enough for live use and instant to compile.
* **C++ emitter** (M12): one self-contained class per patch (`prepare`, `process`, `reset`, parameter table),
  plus Opaque's MIT-licensed runtime for FFT, buffers and resampling.
* **Native emitter** (M17): our own x86-64/arm64 code generator for the heaviest patches.

## Built-in vocabulary (target for v1)
math and conversions (`db`, `mtof`, `ftom`, `clamp`, `wrap`, `fold`, `mix`, `smoothstep` …); state
(`state`, `prev`, `delay`, `accum`, `counter`, `latch`, `sample_hold`, `change`); oscillators (`phasor`,
`sine`, `saw`, `square`, `triangle`, `noise`, `train`); buffers (`read`, `write`, `lookup`, `wave`);
multichannel (`channel`, `channels`, `spread*`, `mix`, `split`); time (`samplerate`, `blocksize`, `elapsed`);
spectral (`fft_size`, `hop`, `bin_frequency`); safety (`dc_block`, `fix_denormal`).

## Ideas we take, and from where
Ideas and concepts only; no code, grammar or library is copied.

| Language / system | Idea opx takes |
|---|---|
| gen~ (Max) | per-sample code compiled from a patch; history/delay/buffer as the core state primitives; export to C++ |
| Faust | parameters declared in code become the UI automatically; compile one source to many targets |
| SuperCollider | multichannel expansion: one description, N channels |
| Csound | explicit rates (init / control / audio) |
| Vult | stateful functions whose state belongs to each call site |
| Cmajor / SOUL | processors with typed ports wired into graphs; real-time safety enforced by the language |
| Max / Pure Data | patches as dataflow graphs; help patches next to every object's reference |
| GRM Tools Atelier | a few rich modules with per-voice parameters spread over many speakers |
