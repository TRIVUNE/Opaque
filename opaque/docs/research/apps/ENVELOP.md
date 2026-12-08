# Envelop for Live (E4L) — ambisonic production toolkit, and what Opaque takes

Studied 2026-11-20 from `C:\Users\Rog\Downloads\EnvelopForLive-master` (GPLv2; Max for Live devices,
patchers, gen code, decoders; 26 devices). GPL: ideas only, nothing copied. Code below is ours.

## Architecture
- **One ambisonic bus**: every source track encodes into **3rd-order ambisonics (16 channels)** and sends
  to one **Master Bus**; effects work **in the ambisonic domain**; the Master Bus decodes once for the output.
  Changing the venue = changing the decoder, never the mix.
- **Master Bus**: ambisonic order, AmbiX or FuMa, decoder choice — **Binaural (default, for headphones)**,
  5.1, 5.1.2, 7.1, 7.1.4, Auro-3D 9.1 and 13.1, custom angles, venue decoders — input gain, a **limiter with
  ceiling**, a **master recorder** (4 or 16 channels, bit depth, format), output routing, "Monitor 1+2",
  OSC out of source positions, LED setup, tempo sync, a **safety gate** on the bus.
- **Decoders** made with the Ambisonic Decoder Toolbox: **two-band** (energy-matched "rV" below the crossover,
  "max-rE" above), with **near-field compensation**, AllRAD and pseudo-inverse designs per venue layout.
- **Sources**: Mono, Stereo, Quad, Omni, Multi (16 sources, each az/el/radius/active, with LFOs) and the
  **Source Panner** — coordinates **polar (azimuth, elevation, radius) or cartesian (X, Y, Z)**, **spread per
  axis** (azimuth/elevation spread or X/Y/Z spread = source width), mono/stereo, OSC-controllable position.
- **Ambisonic-domain effects**: HOA Transform (**yaw/pitch/roll rotation** + **per-order gain** 0–3 for
  focus/blur), Spinner (horizontal spin rate/range, vertical oscillation, elevation limits, radius),
  Spatial Slicer (rhythmic envelopes per measure subdivision with **trigger probability**, placed in space),
  Delay Boids (a **flocking simulation** moving delay taps in space: attract/avoid/repel, speed, neighbours;
  pitch quantised to a scale), Brownian Delay (taps wandering in space), Multi-Delay, AuraVerb, B-Format
  Convolution Reverb, B-Format Sampler.
- **Utilities**: HOA Scope (sound-field view), Meter, Export Utility (stems), Aux Send/Return and **3OA Plugin
  Send/Return/Instrument** (host third-party ambisonic plugins on the bus).
- **Interop**: **ADM-OSC** (standard OSC messages for object positions, shared with other spatial renderers),
  remote rendering on another machine, track sync, LED/lighting control driven by spatial data.
- HRTF: an IRCAM set of measured directions used as virtual speakers for the binaural decoder.

## What Opaque takes (step 10)
| E4L | Opaque |
|---|---|
| one ambisonic bus, decode once at the output | an **ambisonic project layout**: sources encode, effects work in the ambisonic domain, `out` decodes to the chosen speakers or binaural |
| two-band decoders with near-field compensation | decoders: AllRAD + energy-preserving, **dual-band (rV / max-rE) with NFC** as the quality default |
| polar or cartesian coordinates; spread per axis | `pan` takes either coordinate system; **source width per axis** |
| HOA Transform: rotation + per-order gain | ambisonic `rotate` (yaw/pitch/roll) and `focus` (per-order weights) objects |
| Spinner, Spatial Slicer, Boids, Brownian | **spatial generators** as modulators: spin/orbit, probabilistic spatial slicing, flocking, random walk — each drives positions of any sources |
| B-format reverb and sampler | ambisonic convolution reverb and ambisonic file playback |
| master recorder (4/16 ch, AmbiX/FuMa) | `record` writes B-format with AmbiX tags (Q186) |
| ADM-OSC | send and receive object positions as **ADM-OSC** (interop with other renderers and venues) |
| safety gate + limiter with ceiling | `out` safety limiter (Q98) with a ceiling setting |
| venue decoders, remote machine | decoder presets per venue file; rendering on a second machine (after the network design) |
| LED/lighting from spatial data | positions out over OSC/ADM-OSC so lighting software can follow |

## Code sketch (ours): encoding a source into 1st-order AmbiX (ACN order, SN3D)
```cpp
// AmbiX first order: channels W, Y, Z, X (ACN 0..3), SN3D normalisation. Angles in radians.
void encodeFoa(float in, float azimuth, float elevation, float out[4]) {
    const float ce = std::cos(elevation);
    out[0] = in;                                   // W
    out[1] = in * std::sin(azimuth) * ce;          // Y
    out[2] = in * std::sin(elevation);             // Z
    out[3] = in * std::cos(azimuth) * ce;          // X
}
// Higher orders use the real spherical harmonics (ACN index n*n + n + m) with SN3D weights;
// the per-order gains of a "focus" object multiply each order's channels.
```
