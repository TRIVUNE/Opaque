# Opaque's processes

Opaque is its own engine. Many of its effects are **inspired by** the Composers Desktop Project (CDP), and we
gladly credit CDP for the ideas, but the names, parameters, algorithms and tests are Opaque's own. CDP's code,
binaries and data are not used anywhere, not even in tests.

`opaque-cli describe <id>` shows a process's ports, parameters, ranges and defaults. The tables below are
generated with `opaque-cli list --markdown`: regenerate them when processes change.

## Principles
* **Our own design.** Start from what the effect should do musically; choose parameters, ranges and units that
  make sense in a node graph. Every parameter has a sensible default, so a new node runs straight away.
* **One process per idea.** Variants are choices or switches, not separate commands. Automation (curves drawn
  over the sound, scaled to its length by the graph) replaces "fit the envelope to the sound" variants.
* **Clean DSP.** Exact constants, Opaque's sample conversion (full scale = 2^(bits-1), lossless round trips),
  Opaque's random generator (xoshiro256**, seeded per node from the render seed, so renders repeat), cubic
  interpolation for resampling, float headroom between nodes (integer files clip only when written).
* **Tested by us.** Property tests (`tests/engine/test_processes.cpp`: what must always hold) and reference
  renders made by Opaque and reviewed (`tests/reference/`).




## Synthesis
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `harmonics` | Harmonics | A tone built from harmonics: organ, reed, bell-like with stretching. | `fundamental`~, `partials`, `tilt`, `odd-even`, `inharmonic`, `random-phase`, `duration`, `level`, `sample-rate` |
| `noise` | Noise | White, pink or brown noise. | `colour`, `channels`, `duration`, `level`, `sample-rate` |
| `oscillator` | Oscillator | A basic waveform: sine, triangle, saw or square. | `waveform`, `frequency`~, `pulse-width`, `duration`, `level`, `sample-rate` |
| `sweep` | Sweep | A sine gliding from one frequency to another. | `from`, `to`, `curve`, `duration`, `level`, `sample-rate` |

## Level
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `fade` | Fade in/out | Fade the start and end of the sound. | `in`, `out`, `curve` |
| `gain` | Gain | Make the sound louder or quieter. | `gain`~ |
| `invert` | Invert polarity | Turn the waveform upside down. | - |
| `match-level` | Match level | Scale the first sound to the level of the second. Inputs: sound + reference. | `measure` |
| `normalise` | Normalise | Scale the sound so its level reaches a target. | `level`, `measure` |
| `remove-dc` | Remove DC offset | Centre the waveform on zero. | `method`, `cutoff` |

## Envelope
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `compress` | Compressor | Even out the loudness: turn down what goes above a threshold. | `threshold`, `ratio`, `attack`, `release`, `knee`, `makeup` |
| `gate` | Gate | Silence the sound whenever it is quieter than a threshold. | `threshold`, `attack`, `hold`, `release`, `range` |
| `impose-envelope` | Impose envelope | Give the first sound the loudness contour of the second. Inputs: sound + contour. | `attack`, `release`, `amount`, `replace` |
| `transient-shaper` | Transient shaper | Sharpen or soften attacks, raise or lower the sustain. | `attack`, `sustain` |
| `tremolo` | Tremolo | Make the level pulse up and down. | `rate`~, `depth`~, `shape`, `spread` |

## Edit
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `insert` | Insert | Insert the second sound into the first. Inputs: sound + insertion. | `time`, `splice`, `overwrite` |
| `insert-silence` | Insert silence | Open a gap of silence in the sound. | `time`, `length`, `splice` |
| `join` | Join | Play sounds one after another. Inputs: sounds (several). | `crossfade` |
| `remove-section` | Remove section | Cut a section out and close the gap. | `start`, `end`, `splice` |
| `trim` | Trim | Keep the part of the sound between two times. | `start`, `end`, `splice`, `zero-crossings` |
| `trim-silence` | Trim silence | Remove silence from the start and end. | `threshold`, `where`, `margin`, `splice` |

## Channels
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `interleave` | Combine channels | Combine mono sounds into one multichannel sound. Inputs: channels (several). | - |
| `extract-channel` | Extract channel | Take one channel as a mono sound. | `channel` |
| `mix` | Mix | Mix sounds together (mono is spread to the widest). Inputs: sounds (several). | `normalise` |
| `to-mono` | Mix to mono | Mix all channels into one. | `mode` |
| `to-stereo` | Mono to multichannel | Copy a mono sound into several identical channels. | `channels` |
| `mute-channel` | Mute channel | Silence one channel. | `channel` |
| `swap-channels` | Swap left/right | Exchange the two channels of a stereo sound. | - |

## Space
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `pan` | Pan | Place a mono sound in the stereo field, or balance a stereo one. | `position`~, `law` |
| `shudder` | Shudder | Random bursts of level that jump around the stereo field. | `start`, `rate`~, `scatter`~, `spread`~, `min-depth`, `max-depth`, `min-width`, `max-width` |
| `width` | Stereo width | Narrow or widen a stereo image. | `width`~ |

