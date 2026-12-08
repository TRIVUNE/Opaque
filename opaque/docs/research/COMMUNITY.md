# What users complain about in Max and plugdata (and what Opaque does about it)

Researched 2026-11-20 from forums and issue trackers. These are user reports, not measurements; many Max
threads are old (2009–2022). Each complaint is followed by Opaque's answer (→).

## Max
1. **Spaghetti patches.** Max's habits push prototypes into tangled cords that become unreadable as a patch
   grows ([Hacker News](https://news.ycombinator.com/item?id=22348932)).
   → Tidy tools from day one: auto-align, route cords around boxes, encapsulate a selection into a module in
   one command; a code view of any patch (patches are readable text).
2. **Version control is painful.** .maxpat is JSON, but small edits reorder objects, so diffs are noise and
   merges are done by hand; users built their own diff filters
   ([diff for .maxpat](https://cycling74.com/forums/diff-for-maxpat),
   [git and max](https://cycling74.com/forums/git-and-max-2),
   [diff-for-max](https://relatedrepos.com/gh/diemoschwarz/diff-for-max),
   [CDM](https://cdm.link/version-control-and-sharing-for-patching-keep-those-max-pd-patches-in-order-with-git/)).
   → Opaque's patch format is diff-friendly by design: stable object ids, a fixed key order, one object per
   line, positions kept apart from logic. The git tab (step 5) shows a patch diff as objects and wires.
3. **Debugging is basic.** The Max window and `print` are the main tools; hard-to-reproduce bugs are
   frustrating ([Ableton forum](https://forum.ableton.com/viewtopic.php?p=1015779),
   [Frustrated Out of Max 7](https://cycling74.com/forums/frustrated-out-of-max-7)).
   → Step 9: wire probes, NaN/clip detectors, opx time-travel traces, a real C++ debugger.
4. **Lots of mousing.** Patching needs a huge amount of mouse work
   ([Ableton forum](https://forum.ableton.com/viewtopic.php?p=1015779)).
   → Every command reachable from the keyboard and the command palette; quick-add by typing.
5. **Steep learning curve, uneven docs.** New users find Max hard to start; API docs have errors
   ([RA review](https://ra.co/reviews/10767),
   [Max4Live tutorials](https://cycling74.com/forums/the-tutorials-that-come-with-max4live-need-some-adjusting)).
   → In-app docs with a runnable example patch for every module (decided), checked by tests.
6. **Crashes and hangs in Max 9.** Reports of more crashes after moving to Max 9, a Windows crash when zooming
   in edit mode, hangs at launch on macOS, slowdowns after long idle sessions
   ([increased crashes](https://cycling74.com/forums/max-9-increased-crashes),
   [zoom crash](https://cycling74.com/forums/max-905-windows-crash-when-resizing-or-zooming-in-edit-mode-no-console-error),
   [hang on macOS](https://cycling74.com/forums/max-8-and-9-hang-on-macos-1561-sequoia-m4-max-full-diagnostics-done),
   [idle slowdown](https://cycling74.com/forums/max-causing-severe-computer-slowdown-after-long-idle-periods)).
   → Stability is a release gate (5 scenarios, no known crash); a crash handler that saves the patch and
   writes a report; long-running soak tests in CI.
7. **Timing drift between audio and control.** A 2 Hz phasor~ drifts against a metro
   ([issues with MSP timing](https://cycling74.com/forums/issues-with-msp-timing)).
   → One clock: control events are scheduled sample-accurately inside the audio engine.
8. **Interface changes break habits and layouts.** Max 7 made connecting harder and moved patch layouts
   ([pity about the interface](https://cycling74.com/forums/great-features-in-maxmsp-7-what-a-pity-about-the-interface4)).
   → Compatibility rule (decided): newer Opaque always opens older patches unchanged.
9. **Max for Live limits.** No audio between devices with send~/receive~, state not restored with the set
   ([M4L limitations](https://docs.cycling74.com/userguide/m4l/live_limitations/)).
   → Exported plugins save and restore all their state (already tested for CLAP).

## plugdata
1. **Slow with large patches.** High CPU and audio pops on large patches that run fine in Pd vanilla; the
   project paused features to fix bugs
   ([issue #2306](https://github.com/plugdata-team/plugdata/issues/2306),
   [README](https://github.com/badebold/PlugData),
   [v0.9.2-test2](https://github.com/plugdata-team/plugdata/discussions/2151)).
   → The GUI never runs on the audio thread; drawing cost does not grow with patch size (only visible boxes
   are drawn); a large-patch benchmark in CI.
2. **Crashes on some systems** (e.g. Ubuntu Studio)
   ([Pd forum](https://forum.puredata.info/topic/13875/plugdata-pure-data-with-a-juce-gui-as-audio-plugin-or-standalone/36)).
   → GUI tests on all 3 platforms on every push (decided).
3. **Audio I/O channel setup is awkward**, blamed on JUCE
   ([Pd forum](https://forum.puredata.info/topic/13875/plugdata-pure-data-with-a-juce-gui-as-audio-plugin-or-standalone/24?page=2)).
   → The `out` object sets channels 1–64 directly (decided).
4. **Compatibility gaps with Pd vanilla**; Pd is split across forks
   ([in_thread](https://in-thread.sonic-pi.net/t/is-plugdata-making-me-switch-to-pd/8811)).
   → One Opaque, one format, versioned.
5. **Getting data out of big patches on Daisy is hard** (serial printing)
   ([Daisy forum](https://community.daisy.audio/t/issues-with-getting-data-out-for-debugging-w-big-patches-in-plugdata/9531)).
   → Board monitor in Opaque: probes and prints from the board shown in the console (step 12).
6. **iPad/AUv3 version freezes in hosts**
   ([Loopy Pro forum](https://forum.loopypro.com/discussion/59103/plugdata-pure-data-implementation-for-ipad-and-iphone/p2)).
   → Not a target for 1.0.

## Sweep 2026-11-21

### Max 9

| # | Complaint (one sentence, own words) | Size (big / medium / niche) | Area (patching, audio, Jitter, gen, JS, MC, presets, UI, docs, stability, licensing, other) | Source URL |
|---|---|---|---|---|
| 1 | A simple phase-distortion patch uses far more CPU in Max 9 than the same patch uses in Plugdata. | big | audio | https://cycling74.com/forums/what-happened-to-max-9 |
| 2 | Audio files sound glitchy and stop with a delay after upgrading to Max 9. | big | audio | https://cycling74.com/forums/audio-problems-with-max-9 |
| 3 | Max 9 causes system-wide audio dropouts every few seconds even with DSP off and no audio device selected. | big | audio | https://cycling74.com/forums/audio-dropouts-with-adi-2-pro-when-max-9-is-running-on-windows-10 |
| 4 | Interpolating a function preset crashes Max 9.0.6. | big | presets | https://cycling74.com/forums/function-preset-interpolation-is-crashing-max-9060 |
| 5 | A standalone built around node.script crashes because its JavaScript files and npm folder cannot be bundled reliably. | big | JS | https://cycling74.com/forums/node-script-and-standalone |
| 6 | Node and Windows service processes keep CPU usage high while Max 9 has no patches open. | big | stability | https://cycling74.com/forums/high-cpu-usage-with-no-patches-running-due-to-node-on-windows |
| 7 | Saving a patch can erase the contents of other unnamed gen~ patchers inside it. | big | gen | https://cycling74.com/forums/contents-of-gen-patchers-disappearing |
| 8 | jit.world drops frames for seconds at a time in simple scenes on many computers. | big | Jitter | https://cycling74.com/forums/intermittent-frame-drops-with-jitworld-max-8-max-9-on-any-computer |
| 9 | Adding Max for Live devices that bang jit.gl.texture crashes Live on load. | big | Jitter | https://cycling74.com/forums/ableton-database-corruption-causing-jitter-crashes-fyi |
| 10 | Reauthorization trouble after a subscription renewal can leave Max hanging on launch. | big | licensing | https://cycling74.com/forums/max-stuck-on-launch-after-subscription-renewal-solved-via-ilok-reinstall |
| 11 | Max 9 does not carry over Max 8 search paths, so bpatchers fail to load after an upgrade. | big | patching | https://cycling74.com/forums/upgrade-to-max-9-or-bpatcher-error-loading-patcher |
| 12 | Moving from Max 9.0.10 to 9.1.x drops frame rate and raises GPU load on the same Jitter project. | big | Jitter | https://cycling74.com/forums/fps-drop-and-increased-gpu-load-in-max-914915-vs-9010-jitter |
| 13 | Using jit.ui from JavaScript can hard-reset the GPU and freeze the whole computer. | big | JS | https://cycling74.com/forums/jitui-for-js-is-crashing-my-computer |
| 14 | Slow Jitter image motion stutters even on a strong GPU, and hiding the Max interface makes it better. | big | Jitter | https://cycling74.com/forums/poor-jittergpu-performance-using-lfo-for-motion |
| 15 | Max 9 no longer lets users turn off RNBO server autostart the way Max 8 did. | medium | other | https://cycling74.com/forums/high-cpu-usage-with-no-patches-running-due-to-node-on-windows |
| 16 | Reading a buffer with a string phase attribute makes gen.codebox~ fail to compile. | medium | gen | https://cycling74.com/forums/max-9-gencodebox-buffer-issue |
| 17 | The shipped MC Movement Studies patch raises JavaScript errors and its particle UI cannot be used. | medium | MC | https://cycling74.com/forums/package-mc-movement-studies-jsui-errors |
| 18 | Users cannot disable the unlock shortcut per patch, and toolbar unlocking bypasses workarounds. | medium | patching | https://cycling74.com/forums/dynamically-disable-lockunlock-patch-shortcut-for-each-individual-patch |
| 19 | Max 9 tutorials require downloading and unzipping patches separately, which breaks offline use. | medium | docs | https://cycling74.com/forums/feature-request-move-the-tutorial-patches-back-into-max-for-ease-of-use |
| 20 | pattrstorage presets that work in a patch need custom file paths to persist in a standalone. | medium | presets | https://cycling74.com/forums/saving-parameter-settings-in-standalone-app |
| 21 | Adding a preset to Nodes resets resized nodes to default sizes and circular positions. | medium | presets | https://cycling74.com/forums/max-9-nodes-and-preset-object |
| 22 | Jitter crashes in large patches surface only an opaque drawto-related stack frame. | medium | Jitter | https://cycling74.com/forums/what-is-jitob3ddestnameset |
| 23 | The same string-attribute problem also breaks jit.gl.pix.codebox. | niche | Jitter | https://cycling74.com/forums/max-9-gencodebox-buffer-issue |
| 24 | Many thispatcher messages are undocumented. | niche | docs | https://cycling74.com/forums/dynamically-disable-lockunlock-patch-shortcut-for-each-individual-patch |
| 25 | The SDK documentation omits the common_symbols_init requirement. | niche | docs | https://cycling74.com/forums/weird-crash-caused-by-use-of-sym-type-symbols-in-an-external-on-max-9 |

### plugdata

| # | Complaint (one sentence, own words) | Size (big / medium / niche) | Area (patching, audio, Jitter, gen, JS, MC, presets, UI, docs, stability, licensing, other) | Source URL |
|---|---|---|---|---|
| 1 | Opening a new patch window doubles the incoming MIDI stream, and more windows multiply it further. | big | audio | https://github.com/plugdata-team/plugdata/issues/2385 |
| 2 | Creating or editing an object box intermittently segfaults the standalone app on Ubuntu. | big | stability | https://github.com/plugdata-team/plugdata/issues/2393 |
| 3 | A patch with pdlink~ can trigger CPU spikes that end in a crash. | big | stability | https://github.com/plugdata-team/plugdata/issues/2142 |
| 4 | Hosted VST3 plugins cause heavy CPU spikes inside a DAW. | big | audio | https://github.com/plugdata-team/plugdata/issues/1972 |
| 5 | Any normal use of netsend crashes the standalone app. | big | stability | https://github.com/plugdata-team/plugdata/issues/2035 |
| 6 | Saving a patch or opening another one freezes the app on EndeavourOS. | big | stability | https://github.com/plugdata-team/plugdata/issues/2037 |
| 7 | The Debian package opens briefly and then crashes on startup. | big | stability | https://github.com/plugdata-team/plugdata/issues/2204 |
| 8 | Switching from notein to midiin plus midiparse does not stop the duplicate MIDI messages. | medium | audio | https://github.com/plugdata-team/plugdata/issues/2385 |
| 9 | Startup logs JACK connection errors when no JACK server is running. | medium | audio | https://github.com/plugdata-team/plugdata/issues/2204 |
| 10 | The installed Linux binary is stripped, so crash reports cannot show function names. | niche | docs | https://github.com/plugdata-team/plugdata/issues/2393 |
| 11 | The bundled netsend help patch crashes the app as well. | niche | docs | https://github.com/plugdata-team/plugdata/issues/2035 |
| 12 | The Debian package warns about a missing Gem configuration file at startup. | niche | other | https://github.com/plugdata-team/plugdata/issues/2204 |

## Sweep 2 (recurring, 2026-11-21)

| Topic | Recurring complaint (one sentence, own words) | Threads seen (count) | Example URLs (2-3 you fetched) |
|---|---|---|---|
| poly~ and voices | Users repeatedly find that muting or killing poly~ voices does not reliably release CPU, and voice stealing is hard to discover or manage. | 2 | https://cycling74.com/forums/does-poly-have-voice-steal , https://cycling74.com/forums/problems-muting-with-mute-begin-poly-etc |
| pattr / presets | Presets fail to persist or reload correctly as a patch grows, with autosave prompts, lost parameter states, and no clean way to store states with a set. | 2 | https://cycling74.com/forums/pattrstorage-not-saving-unchanged-parameters , https://cycling74.com/forums/pattrstorage-autosave-still-prompts-to-save |
| MC (multichannel) confusion | The mc versus mcs distinction and channel-count rules are undocumented, so users resort to clumsy workarounds to play multichannel buffers. | 2 | https://cycling74.com/forums/to-mc-or-not-to-mc-mc-noob-ish-questions , https://cycling74.com/forums/mc-send~-mc-receive~ |
| gen~ / codebox limits | Large codebox code hits undocumented size or character ceilings that cause syntax errors or failed compilation. | 2 | https://cycling74.com/forums/codebox-memory-limit , https://cycling74.com/forums/gendynamicexpr-character-limit |
| Jitter performance and GL | Users report severe frame-rate drops and struggle to tell whether processing is stuck on the CPU instead of the GPU. | 2 | https://cycling74.com/forums/max-8-5-caused-slowdown-of-frame-rate-in-jitter , https://cycling74.com/forums/extreme-low-frame-rate-about-4-fps |
| send/receive and naming | Global send and receive names collide across duplicated abstractions or devices, and the #0, $0 and --- workarounds are poorly documented. | 3 | https://cycling74.com/forums/can-max-rename-sendsreceives-automatically-when-duplicating-patch-chunks , https://cycling74.com/forums/possible-to-prevent-send-and-recieve-to-send-messages-all-over-the-live-set , https://forum.puredata.info/topic/14727/i-have-a-problem-with-a-mixer |
| timing | Metro and scheduler events drift or jitter depending on DSP vector size and overdrive settings, with no single reliable fix. | 2 | https://cycling74.com/forums/metro-falls-behind-with-certain-dsp-settings , https://cycling74.com/forums/funky-scheduler-timing-5-08-osx-10-6 |
| buffer~ / file loading | buffer~ reports it cannot open files that are present, because relative paths and search paths are not resolved as users expect. | 2 | https://cycling74.com/forums/buffer-foo-aiff-cant-open , https://cycling74.com/forums/buffer-cant-open-error-on-all-but-one-audio-files |
| UI | Getting interface elements sized and scaled correctly is a repeated struggle, from bpatcher presentation geometry needing scripting workarounds to blurry HiDPI rendering on Windows. | 3 | https://cycling74.com/forums/changing-bpacher-sizeposition-in-presentation-mode-with-max-scripting-or-js , https://cycling74.com/forums/moving-bpatcher-with-js-in-presentation-mode , https://github.com/plugdata-team/plugdata/issues/2279 |
| documentation and help patches | Documentation is thin and inconsistent, especially for gen and MC, with missing reference detail, no clickable links, and help files that differ between objects. | 2 | https://cycling74.com/forums/documentation-improvements , https://cycling74.com/forums/to-mc-or-not-to-mc-mc-noob-ish-questions |

## Still to research
- Reddit threads (r/MaxMSP and r/puredata) need manual reading; the fetch tool returned only a generic Reddit page.
- Official release-notes threads were not used because they list fixes rather than user complaints.
- plugdata GitHub issue search did not surface two matching threads for most topics; only the Windows HiDPI/scaling issue (#2279) was usable.
- The Pd forum search returned few recurring threads; only the send/receive $0 collision thread was fetched and used.
- Later replies in some Cycling '74 threads sit behind a sign-in wall, so only the visible posts were counted.
