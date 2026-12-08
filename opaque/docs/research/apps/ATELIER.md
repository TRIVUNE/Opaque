# GRM Tools Atelier — how it works and what Opaque takes

Studied 2026-11-20: driving the app (demo mode) and reading its executable's strings and C++ type names
(RTTI: 95 classes in namespace `grm`). Behaviour and structure only; nothing copied. The code below is ours,
written to show how Opaque would build each idea.

## What it is
A standalone (JUCE) app for live sound transformation: a chain of **modules** played with **cursors**,
sliders, **presets 1–8**, **randomize**, **morph**, and **modulators** wired to any control. Multichannel up
to 64 channels (channel names go to "Ambisonic 63": ambisonics up to 7th order), recording, MIDI learn.

## Observed UI
- **Picker**: a grid of 8 module tiles — play, gen, comb, band, pitch, time, gain, viz. Inserted with "+"
  buttons left/right of an existing module (a serial chain).
- **Module card**: close, expand, title, power (bypass); a large **display with cursors** (draggable points
  on a 1D/2D area, a cursor list with add/delete); then labelled sliders in two columns; bottom row:
  **presets 1–8** and a **dice** (randomize).
- **grmplay** extras: transport (play, stop, loop), a file selector with ‹ › (previous/next file in the
  folder), record, save, open; "Drag file or press record"; playheads.
