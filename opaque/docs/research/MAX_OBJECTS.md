# Max 9's non-audio (max-ref) objects and what Opaque needs

Data: Max 9 refpages, max-ref, 474 pages, grouped by Max's own categories. Audio objects are in
[MAX_MSP_OBJECTS.md](MAX_MSP_OBJECTS.md). Descriptions are ours.

## The main finding
Max is **two worlds**: signals (MSP) and **messages** — discrete events (numbers, lists, symbols, bangs)
passed between objects, ordered right-to-left, scheduled by a clock. Almost every interface, timing, MIDI,
data and patch-logic object lives in the message world. **Opaque has no message world yet**: nodes have
parameters and breakpoint automation, nothing else. Without messages there are no buttons that trigger, no
metro, no MIDI notes, no routing of values, no sequencing. This is the largest architectural gap, and it
belongs in step 3 (the patching and audio model), before controls.

Key design points to take from Max (behaviour):
- Typed message values: number (int/float), list, symbol, bang; objects declare which they accept per inlet.
- **Hot and cold inlets**: the left inlet triggers output, the others only store. Fixes evaluation order.
- **Right-to-left order** for one object's outlets; `trigger` makes the order explicit.
- A **scheduler** with sample-accurate timing for timed events (metro, delay, pipe, line), separate from the
  GUI ("defer" moves work to the GUI thread).
- Messages ↔ signals: `sig~`/`snapshot~`-style conversion; parameters accept both (a signal or a message).
- **send/receive by name** (wireless), `value`/`pv` (shared variables).
- **pattr** family: named presets and state storage of any object (Opaque has presets 1-8 per module).

## By category (474)
| Category | Count* | Examples | What Opaque needs |
|---|---|---|---|
| Messages, Basic, Right-to-Left | ~16 | message, send, receive, prepend, append, trigger, bangbang, swap, buddy | **core, step 3**: message box, send/receive, trigger |
| Control | ~30 | route, select, gate, switch, split, change, counter, togedge, uzi, if, onebang | **core, step 3**: route/select/gate/switch/counter/change |
| Timing | ~20 | metro, delay, pipe, line, timer, tempo, transport, when, speedlim, qlim, defer | **core, step 3**: metro, delay, line, transport/tempo, speedlim |
| Math | ~60 | + − × ÷, expr, scale, clip, random, drunk, urn, mtof, dbtoa, zmap, accum | expr + scale + random as objects; the rest one line of opx |
| Lists | ~45 | pack, unpack, pak, join, iter, zl.* (sort, slice, rev, group …) | pack/unpack/join/iter; zl.* through opx/Math |
| Array, String, Dictionary | ~110 | array.* (map, filter, sort …), string.*, dict.* | a data type set (array, string, dict) in opx and Math; dict object (WISHLIST) |
| Data | ~30 | coll, table, value, pattr/pattrstorage, autopattr, histo, prob, qlist | value, table, coll-like store; pattr-style state/presets |
| U/I | ~55 | number, flonum, slider, dial, toggle, button, kslider, multislider, function, umenu, tab, matrixctrl, preset, attrui, bpatcher, panel, comment, textedit | **core, step 3/11**: number, slider, dial, toggle, button, message, comment, kslider, multislider, function (breakpoint editor), umenu, preset, attrui, panel, bpatcher (embedded subpatch) |
| MIDI, Notes, Sequencing | ~50 | notein/out, ctlin/out, bendin, midiin/out, makenote, stripnote, poly, sustain, seq, mtr, detonate | **step 3 (M18 modulators)**: notein, ctlin, midiin/out, makenote, poly; MPE later |
| Patching | ~15 | loadbang, closebang, patcherargs, thispatcher, inlet, outlet, bpatcher | inlet/outlet (subpatches), loadbang, arguments |
| Files, System, Devices | ~40 | filein, folder, opendialog, print, console, serial, udpsend/receive, hid, key | print, key, udp/OSC send/receive (M18 OSC), file dialogs |
| Languages | ~6 | js, v8, v8.codebox, mxj | n/a — opx and C++ are Opaque's languages |
| (unlabelled) | ~18 | repl, param, project, mappings, gamepad, jweb | param (plugin parameters, step 7), repl (WISHLIST command line) |

\*Counts are approximate (objects with several categories counted once, by their first category).

## The minimum message vocabulary for 1.0 (proposal)
`message`, `number`, `slider`, `dial`, `toggle`, `button`, `comment`, `send`/`receive`, `trigger`, `route`,
`select`, `gate`, `pack`/`unpack`, `metro`, `delay`, `line`, `counter`, `random`, `scale`, `expr`, `print`,
`loadbang`, `inlet`/`outlet`, `notein`/`ctlin`/`midiout`, `makenote`, `poly`, `transport`, `value`, `preset`.
About 30 objects; every other message object is opx or after 1.0.