## Filter
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `comb` | Comb resonator | A tuned delay loop that makes the sound ring at a pitch. | `frequency`~, `feedback`, `damping`, `mix`, `tail` |
| `filter` | Filter | Lowpass, highpass, bandpass, notch, peak or shelf filter. | `type`, `frequency`~, `q`~, `gain`~, `slope` |
| `harmonic-filter` | Harmonic filter | Keep only the harmonics of a chosen pitch. | `fundamental`~, `harmonics`, `q`, `tilt`, `mix`, `normalise` |
| `vowel` | Vowel filter | Shape the sound like a voice singing a vowel. | `vowel`~, `shift`~, `sharpness`, `mix`, `normalise` |

## Pitch & time
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `accelerate` | Accelerate | Speed up (or slow down) gradually, like a tape winding up. | `target`, `time`, `start` |
| `stack` | Stack | Layer transposed copies into a chord, aligned at the attack. | `interval`, `copies`, `transpositions`, `tilt`, `attack`, `normalise` |
| `varispeed` | Varispeed | Change speed and pitch together, like a tape machine. | `transpose`~ |
| `vibrato` | Vibrato | Make the pitch waver up and down. | `rate`~, `depth`~ |

## Delay & echo
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `delay` | Delay | Repeating echoes with feedback. | `time`~, `feedback`~, `mix`~, `tail` |
| `echo-cloud` | Echo cloud | A cloud of echoes that thickens like reflections in a space. | `echoes`, `spread`, `decay`, `scatter`, `width`, `mix` |
| `modulated-delay` | Modulated delay | A short delay swept by an LFO: chorus and flanging. | `delay`, `depth`, `rate`~, `shape`, `feedback`, `mix`, `spread` |

## Distortion
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `cycle-repeat` | Cycle repeat | Play every waveform cycle several times: stretched, buzzy, glassy. | `repeats`, `group` |
| `cycle-reverse` | Cycle reverse | Reverse each waveform cycle (or group of cycles) in place. | `group` |
| `cycle-shuffle` | Cycle shuffle | Shuffle waveform cycles locally into a crackling texture. | `group`, `range` |
| `cycle-thin` | Cycle thin | Keep only some of the waveform cycles. | `keep-every`, `group`, `removed` |
| `saturate` | Saturate | Drive the sound into a curve: warmth to fuzz to folding. | `drive`~, `curve`, `mix`, `output` |

## Modulation
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `bitcrush` | Bitcrusher | Lower the bit depth and sample rate for a gritty, digital sound. | `bits`~, `downsample`~, `mix` |
| `cross-mod` | Cross modulation | Multiply two sounds together. Inputs: sound + modulator. | `normalise` |
| `ring-mod` | Ring modulator | Multiply the sound by a sine wave. | `frequency`~, `mix` |

## Granular
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `grain-scramble` | Grain scramble | Shuffle the sound locally into a jumble of grains. | `position-random`~, `grain`~, `density`~ |
| `grain-pitch` | Granular pitch shift | Change the pitch without changing the length. | `pitch`~, `grain`~, `density`~ |
| `grain-reverb` | Granular reverb | A dense, smeared halo of grains around the sound. | `density`~, `grain`~, `position-random`~, `pitch-random`~, `spread` |
| `grain-stretch` | Granular time stretch | Change the length without changing the pitch. | `stretch`~, `grain`~, `density`~ |
| `granulator` | Granulator | Rebuild one or more sounds from many small grains. Inputs: sources (several). | `density`~, `grain`~, `grain-random`, `stretch`~, `position-random`~, `pitch`~, `pitch-random`~, `level-random`, `scatter`, `spread`, `shape`, `length` |
| `grain-sparse` | Sparse grains | Thin the sound out into scattered grains with gaps. | `density`~, `grain`~, `scatter` |

## Rearrange
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `reverse` | Reverse | Play the sound backwards. | - |
| `scrub` | Scrub | Rock the sound back and forth like a tape under the hand. | `length`, `speed`, `strokes`, `start`, `end` |
| `shred` | Shred | Cut the sound into chunks and shuffle them. | `repeats`, `chunk`, `scatter`, `splice` |

## Loop & extend
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `bounce` | Bounce | Play a region forwards and backwards in turn. | `start`, `end`, `passes`, `crossfade`, `keep` |
| `loop` | Loop | Repeat a region of the sound. | `start`, `end`, `repeats`, `crossfade`, `keep` |
| `stutter` | Stutter | Randomly repeat short segments, like a skipping record. | `segment`, `chance`, `repeats`, `decay` |
| `wander` | Wander | Drift through the sound in staggering, overlapping steps. | `length`, `segment`, `step`, `drift`, `crossfade` |

