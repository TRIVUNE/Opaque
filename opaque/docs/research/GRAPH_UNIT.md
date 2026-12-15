# What a code graph should be built from

Date: 2026-12-15. Question from the user: is "one graph = one function" the wrong premise, and is there a better way to draw any language as a graph that reads like Max or TouchDesigner?

Sources: three research notes in `graph-unit/`, each with a link per claim:
1. `graph-unit/1-prior-art.md`: language theory, tools that graph many languages, languages that are text and graph at once.
2. `graph-unit/2-tree-sitter-queries.md`: the query files our grammars ship, checked for all 138 languages at their pinned revisions.
3. `graph-unit/3-visual-languages.md`: Max, Pure Data, TouchDesigner, Blueprints, Node-RED, LabVIEW, and readability research.

Claims marked unverified in those notes stay unverified here. A second agent checked this file against them and the primary sources: `graph-unit/4-double-check.md` (32 confirmed, 0 wrong, 6 overstated, now corrected).

## The question has two parts

The problem has two parts, and only one of them was wrong.

1. **The unit of a graph:** what one graph shows (a function, a file, a scope, a selection).
2. **The method:** how the reader finds the elements of that unit (functions, parameters, writes, reads, scopes, control flow) in each language.

## 1. The unit: the premise was right, with the script graph added

