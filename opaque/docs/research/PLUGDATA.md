# plugdata: what it does and how (observed)

Observed 2026-11-20 by driving plugdata v0.9.3 (based on Pd 0.55.2; libraries ELSE, cyclone, Gem, heavylib,
pdlua) on Windows, light theme. Behaviour and layout only: plugdata is GPL, nothing is copied.
Still to research: hardware export (Heavy/compiled mode, Daisy, toolchain install), edit/run/presentation
modes in detail, the documentation browser, palettes. See also [COMMUNITY.md](COMMUNITY.md).

## Window
- **Start screen** ("Welcome to plugdata"): two large cards, New Patch / Open Patch…, and top tabs Home /
  Library. Search icon at the top right.
- **Top bar**: menu (≡), undo, redo, add-object button; centred **mode switch** with three icons: Edit
  (pencil), Run (crossed pencil = locked), Presentation (easel). Right: a plug icon (plugin/DSP state), window
  buttons.
- **Tab bar** under it: "+" for a new patch, one tab per patch ("Untitled-1*", `*` = unsaved), close ×.
- **Left edge**: vertical text tabs for object palettes — Generators, Filters, Effects, Extra, and "+" to add
  a palette.
- **Right sidebar** with an icon strip on its far right: Console (>_), Documentation (i), Automation
  Parameters (sliders), Search, and below a separator the Inspector toggle (wrench).
- **Status bar** (bottom): zoom "100% ▾", recentre, snapping (magnet ▾), overlays (eye ▾); on the right a
  command line ("osc~ >" — aimed at the selected object), CPU "1%", a MIDI/activity indicator, master volume
  slider, **Limit ▾** (output limiter), **1x** (oversampling), and the **DSP power** button.

## Objects and cords
- **Ctrl+1** places an object box at the mouse; you type its name.
- **Completion while typing the name**: the best match is completed in grey inside the box ("os|c.format");
  below, a list of matches, **fuzzy** ("hslider" also offers slide~, slice, glide~). Each row: a badge for the
  kind (blue "pd" = control object, orange "~" = signal object), the name in bold, "–", a one-line description.
  The list is resizable (corner handle). Enter accepts the highlighted match.
- **Argument help while typing arguments**: after "osc~ ", the popup shows each argument: type in bold,
  meaning, default ("float – initial frequency value in Hz (default: 0)").
- Boxes: rounded, light fill, thin border; selected box gets blue corner handles.
- **Ports coloured by kind**: signal ports orange, control ports blue; drawn as small half-discs on the box edge.
- **Cords**: signal cords dashed. While dragging a cord, hovering an inlet shows its description as a tooltip
  ("signal: signal output to sound card").

## Inspector
- Toggled by the wrench icon; it docks **under** the current sidebar panel (e.g. under Automation Parameters).
- Header "Inspector: <class>" ("Inspector: osc~", "Inspector: hsl") with a **↺ reset** button at the left.
  With nothing selected the header reads "Inspector: empty" and the panel collapses to that bar.
- Properties in **groups shown as rounded cards** with a bold group title above (Dimensions, General, …).
  Rows: label left (grey), value right; pairs side by side ("Size 128 17", "Position 462 156").
- Value editors seen: numbers as plain text, switches as text ("Off"), choices as a button with the current
  value ("Steady on click").
- A text object (osc~) shows only Dimensions (width in characters, position); GUI objects show more groups
  (hsl: Dimensions; General: Minimum, Maximum, Logarithmic, Steady, Receive symbol, …).

## Automation Parameters (plugin)
- A sidebar panel listing the plugin's host-automatable parameters, with "+ Add new parameter".