## Texture
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `cloud` | Cloud | Scatter many transposed copies of the sound(s) into a texture. Inputs: sounds (several). | `length`, `density`~, `pitch`, `pitch-range`, `pitches`, `level-random`, `spread`, `excerpt`, `normalise` |
| `rhythm` | Rhythm | Play the sound(s) to a step pattern. Inputs: sounds (several). | `pattern`, `tempo`, `step`, `repeats`, `swing`, `accent`, `humanise` |

## Convolution
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `convolve` | Convolve | Run the sound through an impulse response (a room, a body, any sound). Inputs: sound + impulse. | `transpose`, `mix`, `normalise` |

## Spectral
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `spectral-shift` | Frequency shift | Move every frequency by the same amount: metallic, inharmonic. Inputs: spectral. | `shift`~ |
| `resynthesise` | Resynthesis | Turn a spectrum back into sound. Inputs: spectral. | - |
| `analyse` | Spectral analysis | Turn a sound into a spectrum for spectral processing. | `size`, `overlap` |
| `spectral-band` | Spectral band | Keep (or remove) one band of frequencies, sharply. | `low`, `high`, `reject`, `size` |
| `spectral-blur` | Spectral blur | Smear the spectrum in time: soft, washed-out. Inputs: spectral. | `frames`~ |
| `spectral-denoise` | Spectral denoise | Turn down the quiet parts of the spectrum (hiss, noise floor). Inputs: spectral. | `threshold`, `reduction` |
| `spectral-freeze` | Spectral freeze | Hold the spectrum of one moment. Inputs: spectral. | `time`, `length` |
| `spectral-stretch` | Spectral stretch | Change the length without changing the pitch. Inputs: spectral. | `factor` |
| `spectral-trace` | Spectral trace | Keep only the loudest partials of each moment. Inputs: spectral. | `keep` |
| `spectral-transpose` | Spectral transpose | Change the pitch without changing the length. Inputs: spectral. | `transpose`~, `keep-formants` |

## Morph
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `cross-synth` | Cross-synthesis | The pitches of the first sound with the colour of the second. Inputs: a + b. | `amount` |
| `morph` | Morph | Turn one sound into another. Inputs: a + b. | `amount`~ |
| `vocode` | Vocoder | Make the first sound speak with the second's resonances. Inputs: carrier + modulator. | `smoothing`, `amount` |

## Live
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `audio-in` | Audio in | The audio input (microphone or line) while playing live; silence when rendering. | `channels`, `gain`, `duration`, `sample-rate` |
| `play-buffer` | Play buffer | Play a named buffer filled by a Record node, as a loop, at any speed. | `buffer`, `transpose`~, `start`, `level`, `duration` |
| `record` | Record | Keep the last seconds of what passes through in a named buffer, for Play buffer. | `buffer`, `length`, `record` |

## Code
| Id | Title | What it does | Parameters (~ automatable) |
|---|---|---|---|
| `code` | Code effect | Process a sound with a module written in opx. | `source`, `settings` |
| `code-generator` | Code generator | Make a sound with a module written in opx. | `source`, `settings`, `duration`, `channels`, `sample-rate` |

## Inspired by
| Opaque | Idea from CDP |
|---|---|
| gain, normalise, match-level, invert | modify loudness |
| remove-dc, trim-silence, fade | housekeep extract, endclicks |
| trim, remove-section, insert, insert-silence, join | sfedit cut/excise/insert/replace/insil/join |
| extract-channel, mute-channel, to-mono, to-stereo, interleave, mix | housekeep chans, submix |
| pan, width, swap-channels, shudder | modify space, scaledpan, shudder |
| varispeed, accelerate, vibrato, stack | modify speed, stack |
| delay, modulated-delay, echo-cloud | modify revecho |
| granulator and the grain-* processes | modify brassage, sausage |
| reverse, shred, scrub | modify radical |
| ring-mod, cross-mod, bitcrush | modify radical |
| convolve | modify convolve |
| analyse, resynthesise, spectral-band | the phase vocoder (pvoc) |
| tremolo, impose-envelope, gate | envel (tremolo, impose, gate) |
| filter, comb, harmonic-filter, vowel | filter, filter bank, formants |
| cycle-repeat, cycle-reverse, cycle-shuffle, cycle-thin | distort (waveset processing, after Trevor Wishart) |
| loop, bounce, stutter, wander | extend (loop, zigzag, repetitions, drunk walk) |
| cloud, rhythm | texture |
| oscillator, noise, harmonics, sweep | synth |
| spectral-blur, -freeze, -shift, -transpose, -stretch, -trace, -denoise | blur, focus, strange, repitch, stretch, hilite |
| morph, cross-synth, vocode | morph, combine, formants |

## Next
More to design (ideas from CDP's modules and elsewhere): pitch tracking and pitch-driven tools, spectral
filtering and arpeggiation, more envelope and loop tools, a resampler for mixing sample rates.
