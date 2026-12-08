# Max 9's MSP (audio) objects mapped onto Opaque

Data: Max 9 refpages, msp-ref, 246 objects (mc.* left out: Max's multichannel versions of the same objects;
mcs.* kept). Descriptions are our own words. Opaque ids are from [PROCESSES.md](../PROCESSES.md).

Status: **exists** (Opaque has it; id given) · **partly** (something close; what is missing) · **opx** (a few
lines in an opx code node; no dedicated object yet) · **gap** (missing) · **n/a** (not relevant to Opaque).
Grouped by what the objects do, not by Max's own category labels (those are inconsistent: some objects have
none, some have tag lists).

## Device I/O and DSP control
| Max object | What it does | Status | Opaque / note |
|---|---|---|---|
| adc~ | audio input from the device | exists | `audio-in`; becomes `in` (step 3) |
| ezadc~ | input with an on/off button | partly | `audio-in`; needs a button control |
| dac~ | audio output to the device | partly | Output node; becomes `out` (step 3) |
| ezdac~ | output with a DSP on/off button | partly | `out` with the audio switch (step 3) |
| adoutput~ | which device outputs are in use | gap | `out` channel map (step 3) |
| adstatus | query and set audio settings | gap | audio settings from a patch object |
| dspstate~ | report DSP on/off, rate, block size | gap | — |
| dspstress~ | CPU load of audio | partly | CPU in the status bar (step 3) |
| dsptime~ | time since audio started | opx | — |
| mute~ | silence a subpatch's processing | partly | bypass exists; mute a group is missing |
| pass~ | output silence when muted | partly | bypass |
| sfinfo~ | read a sound file's format | gap | — |
| sflist~ | preload sound file cues | gap | — |
| sfplay~ | play sound files from disk | partly | file Input node; becomes `play` (step 3) |

## Recording and file output
| sfrecord~ | record audio to a file | partly | `record` (exists for buffers; file `record` in step 3) |
| record~ | record into a buffer | exists | `record` |

## Buffers and sampling
| Max object | What it does | Status | Opaque / note |
|---|---|---|---|
| buffer~ | named sample memory | partly | named buffers inside record/play-buffer; no standalone object or editor |
| polybuffer~ | a set of buffers | gap | — |
| info~ | report buffer details | gap | — |
| play~ | play a buffer region by position | exists | `play-buffer` |
| mcs.play~ | several play~ voices, one cable | gap | multichannel voices (step 10) |
| groove~ | looping variable-speed buffer player | partly | `play-buffer` + `varispeed`; no loop points |
| mcs.groove~ | multichannel groove~ | gap | step 10 |
| phasegroove~ | groove~ driven by a phase input | opx | — |
| wave~ | read a buffer by phase (wavetable) | opx | — |
| mcs.wave~ | multichannel wave~ | gap | — |
| 2d.wave~ | two-dimensional wavetable read | opx | — |
| mcs.2d.wave~ | multichannel 2d.wave~ | gap | — |
| index~ | read buffer samples by index | opx | — |
| lookup~ | waveshape through a buffer | opx | — |
| peek~ | read/write single buffer values | opx | — |
| poke~ | write samples into a buffer | opx | — |
| stash~ | hold signal snapshots in memory | gap | — |
| table~ | signal-rate table lookup | opx | — |
| pitchshift~ | pitch shift keeping time | exists | `grain-pitch` / `spectral-transpose` |
| retune~ | pitch detection and correction | gap | pitch tracking (After 1.0) |
| stretch~ | time-stretch a buffer | exists | `spectral-stretch`, `grain-stretch` |
| stutter~ | capture and repeat buffer slices | exists | `stutter` |
| sfizz~ | SFZ sample-instrument player | gap | — |
| capture~ | collect signal values as text | partly | probes (step 9) |
| playlist~ | clip list player UI | gap | — |
| waveform~ | buffer display and editor | partly | preview waveform; no editing |
| plot~ | plot signals or functions | exists | Math panel figures |

