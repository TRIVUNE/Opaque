# 8. Blocks, frames and big graphs

Question: how do block and frame editors draw code, what does the evidence say about readability, how do big patches stay readable, and what should OPX draw for control flow. Claims carry a source; "unverified" means I could not confirm it. Fetches were summarised by a small model, so exact wording is not quoted from the pages unless stated.

## 1. Block and frame editors

| System | What a block/frame is | Licence (source) |
| --- | --- | --- |
| Google Blockly | "interlocking, graphical blocks" for variables, logic, loops (github.com/google/blockly) | Apache-2.0 (repo page) |
| Scratch Blocks | Library on top of Blockly (now a dependency, not a fork, Blockly 12); no code generators, it drives the Scratch VM (github.com/scratchfoundation/scratch-blocks) | Apache-2.0 (repo page) |
| Droplet (Pencil Code) | Blocks drawn over real text; "re-envision block programming as text editing" (github.com/droplet-editor/droplet) | MIT (repo page) |
| Snap! | Scratch-like blocks with first-class procedures (github.com/jmoenig/Snap) | AGPL-3.0 (repo page) |
| Strype | "frame-based editor for Python", browser, for secondary schools (github.com/k-pet-group/Strype) | AGPL-3.0 (repo page); name and logo reserved |
| Stride (BlueJ/Greenfoot) | Frame-based editor, Java-like | not checked: unverified |
| Scratch itself (the app) | not checked: unverified |  |

Shapes: Blockly, Scratch and Snap draw a statement as a stackable block, an expression as a block that plugs into a socket on another block, and if/loops as C-shaped blocks that hold a stack of inner blocks. That is nesting, not wires. I did not open the Blockly docs page that defines the shape rules (docs.blockly.com): unverified, the C-shape description is from general knowledge.

Text and blocks the same (Droplet): its README says a language mode is a parser class that reads the raw text and places Blocks, Sockets and Indents at line and column bounds in that text (github.com/droplet-editor/droplet). So the text is the source and the blocks are a view over it. This is the same contract as OPX (text is the truth). The page did not describe the reverse path in detail (block edit to text); unverified. Blockly is the opposite: a block tree is the truth and a generator writes text (Scratch Blocks states it has no generators). A Blockly-style one-way generator would break the OPX rule.

Frame-based editing: the editor holds a structured tree, shows frames in a vertical stack, and prevents syntax errors by only offering legal frames. Source for the definition: Kölling, Brown, Altadmri, "Frame-based editing: Easing the transition from blocks to text-based programming", search hit kar.kent.ac.uk (I did not open the paper): unverified in detail. Strype and Stride keep the code as text-like lines, so a frame editor is nearer to text than blocks are.

Licence consequence for OPX (rules: permissive only): Blockly, Scratch Blocks and Droplet may be taken (keep headers, list in `opaque/THIRD_PARTY.md`). Snap! and Strype are AGPL: ideas only, no code.

## 2. Evidence on readability

Measured results found:

1. Weintrop and Wilensky 2017, ACM TOCE 18(1), article 3, doi 10.1145/3089799. Read from the PDF text. A 5-week quasi-experiment, two classes of one high school, same curriculum, block vs text version of one environment (Pencil Code). Post-test mean 66.6% (SD 13.4) for blocks, 58.8% (SD 14.6) for text, t(52)=2.03, p=0.041, d=0.58. Blocks students showed greater learning gains and more interest in later computing courses; text students saw their work as closer to professional programming; no difference in enjoyment (p=0.62). Limits: novices, two intact classes, small samples (df 52), learning of concepts, not reading large programs.
2. Price et al., ICER 2016, "Evaluation of a Frame-based Programming Editor" (isnap.csc.ncsu.edu/home/public/publication/price-2016-icer, search summary only). Middle schoolers in Greenfoot, Java editor vs Stride: the Stride group spent less time on syntax edits and on non-compilable code; frustration and satisfaction were similar. I did not read the numbers: unverified.
3. Altadmri, Kölling, Brown, COMPSAC 2016: predicted time lost to syntax errors from the Blackbox novice data; a prediction, not a live study (search summary: unverified detail).
4. Green and Petre 1996, J. Visual Languages and Computing 7:131-174, "Usability analysis of visual programming environments: a cognitive dimensions framework". It applies the cognitive dimensions to dataflow languages. Secondary summaries say dataflow makes dependencies visible locally but long-range dependencies stay hard to follow (neverworkintheory.org entry and others; I could not open the paper text, so the LabVIEW detail is unverified).
5. Green, Petre and Bellamy 1991 (cited in cl.cam.ac.uk/~afb21/publications/VL96.html): some programming tasks were done worse in a visual language than in text. Task details not given on that page: unverified. The same page cites Petre and Green 1993: reading a diagram is a learned skill (circuit designers).

