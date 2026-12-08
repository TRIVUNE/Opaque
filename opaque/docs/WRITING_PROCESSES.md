# Writing a process

Opaque's processes are our own designs (see the principles in [PROCESSES.md](PROCESSES.md)). Ideas may come
from anywhere, CDP included, but the code, names, parameters and tests are written for Opaque.

## 1. Design it
* What should it do musically, and what would a user want to turn? Choose a few parameters with clear names,
  units (dB, ms, s, Hz, semitones) and ranges, and a default for every one, so a fresh node already does
  something useful.
* One process per idea: variants become a `choice` or a switch, not separate processes. Make parameters
  automatable (`timeVarying`) where changing them over time makes sense.
* Pick an id (kebab-case, stable: thread files store it) and a category from `kProcessCategories`
  (`opaque/process/process.h`).

## 2. Implement it
* Add it to its category's file in `engine/src/processes/` (`level.cpp`, `edit.cpp`, … one register function per
  category, called from `builtin.cpp`). Simple processes are a function plus a spec, registered as a
  `detail::FunctionProcess`; see `common.h` for the helpers:
  `audioSpec`, `numberParam`/`integerParam`/`switchParam`/`choiceParam`/`textParam`, `Random`, `dbToGain`,
  `semitonesToRatio`, `toFrames`, `fadeEnds`, `crossfadeJoin`, `slice`, `readCubic`, `FrameProgress`.
* Automation: read automatable parameters with `params.asBreakpoints(id)` and a `Breakpoints::Reader` per pass
  (times are seconds into the input), or `numberAt(id, t)`.
* Randomness: only through `Random rng(ctx.seed)`, so renders repeat and each node gets its own sequence.
* Long loops: `ctx.progress()` (also lets the user cancel); non-fatal notes: `ctx.warn()`; errors: throw
  `opaque::Error` with a message that tells the user what to change.
* Keep float headroom: don't clip; integer files clip only when written.
* Spectral work: `opaque/dsp/phase_vocoder.h` (`analyse`, `resynthesise`) and `Spectrum` (magnitude/frequency bins);
  spectral transforms take and give spectra (see `spectral_transforms.cpp`), so users chain them between Spectral
  analysis and Resynthesis.
* Generators (no inputs) declare only an output and a `sampleRateParam()`; the graph treats them as sources.
* Shared DSP in `common.h`: `Biquad` (filter responses), `EnvelopeFollower`, `lfoShape`, `cycleStarts` (waveform
  cycles), `normalisePeak`, `monoSum`.

## 3. Test it
* **Properties** in `tests/engine/test_processes.cpp`: what must always hold (lengths, identities such as
  reverse twice = original, energy kept by a pan law, an impulse through a delay, errors for bad input). Every
  process is also run with its defaults by the generic test there.
* **Reference renders** in `tests/reference/cases.json`: one or more commands in `opaque-cli` syntax (without
  `-o`), e.g. `{"id": "pan_moving", "cmd": "pan {tone_mono16} --position 0:-1,0.25:1"}`; `{name}` is a file in
  `tests/fixtures` (made by `opaque-make-fixtures`, `tools/fixtures/make_fixtures.cpp`) and `{spectrum:name}` that fixture analysed into a
  spectral file. Render with
  `opaque-reference tests/reference/cases.json --update --case ID`, then **listen** to
  `tests/reference/expected/ID.wav` and check its length, level and spectrum before committing it. Error cases
  use `"error": "part of the message"`.
* Regenerate the process tables: `opaque-cli list --markdown`, pasted into [PROCESSES.md](PROCESSES.md).

## Conventions
* Sample conversion: full scale = 2^(bits-1) (`io/audio_file.cpp`), so integer files round-trip exactly.
* Mono-only processes set `monoOnly`; the graph runs them per channel. Prefer handling channels yourself when
  that is simple.
* Several inputs: mono is spread to the widest input (`dsp::matchChannels`); sample rates must match.

## Streaming (live) processes
A process that can work block by block (it never needs the whole sound in advance) is written as a `Stream`
(`process/process.h`) and registered with `StreamProcess` (`processes/common.h`): the same code then renders
offline (StreamProcess runs it over the whole sound, plus an optional tail and a whole-sound finish step such as
normalising) and plays live in the live engine. Rules for a stream:
* allocate only in the constructor (sized for the parameter's whole range, e.g. a delay's longest time);
  `setParams()` and `process()` run on the audio thread when live and must not allocate, lock or throw
  (check inputs in the constructor; clamp in setParams);
* `outputChannels()` is fixed when the stream is made: a parameter that changes it must be in the live engine's
  patch signature (`signatureOf` in live.cpp), so changing it rebuilds the patch;
* read time-varying parameters with `Curve` at `frameTime(frame, f, sampleRate)`;
* keep per-channel state per channel and give each channel its own random generator (`channelRandom`);
* whole-sound steps (normalising, end fades, tails) go in the `Finish`/`Tail` hooks: they apply offline only.
`tests/engine/test_live.cpp` checks that every streaming process sounds the same live as offline.

## Processes that need the whole sound, live
A process without a Stream (reverse, time stretch, granular, spectral, edits, normalising, ...) still plays live: the
live engine gives it a **rendered node** (`RenderedNode` in `engine/src/live/live.cpp`).
* If only files, generators and streams feed it, the node and everything before it are rendered with the offline
  renderer (the first time while the patch is built, so it is ready at the start) and played in time with the
  playhead: live and offline are the same. A changed setting is rendered again on a background thread and
  crossfades in.
* If live signals feed it (Audio in, Play buffer), it works on windows of `LiveOptions::windowSeconds` (2 s): each
  window of the live signals is rendered in the background and the newest result plays from its start, looping, a
  window late.
* A streaming process whose `normalise` switch is on is rendered too (the level match needs the whole sound).
Nothing extra is needed when writing such a process: making it a Stream is what lets it run without a window's delay.