## Oscillators and generators
| cycle~ | table sine oscillator | exists | `oscillator` (sine) |
| cos~ | cosine of a phase | opx | — |
| phasor~ | ramp 0→1 (phase) | opx | — |
| saw~ | band-limited saw | exists | `oscillator` (saw) |
| rect~ | band-limited pulse | exists | `oscillator` (square + pulse-width) |
| tri~ | band-limited triangle | exists | `oscillator` (triangle) |
| noise~ | white noise | exists | `noise` |
| pink~ | pink noise | exists | `noise` (pink) |
| click~ | impulse or short pattern | opx | — |
| train~ | pulse train | opx | — |
| kink~ | bend a phase ramp | opx | — |
| oscbank~ | bank of sine oscillators | partly | `harmonics`; no per-partial control |
| ioscbank~ | interpolating oscillator bank | partly | `harmonics` |
| techno~ | step sequencer synth voice | gap | — |
| snowfall~ | random particle generator | partly | `cloud` |
| rand~ | interpolated random signal | opx | — |
| sig~ | number to constant signal | opx | — |
| ramp~ | triggered ramp | opx | — |
| zigzag~ | breakpoint ramp generator | partly | breakpoint automation |

## Envelopes and functions
| adsr~ | ADSR envelope | partly | DSP kit ADSR for C++; no patch object |
| curve~ | curved ramps | partly | breakpoint envelopes |
| line~ | linear ramps | partly | breakpoint envelopes |
| trapezoid~ | trapezoid shape from a phase | opx | — |
| triangle~ | triangle shape from a phase | opx | — |
| seq~ | signal-synced sequencer | gap | — |
| count~ | sample counter | opx | — |
| stepcounter~ | step counter from a clock | opx | — |
| stepdiv~ | divide a step clock | opx | — |
| stepfun~ | step function from a clock | opx | — |
| subdiv~ | subdivide a phase | opx | — |
| swing~ | swing a phase | opx | — |
| twist~ | warp a phase | opx | — |

## Arithmetic and math operators
All are one expression in opx: **opx** for every row. Listed for completeness.
| Objects | What they do |
|---|---|
| +~ -~ *~ /~ !-~ !/~ %~ +=~ | add, subtract, multiply, divide, reversed subtract/divide, modulo, accumulate |
| ==~ !=~ <~ <=~ >~ >=~ | comparisons giving 0 or 1 |
| abs~ sqrt~ pow~ log~ round~ trunc~ | absolute value, square root, power, logarithm, rounding, truncation |
| sin~-family: cosx~ sinx~ tanx~ acos~ asin~ atan~ atan2~ | trigonometry |
| cosh~ sinh~ tanh~ acosh~ asinh~ atanh~ | hyperbolic functions |
| bitand~ bitor~ bitxor~ bitnot~ bitshift~ bitsafe~ | bit operations on sample values |
| atodb~ dbtoa~ ftom~ mtof~ mstosamps~ sampstoms~ | unit conversions (dB, MIDI, ms ↔ samples) |
| scale~ | map one range to another |
| clip~ | limit to a range |

## Filters
| biquad~ | two-pole two-zero filter | exists | `filter` (types); raw coefficients via opx |
| cascade~ | chain of biquads | partly | `filter` (order); no coefficient lists |
| filtercoeff~ | compute filter coefficients | partly | Math panel / DSP kit |
| filterdesign | design filter coefficients | partly | Math panel (step 8) |
| filterdetail | report a filter's response | partly | analyzer (step 8) |
| filtergraph~ | draw and edit a filter curve | gap | inspector/figure editor (step 8/11) |
| lores~ | resonant lowpass | exists | `filter` |
| reson~ | bandpass resonator | exists | `filter` (band) |
| svf~ | state-variable filter (all outputs) | partly | `filter`; one output at a time |
| onepole~ | one-pole lowpass | exists | `filter` |
| allpass~ | allpass delay | opx | — |
| comb~ | comb filter | exists | `comb` |
| teeth~ | comb with separate taps | partly | `comb` |
| cross~ | crossover into bands | gap | — |
| fffb~ | bank of bandpass filters | partly | `harmonic-filter`, `vowel` |
| mcs.fffb~ | multichannel fffb~ | gap | step 10 |
| buffir~ | FIR filter from a buffer | exists | `convolve` |
| hilbert~ | 90° phase pair | gap | — |
| phaseshift~ | allpass phase shifter | opx | — |
| slide~ | log smoothing | opx | — |
| zplane~ | pole-zero plot editor | partly | Math `zplane` plot; no editing |
| rampsmooth~ | linear smoothing | opx | — |
| deltaclip~ | limit the rate of change | opx | — |
| delta~ | difference between samples | opx | — |

