# Double check of GRAPH_UNIT.md (research 4)

Date: 2026-12-15. Each line: claim, status, source. Primary pages fetched again on this date. "Overstated" and "dropped label" count as UNSUPPORTED.

## A. Load-bearing facts, re-checked at the primary source

1. CONFIRMED. tags.scm capture form is `@role.kind` plus inner `@name` and optional `@doc`; vocabulary `@definition.class/function/interface/method/module`, `@reference.call/class/implementation`. https://tree-sitter.github.io/tree-sitter/4-code-navigation.html
2. CONFIRMED. locals.scm captures `@local.scope`, `@local.definition`, `@local.reference`; default path `queries/locals.scm`. https://tree-sitter.github.io/tree-sitter/3-syntax-highlighting.html
3. CONFIRMED. The official page defines no dotted sub-kinds such as `@local.definition.parameter`; nvim-treesitter's python locals.scm does use them (lines 30-40).
4. CONFIRMED. `node_modules/@vscode/tree-sitter-wasm` version is 0.3.1. `wasm/web-tree-sitter.d.ts` has `export class Query` (line 893) with `constructor(language, source)`, `matches`, `captures`, `captureNames`, `predicatesForPattern`, `setProperties`, `assertedProperties`, `refutedProperties`; `Language.query(source)` at line 324; built-in predicates `match?`, `eq?`, `not-eq?`, `any-of?`, `not-any-of?`, `is?`, `is-not?`, `set!`.
5. CONFIRMED. nvim-treesitter licence is Apache-2.0, default branch main, not archived, last push 2026-12-12 (GitHub API).
6. CONFIRMED. nvim-treesitter has `runtime/queries/python/locals.scm` (HTTP 200). It has 151 `locals.scm` and 0 `tags.scm` in the tree.
7. CONFIRMED. github/stack-graphs is archived, last push 2025-09-09 (GitHub API; licence field reads Apache-2.0).
8. CONFIRMED. TouchDesigner: "Dashed straight gray lines indicate other data references" (Python expression, exported CHOP channel, stored operator path); coloured wires join operators of one family; data flows left to right. https://derivative.ca/UserGuide/Network (curl got 403; read with WebFetch).
9. CONFIRMED. Max tutorial 5: right-to-left then bottom-to-top; the connected inlet location, not the cord path, decides; `bangbang` and `trigger` make order explicit. https://docs.cycling74.com/max8/tutorials/basicchapter05
10. CONFIRMED. `src/vs/workbench/contrib/opaque/common/graph/cordColours.ts` exists. It colours cords by a user-picked colour (red, orange, yellow, green, blue, purple), saved per cord key. It does not colour by meaning or type. GRAPH_UNIT's "cord colours" is true, but they are a user choice, so the "colour by kind of value" idea is not yet done.
11. CONFIRMED. `grammars.json` has 362 grammars; licences MIT 317, Apache-2.0 30, ISC 4, CC0 3, Unlicense 3, 0BSD 2, Apache-2.0 WITH LLVM-exception 2, BSD-3-Clause 1.

## B. Coverage spot-check (raw.githubusercontent.com at the pinned revision, HEAD where none is pinned)

12. CONFIRMED. racket: tags.scm 200, locals.scm 200 (both).
13. CONFIRMED. pony: both 200.
14. CONFIRMED. lua: both 200.
15. CONFIRMED. swift: both 200.
16. CONFIRMED. python: tags.scm 200, locals.scm 404 (tags only).
17. CONFIRMED. kotlin: both 404 (nothing; nvim-treesitter fills it).
18. CONFIRMED. zig: both 404 (nothing; nvim-treesitter fills it).
19. CONFIRMED. perl: both 404 (stays with nothing).
20. CONFIRMED. erlang: both 404 (stays with nothing).
21. CONFIRMED. crystal: both 404 (stays with nothing). scheme and bash also 404, as the note says.
22. CONFIRMED. The Racket snippet (`(symbol) @local.reference`, head-word matching) and the Pony file (`@scope`, `@reference` with no `local.` prefix) match the note.

The totals (77, 24, 101, 37, 46/61/30, 10 of 50 unprefixed) were not recounted: 10 languages is a spot-check, not an audit. All 10 agree with the note.

## C. Claims in GRAPH_UNIT.md against the notes