## Hardware export (from guides and forums, not yet driven by hand)
- plugdata compiles patches with the **Heavy (hvcc)** compiler into C/C++, then builds for Daisy, other
  boards, or audio plugins ([plugdata.org](https://plugdata.org/)).
- **Toolchain**: the first time the compile window opens, plugdata **downloads its own toolchain**
  automatically (an older post put it at about 1.5 GB)
  ([toolchain guide](https://jonwaterschoot.github.io/plugdata-daisy-simple/01_install_setup_plugdata/02_installation_toolchain/02_installation_toolchain.html),
  [Daisy forum](https://community.daisy.audio/t/plugdata-new-pd-environment-that-can-flash-straight-to-daisy/3352)).
- **Compiled mode** (a toggle in the main menu): objects that cannot be compiled are outlined and reported in
  the console, and autocomplete only offers compatible objects.
- **Flashing**: Compile window → target board (e.g. Seed) → export type Flash → put the Daisy in bootloader
  mode → Flash. Known problem: patches larger than the 128 KB internal flash; the answer is flashing to SRAM or
  QSPI with the Daisy bootloader ([Daisy forum](https://community.daisy.audio/t/questions-about-pure-data-on-daisy/4900)).

### How plugdata's exporter is built (read in its source for ideas; GPL, nothing copied)
- **Exporters**: one per target — C++ source, DPF plugins, Daisy, OWL, Pd external, WASM, Unity, FMOD,
  Wwise — sharing a base class; each shows its own settings panel and remembers them in the patch state.
- **Toolchain installer**: the toolchain lives in its own GitHub repository with releases. A small
  `COMPATIBILITY` file maps each plugdata version to the toolchain version it needs (unknown versions get the
  newest). One archive per OS is downloaded and unpacked into the app-data folder with a `VERSION` file; the app
  asks once per session whether it is outdated. On Windows it also installs the USB driver needed for flashing.
- **Daisy settings**: target board — Official: Pod, Petal, Patch, Patch.Init(), Field, Desktop Devkit,
  Eurorack Devkit, Pedal Devkit; Community: Versio, Terrarium, Hothouse, Simple Touch; or "Custom JSON…" (a
  board file). Then USB MIDI on/off, debug print, block size, sample rate, **patch size** (Small, Big, Big +
  SDRAM, Huge, Huge + SDRAM, Custom Linker… with a linker file and app type NONE / SRAM / QSPI). Export type:
  Source code, Binary, Flash, Flash Bootloader. Settings that do not apply are disabled, not hidden.
- **Flashing** runs Electrosmith's own `make` targets (libDaisy) and `dfu-util` — **not PlatformIO**. dfu-util
  returns exit code 2 even on success, so the exporter scans its output for known error lines ("No DFU capable
  USB device available", "More than one DFU capable USB device found!", USB errors) to decide.
- **Compiled mode** uses a list of about 230 objects that the compiler supports.

**Opaque takes:** a separate versioned toolchain repository with a compatibility map; download on first use
with progress; the USB driver on Windows; board presets + custom board files; memory-size presets that hide
linker details; export types (source / binary / flash / bootloader); disabled-not-hidden settings; error
detection by output, not exit code; a list of board-compatible objects driving compiled mode.

## PlatformIO and Daisy (checked 2026-11-20)
- PlatformIO has a board definition `electrosmith_daisy` (platform `ststm32`, STM32H750, upload by ST-Link)
  ([PlatformIO docs](https://docs.platformio.org/en/stable/boards/ststm32/electrosmith_daisy.html)).
- **Electrosmith does not support PlatformIO officially**; libDaisy has no PlatformIO library definition;
  community projects add their own `library.json` and flag scripts, and report build errors in USB and
  peripheral sources ([Daisy forum](https://community.daisy.audio/t/platformio-electrosmith-libdaisy-build-issues/3885),
  [libDaisy #216](https://github.com/electro-smith/libDaisy/issues/216),
  [template](https://github.com/benishor/daisy-seed-pio-test)).
- **Consequence for Opaque:** "Daisy works without errors" and "PlatformIO is the base" conflict. Options:
  (a) Daisy through Electrosmith's own toolchain (arm-none-eabi-gcc + libDaisy make + dfu-util), downloaded
  in-app like plugdata; PlatformIO for every other board. (b) Daisy through PlatformIO with our own maintained
  libDaisy package and CI builds. **Decision needed from the user.**
- **Fact (2026-11-20):** this machine already has Electrosmith's **DaisyToolchain** installed at
  `C:\Program Files\DaisyToolchain` (on PATH): `arm-none-eabi-gcc` 10.2.1 (GNU Arm Embedded 10-2020-q4),
  `dfu-util` 0.10, OpenOCD and gdb. Option (a) can be tested here without any download.

## Max 9 vs plugdata, for Opaque
| Topic | Max 9 | plugdata | Opaque (proposal) |
|---|---|---|---|
| Inspector place | right sidebar, own panel | under the current sidebar panel | right sidebar, own panel (Max) |
| Inspector layout | striped table, categories, tabs Basic/Layout/Recent/All, filter | cards per group, no tabs, no filter | Max's table, tabs and filter |
| Modified value | "•" before the label | (not seen) | "•" (Max) |
| Reset | (per row, not seen yet) | ↺ for the whole object | both: ↺ per object, reset per row |
| Object creation | type in a box; Object Explorer | type in a box; fuzzy list with kind badges and descriptions; argument help | plugdata's fuzzy list + argument help |
| Modes | Ctrl+E lock, presentation | segmented Edit / Run / Presentation in the top bar | Max's shortcuts + plugdata's visible switch |
| DSP / output | ezdac~ / Audio Status | power button, volume, limiter, oversampling in the status bar | plugdata's status bar + `out` object |
| Port colours | signal cords striped yellow/grey | orange signal, blue control | keep per-kind colours (audio, spectral, data) |