## Delays
| delay~ | sample delay | exists | `delay` |
| tapin~ / tapout~ | delay line with many taps | partly | `delay`, `modulated-delay`; no free taps |
| mcs.tapout~ | multichannel taps | gap | step 10 |
| comb~ | (see Filters) | | |

## Dynamics and distortion
| limi~ | lookahead limiter | gap | output limiter in the status bar (step 3) |
| mcs.limi~ | multichannel limiter | gap | — |
| omx.comp~ | compressor | exists | `compress` |
| omx.peaklim~ | peak limiter | gap | — |
| omx.4band~ / omx.5band~ | multiband dynamics | gap | — |
| overdrive~ | soft overdrive | exists | `saturate` |
| degrade~ | lower rate and bits | exists | `bitcrush` |
| downsamp~ | sample-and-hold downsampling | exists | `bitcrush` |
| normalize~ | scale to a peak | exists | `normalise` |
| shape~ | waveshaping by a curve | partly | `saturate`; no drawn curve |
| pong~ | fold or wrap at limits | opx | — |
| freqshift~ | frequency shifter | gap | (needs hilbert~) |

## Analysis and metering
| average~ / avg~ | running average | opx | — |
| peakamp~ | peak level | partly | meters in scopes |
| meter~ / levelmeter~ / gridmeter~ | level meters | partly | node scopes; no meter object |
| scope~ | oscilloscope | exists | live scope in nodes |
| spectroscope~ | spectrum display | exists | sonogram/spectrum figures |
| number~ | show a signal value | partly | probes (step 9) |
| snapshot~ | signal value to a number | gap | needs signal → control (step 3) |
| loudness~ | loudness measurement (LUFS) | gap | — |
| fzero~ | pitch tracking | gap | (After 1.0) |
| zerox~ | zero crossings | opx | — |
| change~ / edge~ / thresh~ / spike~ | detect changes, edges, thresholds | opx | — |
| maximum~ / minimum~ / minmax~ | min and max | opx | — |
| sync~ | tempo-locked ramp | gap | — |
| sah~ | sample and hold | opx | — |
| sash~ | sample and hold by edge | opx | — |
| what~ / where~ | edge events and their position | opx | — |
| updown~ | count up/down on edges | opx | — |
| rate~ | multiply a phase's speed | opx | — |

## Spectral / FFT
| fft~ / ifft~ | forward and inverse FFT | partly | `analyse` / `resynthesise` (offline + rendered) |
| pfft~ | run a patch per FFT frame | gap | streaming spectral patching (After 1.0 streaming STFT) |
| fftin~ / fftout~ / fftinfo~ | frame in/out inside pfft~ | gap | — |
| windowed-fft~ | windowed FFT helper | partly | phase vocoder |
| cartopol~ / poltocar~ | rectangular ↔ polar | opx | — |
| framedelta~ / phasewrap~ | phase differences | partly | phase vocoder |
| frameaccum~ | accumulate phase | partly | phase vocoder |
| frameaverage~ / framesmooth~ | average frames | partly | `spectral-blur` |
| framesnap~ | hold a frame | exists | `spectral-freeze` |
| frame~ | frame-based processing helper | gap | — |
| vectral~ | smooth spectral data | partly | `spectral-blur` |
| gizmo~ | spectral pitch shift | exists | `spectral-transpose` |
| fbinshift~ | shift FFT bins | exists | `spectral-shift` |

