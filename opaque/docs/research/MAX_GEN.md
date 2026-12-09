# Max 9 gen: how it works and what OPX takes

Studied from: the gen user guide, the reference pages of `gen~`, `gen.codebox~` and `jit.gen.codebox`, and the
`examples/gen` folder (110 files) of the Max 9 install on this PC, on 2026-12-09. Docs and examples only; nothing
copied (operator names and our own short snippets only). Max was not opened.
Observed = read in a file, or counted by a throwaway script over the example files. Inferred = our reading.

Paths are shortened: `UG/` = `Max 9\resources\docs\userguide\content\`, `REF/` = `Max 9\resources\docs\refpages\`,
`EX/` = `Max 9\examples\gen\`. The user guide pages are compiled MDX inside JSON; the text was read from them.
There are no separate reference pages for the single gen operators (`in`, `out`, `param`, `history`, `delay`,
`data`, `buffer`, `setparam`, `expr`, `codebox`); their one-paragraph descriptions sit in the two operator lists
`UG/gen/gen_common_operators.json` and `UG/gen/gen~_operators.json`.

## 0. What gen is
- A second language inside Max: a patcher made only of gen operators, compiled as a whole to machine code (or to
  GLSL for graphics) instead of passing messages between live objects. Boxes and text are two spellings of one
  program: `UG/gen/_gen_overview.json`, `UG/gen/gen_genexpr.json` (observed).
- One family, four hosts: `gen` (events), `gen~` (audio, per sample), `jit.gen` / `jit.pix` (matrices) and
  `jit.gl.pix` (GPU textures). A gen patcher is stored in the host box or in a file: `.gendsp` for audio,
  `.genjit` for Jitter (`UG/gen/_gen_overview.json`, observed).
- A `.gendsp` is an ordinary Max patcher file in JSON: a list of boxes (class, typed text, stored inlet and
  outlet counts, position) and a list of cords (source box and outlet, destination box and inlet). Cords carry no
  name (`EX/freeverb_allpass.gendsp`, `EX/crossover.gendsp`, observed).

## 1. A gen patcher is a function
- Inputs and outputs are boxes: `in N` and `out N`. The number is the position. A box may add a label with
  `@comment`, and `in` may add `@default` and `@min`; a bare name also works. Seen in `EX/gen~.biquad.maxpat`
  (`in 4 @comment Q @default 0.5 @min 0.000001`), `EX/crossover.gendsp` (`out 2 @comment hi`) and
  `EX/gen_resonator.gendsp` (`in 5 bw`) (observed).
- The outer `gen~` or `gen` box takes its ports from those boxes: inlets = the highest `in N` (at least 1),
  outlets = the highest `out N` (at least 1). Counted over the 185 gen boxes with a patcher inside in the example
  files: 180 follow the rule; the other 5 are in one speed test, `EX/perf_gen_biquads.maxpat`, and are not
  explained (observed). The number, not the position on screen, sets the port order (inferred).
- `param name default` is not an input of the box. It is a named control: reached by sending the name as a message
  to the `gen~` box, or by writing `@name value` in the box text. The value in the box wins over the default in the
  patcher, but only one patcher level deep. A `history` can be named the same way. Limits go on the param as
  `@min` / `@max`; the limit may be an expression such as `samplerate/2` (`UG/gen/_gen_overview.json` "Setting
  Parameter Defaults"; `EX/crossover.gendsp`) (observed).
- An unconnected audio input can be set by sending a number to the box (`REF/msp-ref/gen~.maxref.xml`, observed).
- Inside a subpatcher or an abstraction a param behaves like a named inlet with a default: unwired, it is a
  constant equal to its default (`UG/gen/_gen_overview.json`, observed).
- Everything inside is one 64-bit float; there are no int / float types (`UG/gen/_gen_overview.json`, observed).

## 2. The codebox
- A codebox is a box of class `codebox`. The file stores the code as one string beside the stored inlet and outlet
  counts (`EX/gen~.biquad.maxpat`, observed). `expr` is the same thing for one line, without the editor features;
  `gen.codebox~` and `jit.gen.codebox` are the codebox as a stand-alone Max object outside any gen patcher
  (`UG/gen/gen_genexpr.json`, `REF/msp-ref/gen.codebox~.maxref.xml`, `REF/jit-ref/jit.gen.codebox.maxref.xml`).
- Ports come from the words in the code: `in1`, `in2`, ... for inlets and `out1`, `out2`, ... for outlets; plain
  `in` and `out` mean `in1` and `out1` (`UG/gen/gen_genexpr.json`, observed). A script over all 53 distinct
  codeboxes in the examples confirms it: inlets = highest `inN` used (at least 1); outlets = highest `outN` used,
  and none when the code never uses `out` (4 boxes that seem to work only on buffers and data). No example skips a number, so
  what a gap does is not shown; the "highest" wording suggests an unused inlet (inferred).
- `in1` inside a codebox means the codebox's own first inlet, not the patcher's `in 1` box. In
  `EX/gen~.biquad.maxpat` three `in` boxes are wired to a codebox with three inlets (observed).
- It mixes freely with patched boxes. The same file wires a codebox with five outlets, one per filter
  coefficient, into a `gen` subpatcher box with six inlets (observed). A codebox is a box like any other.
- Shorthand: one bare expression with no assignment is the output (`out1` implied, no semicolon). With several
  statements every one needs its semicolon (`UG/gen/gen_genexpr.json`, observed).
- Size: no limit is stated. The 53 distinct examples run from one line (the `out=0` starter in
  `EX/dynamicexpr.maxpat`) through a median of 23 lines to 296 lines (`EX/gen~.chopper_repeat.maxpat`) (observed).
- Errors: the guide says multi-line code without semicolons gives errors, and that in the Jitter flavours the first
  argument of `sample` and `nearest` must be a patcher input, checked even through function calls
  (`UG/gen/gen_genexpr.json`). The patch
  compiles in the background after each edit; an Auto-Compile switch and a Compile button sit in the bottom toolbar
  (`UG/patcher_window.json` "Gen Window"). What an error looks like on screen is not in the shipped files: not found.

## 3. GenExpr: the text form
- Every operator is a function in text: inlets are the arguments, outlets are the return values. Most operators
  also exist as globals, constants or declarations (`UG/gen/gen_genexpr.json`, observed).
- C-like syntax. Variables are local to their scope and need no declaration. No types. No arrays (observed). There
  are `if` / `else if` / `else`, `for`, `while`, `break`, `continue`, with a guard against endless loops.
- Several results: a list on the left takes a list on the right (`q, r = f(a, b)`). Extra names on the left get 0.
  Extra results on the right are dropped, and the compiler removes the work behind a result nobody uses
  (`UG/gen/gen_genexpr.json`, observed).
- Own functions: written before the statements, arguments by name only, any number of return values, callable
  from the body like an operator. `EX/gen~.gcd_and_lcm.maxpat` has one function calling another;
  `EX/moogLadderFilter.genexpr` is a whole filter as one function in its own file. `require` loads such a
  `.genexpr` file once; saving it on disk recompiles the users (`UG/gen/gen_genexpr.json`, observed).
- Function attributes: a function may declare named settings with defaults, written `key = value` at the call. Unlike
  the fixed attributes of built-in operators they may be expressions (`UG/gen/gen_genexpr.json`, observed).
- A name the compiler cannot find as a function is looked up as a `.gendsp` abstraction on Max's search path, if it
  is a valid identifier (letters, digits, underscore) (`UG/gen/gen_genexpr.json`, observed).
- Declarations in text: `Param` (default, then `min=` / `max=`), `History` (names, each with a start value),
  `Delay` (name, length), `Data` (name, length, channels), `Buffer` (name). Seen in `EX/gen~.filters.maxpat`,
  `EX/gen~.routing.maxpat` and `EX/gen~.haar.wavelet.maxpat` (observed). `Param` and a patched `param` box of the
  same name are the same parameter.
- A declared `Delay` is then used through methods, `name.write(x)` and `name.read(t)`: the object-with-methods form
  of the `delay` box and its ports (`EX/gen~.haar.wavelet.maxpat`, `EX/gen~.cross-correlation.maxpat`, observed).
- State as boxes: `history` is a one-sample delay. A cord loop is illegal in a gen patch (everything runs at once),
  so the only legal loop passes through `history` (or `delay` with feedback on) (`UG/gen/_gen_overview.json`).
- State as code: a `History` variable keeps its value between samples. Reading it gives the old value, assigning it
  sets the next one. The description of `dcblock` in `UG/gen/gen~_operators.json` writes the filter exactly that
  way: declare the memories, compute, store the new values at the end (observed). `EX/gen~.filters.maxpat` does the
  same (observed).
- A function may declare its own `History`. `EX/gen~.routing.maxpat` calls one such function four times for four
  oscillators, so each call site has to own a separate memory (inferred; the example only works that way).
- Branches and loops exist only in text. In patch form there are `?` (switch), `gate` and `selector`, and the guide
  says all boxes always fire together, so every input is computed (`UG/gen/gen_common_operators.json` "Route",
  `UG/gen/_gen_overview.json`) (the lists are observed; "every input is computed" is inferred).
- No messages at all: no hot or cold inlets, no firing order, no UI boxes. `send` / `receive` work by name inside
  one patcher only; two sends of one name add up (`UG/gen/_gen_overview.json`, observed).

## 4. Boxes and text, both ways
- Boxes to text: yes, one way. The Code button of the gen window opens a sidebar with the GenExpr the patch
  produces; the guide says you may copy it into a codebox (`UG/patcher_window.json` "Gen Window"). Boxes without a
  name get a made-up one in the form operator name plus a number, and an unwired param of a subpatcher shows as a
  constant assignment (`UG/gen/_gen_overview.json`, observed). The same patch can be exported as C++ with the
  `exportcode` message; `@exportfolder` sets the folder and `@autoexport` redoes it after each edit
  (`REF/msp-ref/gen~.maxref.xml`, observed).
- Text to boxes: no tool found. A codebox stays one box; nothing turns it into operators. The scripting examples
  build a gen patcher by hand: they create a codebox, guess the inlet count by searching the code for `in<N>` words,
  then create and wire the `in` and `out` boxes (`EX/dynamicexpr.js`, `EX/genpatcherscripting.js`) (observed).
- What boxes to text loses (inferred; the sidebar text is not stored in the patch file): box positions, comments,
  colours, the grouping into subpatchers, and the box's own identity (made-up names replace it).
- What text to boxes loses: nothing is lost, because the text stays exactly as typed inside the codebox. What is
  missing is the inside view: no cords or ports for single statements.
- The guide's advice is to pick per problem, with no speed difference between the two spellings; short flows
  patched, repeated or involved functions written as text (`UG/gen/gen_genexpr.json`, observed).

## 5. Modularity
- An abstraction is a `.gendsp` file used by typing its name into a box. This is shorthand for the `gen` operator
  with `@file name`. The box gets as many inlets as the file has `in` boxes (`UG/gen/_gen_overview.json`).
  `EX/freeverb.gendsp` uses a comb file in seven boxes (4 inlets) and an allpass file in four boxes (3 inlets), and
  once each in the `gen @file` spelling (observed).
- A subpatcher is the `gen` operator without a file; it can carry `@title`. `EX/gen~.biquad.maxpat` builds a
  `gen~ @title peaknotch` that holds a `gen @title biquad` (observed). Double-click opens either.
- `setparam name` is the only way to drive a named param of a subpatcher or abstraction from a cord, because params
  do not create inlets there (`UG/gen/_gen_overview.json`). The examples never use it (no hit in `EX/`).
- Local wires without cords: `send` / `receive` (`EX/freeverb.gendsp` broadcasts `fb` and `damp` to 8 comb boxes).
- Arguments become constants: an argument replaces the inlet it stands for. `*` is stored with 2 inlets, `* 0.5`
  with 1 (`EX/gen_resonator.gendsp`, observed). An argument may be a small expression over numbers, `inN` and param
  names, such as `* twopi/samplerate` (`EX/crossover.gendsp`) or `+ spread` (a param name, `EX/freeverb.gendsp`).
  Attributes (`@name value`) are fixed when the box is made; they pick a variant of the operator.

## 6. Small things that make it pleasant
- The box text is the whole interface: type the operator, its arguments and attributes, and the box appears with the
  right ports. No dialog. `UG/gen/_gen_overview.json`, `EX/` (observed).
- An unconnected inlet uses the argument; with no argument it uses a default, mostly 0, named in the inlet's help
  text. Two cords into one inlet are added (`UG/gen/_gen_overview.json`, observed).
- Named constants stand in for numbers anywhere: `pi`, `twopi`, `halfpi`, `samplerate` and others, in lower or upper
  case. `f 556` is a box that outputs a constant (`UG/gen/gen_common_operators.json`, `EX/freeverb.gendsp`).
- Two buttons in the left toolbar of the gen window list all operators by category and the built-in `.gendsp`
  abstractions (`UG/patcher_window.json` "Gen Window"). Comments are ordinary boxes without ports; the resonator
  labels its three coefficients with one-letter comments (`EX/gen_resonator.gendsp`) (observed).
- `@comment` on `in` / `out` documents the port. `@default` and `@min` / `@max` give a start value and limits.
- Gen operator attributes are written in the box text, not changed from an inspector, because nothing is a message
  at run time (`UG/gen/_gen_overview.json`). Max's own inspector is covered in `MAX_INSPECTOR.md`.
- Auto-compile: an edit is audible or visible at once; it can be switched off for slow patches.

## What OPX takes, for every language
OPX shows real code as boxes (D2 to D13, D20, D24 in `PLAN.md`), so each gen idea is mapped to code, not to a patch.
1. **A function's signature as `in` / `out` boxes (D5, D6, D20).** OPX already draws the parameters at the left edge
   and the return value at the right. Take gen's rule that position is the number: the order in the signature is the
   order of the ports, the identifier is the label, a doc comment is gen's `@comment`, and a default value or
   declared type is gen's `@default` / `@min`. A returned tuple gives one inlet per element on the right box, as
   `out 2` does in gen. Difference: code has several `return`s (D8); gen's `out` boxes are all live at once.
2. **The code box (D24) is gen's codebox.** The same contract: one box, any number of statements (gen examples go
   to 296 lines), ports taken from the text, mixed freely with other boxes, edited in place. Difference: gen fixes
   its ports with reserved words (`in1`, `out1`); OPX cannot reserve words in 138 languages, so it reads the ports
   from the variables the code reads and writes (D5).
3. **The port override comment (D24) is gen's declaration.** In gen the words `inN` / `outN` are the ports. In OPX
   the reader is the default and the comment is written only when the user overrides it. Borrow gen's shape for the
   comment: a position number, a name and an optional default, in the language's own comment syntax. Gen's wording
   ("highest number wins") also suggests that naming port 5 while nothing reads port 4 leaves an unused inlet 4; that
   is inferred, so test it before copying it. This is a suggestion to decide at Step 5.b, unit C.
4. **An unconnected inlet's default is a literal argument in the code.** Gen's `+ 0.5` is the call `add(x, 0.5)` or
   `x + 0.5` in code. The literal is the inlet's value: the box shows it on the inlet, typing a number replaces only
   that literal (D13), and a cord replaces the literal with a variable name. Open question: what Delete on that
   cord puts back (the remembered literal, the parameter's default from the signature, or nothing, which is what
   Step 5 does today). Do not take "two cords into one inlet add up": an argument holds one value, so refuse a second
   cord (D20). Do not hide the inlet because it has an argument; D20 wants a call box to show every parameter.
5. **`history` is a loop-carried variable.** Gen needs `history` because its graphs may not loop. In code a value
   that comes round again is a variable that a loop both reads and writes: by D7 it is an inlet and an outlet of
   the loop box, so draw a cord from that outlet back to its own inlet, marked as carried, with the start value from
   the line before the loop. Across calls, the same idea is a field or module variable, which D9 already shows as
   a box with an inlet and an outlet; gen's `Delay` with `.write` / `.read` is the same shape as `cart.items.push(x)`.
   The meaning kept is "the value from last time round", not "last sample".
6. **Abstractions are calls to another function (Step 5).** Typing a function's name gives a box whose inlets come
   from that function's signature (D20); double-click goes to its definition (done). Gen's second spelling
   (`gen @file name`) has no counterpart. Gen's unnamed subpatcher is OPX's function value (D10) or inner graph
   (D3, D7). `require` is an import line: not a box. Many calls to one function are many boxes; one edit in the
   definition changes all, as in the seven comb boxes.
7. **A constant or short expression typed into a box is a code box with one expression (D24).** Typing `x + 0.5`
   makes a code box; the reader finds `x` free and gives it an inlet, as gen does for `1+in2` in an argument. The
   box inserts one statement using the language's "assign a result" text (D14). Name an unnamed result like gen does
   (operator plus number, for example `add_1`), only when the user types no name. Gen's argument expressions
   (`twopi/samplerate`) match D4: any other expression is a box showing its text.
8. **Boxes and text: gen goes one way, OPX both ways (D2, D13).** Gen shows generated code in a sidebar and never
   reads it back; a codebox stays opaque. OPX keeps the text as the only truth, so nothing is lost either way
   except box positions (D12; hidden file in Step 6). Keep gen's escape hatch: text the reader cannot turn into
   ports stays a box showing its text (D4), exactly the role of the codebox. Do not copy gen's made-up names for
   unnamed boxes into the file except when an edit adds a statement (point 7).
9. **Defaults and limits come from the language, not from new syntax.** Gen's `@default`, `@min`, `@max` are read from
   default parameter values and declared types, through hover and signature help (Step 3.c units E and F). OPX adds
   no annotation syntax to any language.
10. **The operator browser is completion from the workspace (D24).** Gen lists operators by category plus a second
    list of abstractions. OPX can group workspace functions by file or module and show each signature beside it, so
    "add a box" is as quick as typing a name in Max.
11. **Instant feedback instead of a compile step.** Gen compiles on each edit with a switch to stop it. OPX has no
    compile step: the text model changes, the graph redraws. For a code box the language's own diagnostics show in
    its editor, and the box keeps its last readable ports (a suggestion; gen's error display is not documented).
12. **What gen has that OPX cannot take for general languages, said plainly.**
    - The time model: every box runs once per sample, `history` is a one-sample delay, delays are in samples, and
      `samplerate`, `vectorsize` and per-operator update rates exist. General code has calls and loops, not a tick.
    - Order does not matter in gen because everything fires together. In code it matters, so D11 shows the number.
    - Fan-in sums, one numeric type, no arrays or strings, and named params set from outside by messages: OPX
      carries typed values (D20), and a cord is a variable (D6).
    - Control flow only in text: gen has no `if` or loop box, and `?` computes both inputs. Most languages are mostly
      control flow, so OPX needs boxes with inner graphs for them (D4, D7).
    - Whole-patch compiling, removal of unused work and export to C++ or GLSL: the OPX program runs exactly as written.
    - Matrices, vectors and swizzles of the Jitter side of gen: no counterpart.
