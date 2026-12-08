# IEM Plug-in Suite and SPARTA / COMPASS — spatial audio references for Opaque

Studied 2026-11-20 by decompiling the installed binaries (`C:\Program Files\Common Files\VST3`: IEM 21
plugins in `IEM/`, SPARTA/COMPASS/HO-DirAC 34 plugins): strings and C++ type names (RTTI) of AllRADecoder,
BinauralDecoder, RoomEncoder, MultiEncoder, sparta_ambiDEC, sparta_ambiBIN, sparta_ambiENC, compass_decoder.
Both suites are open source (IEM GPLv3; SPARTA GPLv3, built on the Spatial_Audio_Framework). Ideas only;
code below is ours.

## IEM Plug-in Suite (Institute of Electronic Music and Acoustics, Graz)
- **Orders**: up to **7th** (ACN 0–63, 64 channels), AmbiX (SN3D) and N3D.
- **Plugins**: StereoEncoder, MultiEncoder, GranularEncoder, RoomEncoder (image-source room with reflections,
  `ReflectionsVisualizer`, `PositionPlane`), SceneRotator, DirectivityShaper, CoordinateConverter,
  AllRADecoder, SimpleDecoder, BinauralDecoder, ProbeDecoder, DistanceCompensator, EnergyVisualizer,
  DirectionalCompressor, OmniCompressor, MultiBandCompressor, MultiEQ, DualDelay, FdnReverb, MatrixMultiplier,
  ToolBox.
- **Shared design**: every plugin has the same **IOWidget** header (input/output order and normalisation);
  every plugin is fully **remote-controllable over OSC** (`OSCParameterInterface`, an OSC status footer);
  decoders are passed to the audio thread as **reference-counted matrices** (real-time-safe swap).
- **AllRADecoder**: a loudspeaker table (add, rotate, imaginary speakers), a 3D loudspeaker view, an
  **energy-distribution view** on a **Hammer-Aitoff** sphere map (shows where the decoder loses loudness or
  sharpness), max-rE weights, decoder export as a file for SimpleDecoder.
- **EnergyVisualizer**: a sound-field energy map of the ambisonic signal.

## SPARTA / COMPASS / HO-DirAC (Aalto University, Leo McCormack and others)
- **Orders**: SPARTA up to **10th** (121 channels); COMPASS up to 3rd input order.
- **ambiDEC (loudspeaker decoding)**: methods **SAD, MMD, EPAD, AllRAD**; **different methods for low and high
  frequencies** with a transition frequency (dual-band); **decoding order per frequency band** (a 2D slider:
  order against frequency); **max-rE** weighting; imaginary loudspeakers; t-design sampling; AmbiX/N3D/FuMa;
  **binauralise loudspeakers** (hear any speaker layout on headphones through a SOFA HRIR set, with
  diffuse-field EQ).
- **ambiBIN (binaural decoding)**: methods **LS, SPR, TA, MagLS** plus the **TAC** diffuse-covariance
  constraint; max-rE; HRIR pre-processing (diffuse-field EQ, phase simplification); SOFA files; head rotation.
- **COMPASS (parametric)**: estimates direct sound and ambience in each frequency band and renders them
  separately — a balance knob between linear ambisonic decoding and the parametric result, ambience modes;
  plugins for decoding, binaural, 6DoF, upmixing, spatial editing (`spatedit`), tracking, gravitator,
  sidechain. HO-DirAC: higher-order parametric decoding.
- Others: ambiENC, ambiRoomSim, array2sh (microphone-array encoding), beamformer, binauraliser (+ near-field),
  decorrelator, dirass, matrixconv, multiconv, panner (VBAP), powermap and sldoa (direction maps), rotator,
  spreader, 6DoFconv, pitchShifter, ambiDRC.

## What Opaque takes (step 10)
| Reference | Opaque |
|---|---|
| IEM 7th order (64 ch), SPARTA 10th (121 ch) | **10th order, channel cap 128** (decided 2026-11-20, Q190) |
| IOWidget on every plugin | every spatial object shows its order and normalisation in its card header |
| OSC remote control of every parameter (IEM) | every Opaque parameter is OSC-addressable (Q26), the same for spatial ones |
| reference-counted decoder matrices | decoders built off-thread and swapped atomically (the live engine's hand-over pattern) |
| SAD, MMD, EPAD, AllRAD; dual-band; max-rE; imaginary speakers | `decode` methods: AllRAD (default), EPAD, MMD, SAD; dual-band with a crossover; max-rE; imaginary speakers added automatically below the layout |
| decoding order per frequency band | an order-per-band curve (advanced) |
| binauralise loudspeakers | `out` binaural can render *the speaker layout* (virtual speakers) or *the ambisonic signal* |
| LS, SPR, TA, MagLS + TAC; SOFA; diffuse-field EQ | binaural methods: **MagLS + TAC (default)**, LS, TA; SOFA loading; diffuse-field EQ |
| energy-distribution view (Hammer-Aitoff) | the decoder's quality map on a sphere projection: loudness and spread per direction |
| COMPASS parametric decoding / upmixing | a parametric decoder and upmixer for low-order material (question Q193) |
| RoomEncoder (image sources) | a room/reflection encoder |
| array2sh (microphone arrays) | encoding from microphone arrays (question Q194) |

## Code sketch (ours): max-rE weights for order N (3D)
```cpp
// Per-order gains that maximise the energy vector; multiply each order's channels before decoding.
// Approximation from the largest root of the Legendre polynomial P_{N+1}: rE = cos(137.9° / (N + 1.51)).
std::vector<double> maxReWeights(int order) {
    const double rE = std::cos(137.9 * M_PI / 180.0 / (order + 1.51));
    std::vector<double> w(order + 1);
    for (int n = 0; n <= order; ++n) w[n] = legendreP(n, rE);   // our own Legendre evaluation
    return w;
}
```