## Routing and signal flow
| gate~ / selector~ / mcs.gate~ / mcs.selector~ | route or choose signals | gap | — |
| matrix~ / mcs.matrix~ | signal mixing matrix | partly | wires mix; no matrix object |
| send~ / receive~ | wireless signal connections | gap | — |
| begin~ | mark a switchable chain | n/a | — |
| typeroute~ | split signals from messages | n/a | — |
| mcs.sig~ | multichannel constant | gap | step 10 |

## Polyphony and subpatching
| poly~ / mcs.poly~ | many copies of a subpatch (voices) | gap | — |
| in / in~ / out / out~ / thispoly~ | inside a poly~ voice | gap | — |
| (subpatchers in general) | | partly | encapsulation planned (COMMUNITY.md) |

## Code generation and languages
| gen~ / mcs.gen~ / gen | compiled DSP subpatch | exists | `code` (opx) |
| gen.codebox~ / gen.codebox | code text in a box | exists | `code` with the editor |
| mxj~ | Java audio | n/a | — |

## Plugins and hosting
| vst~ / mcs.vst~ | host VST/AU plugins | gap | — (host plugins inside patches) |
| amxd~ / mcs.amxd~ | load Max for Live devices | n/a | — |
| plugin~ / plugout~ / plugsend~ / plugreceive~ / plugphasor~ / plugsync~ | a patch as a plugin: I/O, host tempo, sync | partly | plugin export (step 7); host tempo/transport missing |

## UI (signal)
| gain~ | slider that scales a signal | gap | object controls (step 3) |
| filtergraph~ | (see Filters) | | |
| (meters, scope, waveform) | (see Analysis, Buffers) | | |

## Coverage
- 246 refpages = **244 objects** + 2 pages that only document attributes shared by groups of objects (MC wrappers, the Snapshot group).
- All 244 objects appear in the tables above (checked mechanically against the extracted list).
- Rough balance: Opaque already covers most generators, filters, spectral processes and effects as whole processes; the large gaps are **patch infrastructure** (I/O objects, controls, routing, wireless sends, polyphony, buffers as objects, streaming FFT patches) and **meters/analysis objects**. Most low-level operators are one line of opx.

## Top 25 gaps for a sound-research patching environment
1. `out` / `in` / `play` / `record` as separate objects with channel counts (step 3) — the core of Max's model.
2. Object controls: number, slider, toggle, button, message, gain (step 3) — nothing is playable without them.
3. Signal ↔ control conversion (snapshot~, sig~ as objects) — needed for meters, probes, mapping.
4. send~ / receive~ — wireless connections keep big patches readable (spaghetti complaint).
5. gate~ / selector~ / matrix~ — routing and A/B switching.
6. poly~ — voices and parallel copies (granular clouds, multichannel spreads).
7. pfft~-style streaming spectral patches — live spectral processing with low delay.
8. buffer~ as a standalone object with a waveform editor (waveform~).
9. groove~-style looping player with loop points and speed.
10. Limiter (limi~, omx.peaklim~) — safety on the output and in exports.
11. Multiband dynamics (omx.4band~) and a crossover (cross~).
12. filtergraph~ — draw a filter, see its response (fits the math view).
13. zplane~ editing — move poles and zeros, hear it.
14. hilbert~ and freqshift~ — single-sideband shifting.
15. Pitch tracking (fzero~) and retune~.
16. Loudness metering (loudness~, LUFS).
17. Level meters as objects (meter~, levelmeter~).
18. Waveshaping by a drawn curve (shape~, lookup~).
19. vst~ — hosting plugins inside a patch.
20. Host tempo and transport for exported plugins (plugsync~, plugphasor~).
21. Tempo-locked ramps (sync~) and phase-based sequencing (seq~, stepcounter~).
22. adsr~ as a patch object (the DSP kit has one for C++ only).
23. Free delay taps (tapin~/tapout~).
24. Wavetable oscillators (wave~, 2d.wave~) as objects, not only opx.
25. SFZ instrument playback (sfizz~).