23. CONFIRMED. Per-body graphs: CFG and local flow per callable in CodeQL and Joern (note 1 section 2). Blueprint graphs, Node-RED tab (note 3 Concepts page), TouchDesigner network inside a component, Max patcher (note 3 table).
24. UNSUPPORTED (overstated). "Code with no function: each tool gives it a named home ... TouchDesigner's root component". Note 3 says: "I found nothing in primary sources for any of the six"; the root component is unverified; Max and LabVIEW are not covered; note 1 marks the Node-RED unit as unverified. GRAPH_UNIT's "(partly unverified)" is too weak for "each tool".
25. UNSUPPORTED (overstated). "Every source draws one body per graph ... Proved against the sources listed." The LabVIEW, Node-RED unit, Enso and TouchDesigner cells are unverified in the notes, and no source was found that draws a whole file. The sources support "no counter-example found", not "proved".
26. CONFIRMED. No source draws statements and functions mixed in one graph; option C (PDG per file) and its risk are in note 1 section 4.
27. UNSUPPORTED (not in the notes). "15 languages have hand-written tables, the other 123 are guessed." Neither number is in the three notes. `languages.ts` has a `languages` record of roughly 14 to 34 keys, depending on whether override entries and shorthand keys count; I did not settle the figure. The coverage counts of 138 and 224 skipped are in `COVERAGE.md`.
28. CONFIRMED. Elixir, Batch and CMake are guessed-table gaps (`COVERAGE.md` lines 23, 32, 43 and the Known gaps section).
29. CONFIRMED. No method avoids per-language rules: stack-graphs, tree-sitter-graph, Joern, CodeQL (note 1 section 2).
30. UNSUPPORTED (overstated). "Tree-sitter's query files are rules the grammar authors already wrote." For 24 of the 101 languages the only file is nvim-treesitter's, written by its maintainers. Note 2 also flags that file licences are unaudited.
31. CONFIRMED. Numbers 77, 24, 101, 37 and the 10-of-50 `@scope` figure match note 2 (spot-checked only, see B).
32. UNSUPPORTED (overstated). Options table: "101 with queries" under "Languages covered well". The 24 added by nvim-treesitter have `locals.scm` only and no `tags.scm`, so they give no function names. The alias matching to nvim folder names is guessed in note 2 (five hand aliases). "Covered well" is not shown.
33. CONFIRMED. Limits: no control flow, names vary, definitions mostly untyped, some written for highlighting, licence not audited (note 2 section 4).
34. CONFIRMED. The method verdict is "open, not proved" and the three-language check is the note 2 next step (Python, Racket; Pony is GRAPH_UNIT's addition and is fine, its query files exist).
35. CONFIRMED. Readability rows 1 to 5 match note 3 section 4, including the Deutsch limit as an aphorism.
36. UNSUPPORTED (dropped label). "Blueprints' execution wires" as the model for an order line: that execution wires differ from data wires in colour is unverified (note 3); the Graphs page does support two kinds of wire. Low risk, but the label is dropped.
37. CONFIRMED (OPX facts, not in the notes). D9 (`cart.items.push`) and D11 (order number per box) are in `PLAN.md`; type-only cords hidden until lit are in `render.ts` and `layout.ts`; ADR 0001 check 6 has the group box. "Grouping not built": not checked.
38. CONFIRMED. The "Not proved" list matches the notes' unverified lists (LabVIEW, Enso, Sourcetrail, Pd wording, Blueprint colours, Node-RED link nodes, the 1987 and 1991 papers).

## Small errors in the notes (not in GRAPH_UNIT)

- Note 2 says HEAD was used for 13 grammars without a pinned revision. `grammars.json` has 16 entries with no revision (over all 362). I did not check how many of the 138 that is.
- Note 2's Python tags excerpt leaves out the `@definition.constant` rule that the file has. The point it makes still holds.

## Counts

CONFIRMED 32, WRONG 0, UNSUPPORTED 6 (items 24, 25, 27, 30, 32, 36).

## Verdicts

- **Unit (keep the body graph): Open, leaning proved.** No counter-example, and CodeQL, Joern and Blueprints are confirmed. "Proved" is too strong while the LabVIEW, Node-RED unit and TouchDesigner cells are unverified and the "named home for loose code" claim covers two tools at most.
- **Method (query files first, hybrid): Open.** The facts it rests on are proved: the `Query` class exists in 0.3.1, the capture names are right, the spot-checked coverage is right. That the queries read better than today's reader is untested, as GRAPH_UNIT says. The "101 covered well" and "authors already wrote" wording should be softened.
- **Readability (five rules, two gaps): Proved as a reading of the sources, Open as a claim of benefit.** The TouchDesigner and Max facts are confirmed and the gaps in OPX are real (D9, D11). No source measures that these rules improve reading, which note 3 and GRAPH_UNIT both say.