Every source that could be read draws one body per graph (LabVIEW, Enso, the Node-RED unit and TouchDesigner's are unverified in note 1 and 3):
- **Analysis tools:** a control-flow graph and local data flow are built per function, in CodeQL and Joern (note 1, section 1).
- **Visual languages:** Blueprints draw a function graph or an event graph, LabVIEW a VI, Node-RED a flow tab, TouchDesigner a network inside a component, and Max a patcher (note 3, section 1).
- **Code with no function:** every tool has a top level that is a container of live boxes, not a function: a Pd canvas, a Max patcher, TouchDesigner's root `/` (a Base COMP), a Blueprint event graph (note 5, from the local docs and Unreal code maps). It is the idea ADR 0002 added as the script graph.
- **A language that is text and graph at once agrees:** in Enso one graph is one method body, one node is one statement line, and a cord is a variable name (note 6, from Enso's source). That is OPX's design today. Enso's graph code is AGPL, so ideas only.

So "one graph = one body" matches every tool found: a function, or the top level of a file. No source draws a whole file's statements and functions mixed in one graph by default. Note 1 lists that design as option C, a program dependence graph per file, and gives its risk: graphs too big to read, and collapsing them again needs a function rule.

**Verdict on the unit:** keep the body graph, meaning a function or the script graph. Proved against every source that could be read: the analysis tools, Pd, Max, TouchDesigner, Blueprints and Enso. LabVIEW and Node-RED stay unverified. No user study of readability exists for any of these tools (note 3, section 2).

## 2. The method: here the premise was weak

**Today:**
- **Hand-written tables:** a few languages (`languages` in `languages.ts`) say what each node type is.
- **Guessing:** the others have their node types guessed from their names with regular expressions (`guess.ts`). When the guess misses a function, the graph is wrong or missing, as with Elixir, Batch and CMake.

**No method avoids per-language rules.** Stack graphs, tree-sitter-graph, Joern and CodeQL all share one output shape but write rules for each language (note 1, section 2). So "one generic rule for every language" is not available anywhere. The question is who writes the rules.

**Tree-sitter's query files are rules someone else already wrote**, mostly the grammar authors, and nvim-treesitter for 24 languages (note 2):
- **`tags.scm`** names functions, methods and classes, and where they are.
- **`locals.scm`** names scopes, definitions (parameters, variables) and references (reads).
- **Coverage:**
  - 77 of our 138 languages ship one or both.
  - nvim-treesitter (Apache-2.0) adds `locals.scm` for 24 more.
  - 101 of 138 have at least one file. 37 have nothing.
  - The 24 from nvim-treesitter have `locals.scm` only, with no `tags.scm`, so they give no function names. Their names were matched to ours partly by guess.
- **Runtime:** VS Code's own Tree-sitter runtime (`@vscode/tree-sitter-wasm` 0.3.1) has the `Query` class that runs them.
- **Limits:**
  - They say nothing about control flow (if, loops, return).
  - Their capture names vary: 10 of 50 files use `@scope` instead of `@local.scope`.
  - Most definitions are untyped.
  - Some were written for highlighting, not navigation.
  - The licence of each nvim-treesitter file is not audited.

**Options for the method:**

| Method | Languages covered well | Control flow | Cost | Main risk |
| --- | --- | --- | --- | --- |
| Guessing (today) | 15 hand tables; the rest vary (20 languages keep a gap) | yes, by node names | none more | silent wrong graphs in guessed languages |
| A table per language, written by us | as many as we write | yes | very high for 138 | never finished |
| Query files first, then tables, then guessing (hybrid) | 101 with a query file (77 own, 24 nvim-treesitter `locals.scm` only), plus the hand tables | from node names, as today | one query loader, a name normaliser, query files bundled per grammar | a query written for highlighting misses a parameter, silently |
| A graph DSL per language (tree-sitter-graph) | as many as we write | yes | high, a Rust library and a rule file each | same as writing tables |

**Measured (2026-12-15).** A throwaway script ran each language's `locals.scm` through the `Query` class on its coverage sample, and compared it with today's reader on the function `mix`. Python's file is nvim-treesitter's; Racket's and Pony's are the grammars' own, at the pinned revision.

| Language | Parameters | Local writes | Reads of local names |
| --- | --- | --- | --- |
| Python | same (3 of 3) | about the same: the query adds the loop variable and `self.last`'s field, the reader writes `self` | about the same |
| Racket | same (2 of 2) | **query misses `sum` and `f`**: it only knows `(define (f x) ...)` and `lambda`, not `(define sum ...)` | **query misses `sum` and `f`** |
| Pony | same (2 of 2) | **query finds no local variable at all**: its file marks types, fields, methods and parameters only | **query misses all but the parameters** |

**Retest on real files and with `tags.scm` (2026-12-15, the same day).** The first test used our own coverage samples, which the reader was tuned to pass, so it favoured the reader. Two more tests (scripts: `graph-unit/tags-test.mjs`, `graph-unit/real-files-test.mjs`):

- **Finding functions, all 46 languages whose grammar ships `tags.scm`:** today's reader finds `mix` in 44, the tags query in 38. The query alone finds it only in Elixir (and in R, where the reader finds it but names the graph `function`). One query file fails to load (Common Lisp: a regular expression the runtime rejects).
- **Real files, per function** (5 Python files from this repo, 3 TypeScript files of OPX, Racket's `list.rkt` and Pony's `collections/list.pony` fetched from their projects):

| Language | Functions | Same parameters | Agreement on local writes | Agreement on local reads |
| --- | --- | --- | --- | --- |
| Python | 47 | 47 | 0.56 | 0.80 |
| TypeScript | 139 | 81 (the query misses arrow-function parameters) | 0.81 | 0.54 |
| Racket | 64 | 64 | 0.79 | 0.88 |
| Pony | 22 | 22 | 0.77 | 0.86 |

Agreement is the share of names both found. Part of the gap is how each counts: the reader puts loop variables in a loop box's inner graph and names unnamed function values `fn1`, `fn2`; the query does neither.

**Verdict on the method (corrected):** the query files are **not better** than today's reader. They find fewer functions (38 against 44), miss arrow-function parameters, and miss some locals (Pony). They are also not much worse on real code. So: **no gain from replacing or leading with them.** Two uses remain: `tags.scm` for Elixir, where the reader misses `def`; and the query files as a **second opinion in a test**, where a disagreement with the reader on real code points at a reader bug to look at.

**Earlier verdict, kept for the record:** on the coverage samples alone, the hybrid looked disproved for writes and reads. In 2 of 3 languages the query file knows less than today's reader, because it was written for highlighting. Queries only matched on parameters. Three languages are a small sample, but each failure is a concrete counterexample.

**What follows:**
- Keep today's reader (tables plus guessing) as the main method. It is not the weak point it looked like.
- Use a query file only for what it proved: function names and places (`tags.scm`) and parameters. That helps where the reader misses a function in a guessed language. Check this one language at a time against the coverage table.
- Fix the reader's real gaps with rules, as unit D did, and write down the ones that stay.

## 3. Readability: what visual languages do that OPX does not yet

Note 3 gives five rules. Each is tied to a source, and each is compared here with what OPX does.

| Rule (source) | OPX today | Gap |
| --- | --- | --- |
| Draw every dependency, hidden ones too (Cognitive Dimensions tutorial; TouchDesigner draws dashed lines for references) | cords for every name read; a type-only import cord is drawn only when lit | small |
| Order and data as two different lines (Blueprints: white execution wires beside data wires coloured by type, from the UE 5.5 source, note 5; Max hides order in position) | data cords only; each box has an order number; call cords have numbers when lit | **no order line for statements with side effects** |
| Keep a graph near 50 boxes and nest the rest (the Deutsch limit, an aphorism, not a measurement) | control boxes nest; cord stubs exist; grouping boxes is planned (ADR 0001, order step 6) | grouping not built |
| Keep state off the cords: one box per field or global (Node-RED context; Blueprint Get and Set boxes) | `cart.items.push(x)` passes `cart` through each box as an inlet and an outlet (D9) | **state runs along the cords** |
| Layout and colour help reading but never change meaning (TouchDesigner, Blueprints) | top-to-bottom layout, cord colours | small |

These are candidate units, not decisions. Each needs a grill with the user before it is planned.

## Answer to the user

- **The function as the unit was not the wrong premise.** Every tool found draws one body per graph, and the script graph is the missing case, which is now covered.
- **Reading the elements from Tree-sitter's query files looked better, and measured no better.** On real files they mostly agree with today's reader, find fewer functions, and miss some parameters and locals. Today's reader stays the main method; the query files can serve as a second opinion in a test, and `tags.scm` can help Elixir.
- **To read like Max or TouchDesigner,** the two largest gaps are an order line for statements with side effects, and state shown as its own box.

## Not proved

- Every claim marked unverified in the three notes: LabVIEW, Enso, Sourcetrail, Pure Data's own wording, Node-RED link nodes, and the 1987 and 1991 papers themselves.
- The 37 languages without query files, including Batch, CMake, Erlang, Perl, VHDL and WebAssembly text. They stay with tables or guessing.
- The query tests covered 46 languages for finding functions and 4 for locals, on 10 real files. Neither side is the truth; disagreements were sampled, not all judged by hand.