Not found: any controlled study that compares a node graph against text on comprehension of one large function. I searched for it and did not find one. Treat "node graphs are more readable" as unproven. The only direct evidence is for novices and for blocks.

## 3. Big visual programs in practice

Max (local docs `C:\Users\Rog\Programming\_resources\max-docs\how-it-works\userguide_patching.md`):
- Presentation mode: an object is added with `@presentation`, a patch can open in it, and the docs call it useful for bpatchers used "as high-level modules" (lines 137-155). It is a second layout of the same objects, so the working view stays complete.
- Subpatchers and bpatchers: patch search reports matches "in a subpatcher" and lets you jump in (line 271); a bpatcher can have its own view (line 230). A bpatcher shows a subpatch inline in the parent. The file `userguide/bpatchers` itself was not opened: unverified.
- `encapsulate`, send/receive in Max: not found in the files grepped; unverified.

Pure Data (`C:\Users\Rog\Programming\_resources\sources\pure-data\doc\1.manual\2.theory.of.operation.htm`, section 2.8):
- Two mechanisms, "one-off subpatches" and "abstractions"; both appear as an object box in the parent. `[inlet]`/`[outlet]` objects inside create the inlets and outlets of the box, in the same left-to-right order.
- A subpatch is saved inside the parent file; an abstraction is a separate file, and changing it affects every instance.
- Graph-on-parent subpatches show part of the inside in the box (about line 380 and 595). Autopatching with `[pd]` creates a subpatch around a selection with inlets (line 672).
- Section 2.5 (about line 1412) advises one algorithm per subpatch.
- Send/receive: Pd has `[send]` and `[s]` (hits in the same file); I did not read the section that defines them: unverified.

Pattern in both: the answer to a big patch is a box that hides an inner patch, with named inlets and outlets, plus a separate layout for the interface. This is the same as OPX's "if/for are boxes holding inner graphs."

## 4. Enso

Facts confirmed: Enso has "two syntaxes, visual and textual. Both are first-class, and are truly equivalent ways to represent and manipulate the program" (github.com/enso-org/enso/blob/develop/docs/syntax/README.md). Licences from the repo README: the engine is Apache-2.0; the IDE (`app/gui`) is AGPL-3.0; the binaries are under a separate licence. The product page says the graph editor shows a component's configuration "at a glance" (help.enso.org).

Not confirmed: how a long method looks, how nodes collapse, how if/case is drawn. The docs I could fetch did not say, and one general search returned no Enso page. Per the task I did not read the AGPL code. Unverified: recommend opening `docs/syntax/` pages (functions, macros) and the IDE help in a later pass.

## 5. Conclusions

1. For novices, nested blocks have the only direct evidence: higher post-test scores, d=0.58 (Weintrop and Wilensky 2017). It does not cover large programs or experts, so it does not prove nested blocks beat boxes for a long function.
2. For text and drawing to stay equal, Droplet's design is the model: text is the source, the view is placed over text positions (github.com/droplet-editor/droplet). OPX already follows this; Blockly's block-tree-to-text generator does not fit.
3. For big functions, the practice in Max and Pd is the inner-graph box with named inlets and outlets, and a jump into it (Max patch search "in a subpatcher", userguide_patching.md line 271; Pd section 2.8). That backs "if/for are boxes holding inner graphs" and also collapsing a run of statements into one such box.
4. For data, cords are right where the writer and reader are near each other; dataflow shows local dependencies but long-range ones stay hard (Green and Petre 1996, secondary summary). So a cord to a far-away statement should offer a name label or a "go to source" instead of one long wire (inference, no direct test).
5. For order of side effects, no source I read tests a drawing; frame editors keep a vertical stack, which keeps order obvious (Stride, Kölling et al., unverified in detail). Hybrid proposal: data as boxes and cords; the order of statements as a top-to-bottom stack, with if/loops as C-shaped containers holding inner stacks (blocks for control), each container collapsible to a single box showing its inputs and outputs like a Pd subpatch.
6. Risk: no found study compares node graphs and text for comprehension (searched, none found). Run an OPX check on real functions (count crossings, long cords, readers' task times) before claiming the hybrid reads better.

## Could not confirm

Blockly shape docs; Stride and Scratch app licences; Price et al. numbers; Kölling journal paper text; Green and Petre LabVIEW findings; Max `encapsulate`, send/receive, bpatcher page; Pd send/receive section; everything on how Enso draws long methods, collapse and if/case.