- **Modulators** live in a separate area (bottom left), each a small card; picker: **agitation** (random),
  **peak** (envelope follower), **control** (a drawn/stepped curve; "macro-control with smoothing and
  looping"; one control drives several destinations). Each has a record button (record a gesture).
- **Sliders**: hover shows a value bubble ("50%"); hint bar lists modifiers — Ctrl = elastic (springs back),
  Shift = precision, Alt+wheel = step, R = randomize, right-click menu → Randomize (R), **Lock**, **Learn
  MIDI**.
- **Hint bar** (bottom): bold name + one-line description of whatever is under the mouse.
- **Global strip** (right edge): input/output meters, **Morph time**, a random-amount slider, randomize-all,
  a curve button, a menu, a big **record** button.
- **Bottom bar**: undo/redo, settings, zoom, info, a wires/network view toggle, randomize-all, the patch name
  with ‹ › to step through patches in the folder, open/save/new.

## Multichannel handling (observed 2026-11-20 — the user prefers it to Max's)
- **Set once, everywhere**: the channel count is the set of **active output channels** chosen in the audio
  settings (checkboxes per device channel). Every module in the chain is that wide automatically — no
  channel wiring, no per-object channel setting.
- **Voices spread over channels**: voice-producing modules (gen's generators, play's playheads) have a
  **Spread** per voice (in the cursor list: Pitch, Spread, Gain per generator) plus a module-wide **Spread**;
  spread distributes the voices across the output channels.
- **One colour per channel, everywhere** (the channel palette): channel 1 teal, channel 2 red, … Voices in
  the cursor display take the colour of the channel they sound on; meters, spectra and scopes draw each
  channel in its colour.
- **Channel chips on every display**: a grey chip (the sum) followed by one coloured chip per channel; click
  to show or hide each, so a 16-channel spectrum can show only channels 3 and 7, or the sum.
- **Readouts per channel**: the scope cursor reads "Channel 1 = 0.0324 / Channel 2 = 0.1537"; per-channel dB
  numbers above the meters.
- Up to **64 channels**, with ambisonic channel names (W, X, Y, Z, 4…63) when the layout is ambisonic.
- Audio settings popover: "Feedback loop: Mute audio input", device type, output with **Test** (test tone),
  input with a meter, active channels as checkboxes, sample rate, buffer size shown in samples **and** ms,
  MIDI inputs and output.

## Architecture (from type names)
| Layer | Classes (ours paraphrased) | Meaning |
|---|---|---|
| Documents | `Document` → `ModulatedDocument` (connections) → `MappedDocument` (MIDI mappings) → `UnitDocument` (snapshots) → `GraphDocument::Modules` | the patch is a stack of document layers, each adding one concern |
| File versions | `Version_0_1_to_0_2_Converter` … `Version_1_0_1_to_1_0_2_Converter` | a chain of one-step converters upgrades old files on load |
| Parameters | `FloatParameter` (with ramps), `ChoiceParameter`, `BoolParameter`, `SmoothedParameter`, `ModulatedFloatParameter`, `MappableParameter` (+ `AssignmentLearner`), `AutomationParameter` | every parameter can be smoothed, modulated, MIDI-mapped and automated |
| Controls | `ModulatableControl`, `RandomizableControl`, `MappableControl`, `DoubleSlider` (range), `MultiSlider`, `Slider::Popup` | each control mixes in abilities |
| Modulation | `ModulationSource` (+ `Instance`, `ParameterLink`), `ModulationWire`, `ModulationHandle::ConnectingWire`, `ModulationBubble`, `ModulationsIndicator::ColoredDot`, `Cursors::GhostCursor` | sources have per-voice instances; wires drawn from a handle; coloured dots show which sources act on a control; a ghost cursor shows the modulated value |
| Modules | `play`, `gen`, `comb`, `band`, `pitch`, `time`, `gain`, `viz`; modulators `control`, `agitation`, `peak` — each with `Processor`, `Editor`, `CursorArea`, visualizers (`time::ImpulseResponseVisualizer`, `band::ResponseVisualiser`, `gen::WaveshapeVisualiser`) | one namespace per module: DSP, editor, cursor area, display |
| Snapshots | `UnitSnapshotArea`, `UnitSnapshotController` | presets 1–8 per module |
| Views | `viz::SpectrumAnalyzerComponent`, `OscilloscopeComponent` (threshold cursor), `CorrelationMeterComponent`, `AutocorrelationComponent`, `SpectrogramComponent`, `MeasureHud` (floating measurement readout) | analysis displays |
| Recording | `play::Recorder` (feeds scopes), `RecordProcessor`, `RecordingsListBox` | record input/output; list of recordings |
| Layout | `ResponsiveDesign::ContainerComponent`, `StretchableSeparator`, `ZoomAndPanDragger` | resizable, responsive panels |

## Decompiled (Ghidra, 2026-11-20; targeted)
- **Saved format**: patches are JUCE `ValueTree`s. Property names seen in the binary: `morph_time`,
  `randomize`, `random_amount`, `snapshots`, `snapshot`/`snapshot_N`, `interpolator`, `morph_`.
- **Version converters** (`Version_X_to_Y_Converter::performConversion(ValueTree&) → optional<String>`):
  each returns either nothing (success) or an error text. The 0.7→0.8 converter is a **visitor by node
  type**: it walks the whole tree and applies one small edit to every node of type `GRMAgitation` and another
  to every `interpolator` node. Converters are chained one version step at a time.
- The commands with their hint texts ("Randomize control" / "Randomizes control under mouse cursor",
  "Randomize all colors") are registered in one large table function (11 KB); the global strip with
  `morph_time` / `random_amount` is built in a 37 KB function — not decompiled further (UI construction).

## What Opaque takes (and where it goes in the plan)
| Idea | Opaque | Step |
|---|---|---|
| Layered document (base → modulation → mapping → snapshots) | ThreadDocument gets the same layers as separate parts of the file | 3 |
| One-step version converters | the compatibility rule: `vN → vN+1` converters run in order on load | 15 (start now) |
| Parameter abilities (smoothed, modulated, mappable, lockable, randomizable) | one `ParamState` per parameter with these flags | 3, 4 |
| Modulators with per-voice instances; wires from a handle; coloured dots; ghost cursor | M18 modulators in step 3 | 3 |
| Gesture recording into a control modulator | "record" on a control modulator | 3 |
| Cursor areas (2D displays with draggable points) | module card displays (M18) | 11 |
| Slider modifiers: Ctrl elastic, Shift precision, Alt+wheel step, R randomize, right-click Lock / Learn MIDI | all sliders and number boxes | 3 |
| Hint bar with bold name + description + modifier keys | exists; add modifier list | 3 |
| ‹ › to step through files/patches in the same folder | file selector and patch name | 3 |
| Global strip: meters, morph time, random amount, randomize-all, record | status bar + Modules view strip | 3 |
| Ambisonics to 7th order, 64 channels | step 10 (and after 1.0 for 7th order) | 10 |
| Measurement HUD (floating readout of a cursor/value) | figures and probes | 8, 9 |

## Code sketches (ours)

A parameter with Atelier's abilities, smoothed on the audio thread:
```cpp
// One parameter's live state: base value from the UI, modulation from sources, smoothing per block.
struct ParamState {
    float base = 0.0f;              // set by the slider / preset / morph (message thread, atomic in practice)
    float modulation = 0.0f;        // sum of modulator contributions, in normalised units
    bool locked = false;            // excluded from randomize and morph
    int midiCc = -1;                // learned controller, -1 = none
    float smoothed = 0.0f;          // audio thread only

    float target(float lo, float hi) const {
        const float n = std::clamp(base + modulation, 0.0f, 1.0f);
        return lo + n * (hi - lo);
    }
    // Linear ramp over one block avoids zipper noise without per-sample allocation.
    void fillRamp(float* out, int frames, float lo, float hi) {
        const float to = target(lo, hi), step = (to - smoothed) / float(frames);
        for (int i = 0; i < frames; ++i) out[i] = (smoothed += step);
    }
};
```

Randomize and morph that respect locks (presets 1–8 already exist in `graph/presets.h`):
```cpp
// Morph from the current values towards preset `to` over `seconds`; locked parameters stay put.
void startMorph(Module& m, const Preset& to, double seconds) {
    for (auto& [id, p] : m.params)
        if (!p.locked) m.morph.push_back({id, p.base, to.value(id), seconds});
}
void randomize(Module& m, Random& rng, float amount /*0..1 from the global strip*/) {
    for (auto& [id, p] : m.params)
        if (!p.locked) p.base = std::clamp(p.base + amount * (rng.uniform() * 2.0f - 1.0f), 0.0f, 1.0f);
}
```

Version converters chained on load (the compatibility rule); each one visits nodes by type, as Atelier's do:
```cpp
// Each converter upgrades exactly one version; loading runs them in order. Newer files are refused.
using Converter = void (*)(Json& doc);
static const std::array<Converter, 2> upgrades = { &v1_to_v2, &v2_to_v3 };
constexpr int currentVersion = 3;

Result<Json> loadThread(Json doc) {
    int v = doc.value("version", 1);
    if (v > currentVersion)
        return Error("Made with a newer Opaque (format " + std::to_string(v) + "). Update Opaque to open it.");
    for (; v < currentVersion; ++v) upgrades[v - 1](doc);
    doc["version"] = currentVersion;
    return doc;
}
```

Slider modifiers:
```cpp
// Shift = fine, Ctrl = elastic (returns to where the drag started), Alt+wheel = one step.
void ParamSlider::mouseDrag(const juce::MouseEvent& e) {
    const double scale = e.mods.isShiftDown() ? 0.1 : 1.0;
    setNormalised(dragStartValue + scale * e.getDistanceFromDragStartX() / getWidth());
}
void ParamSlider::mouseUp(const juce::MouseEvent& e) {
    if (e.mods.isCtrlDown()) animateTo(dragStartValue);       // elastic
}
void ParamSlider::mouseWheelMove(const juce::MouseEvent& e, const juce::MouseWheelDetails& w) {
    if (e.mods.isAltDown()) setNormalised(getNormalised() + (w.deltaY > 0 ? 1 : -1) * stepSize);
}
```
