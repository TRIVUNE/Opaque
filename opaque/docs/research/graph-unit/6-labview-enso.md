# LabVIEW and Enso: licences and what OPX can take

Researched 2026-12-15. Every claim has a URL. "Unverified" means I did not read the primary page.

## 1. LabVIEW

### Licences
- LabVIEW the product is proprietary NI software. I did not open the EULA page: **unverified** (primary EULA not read).
- Community Edition is free but limited to personal, non-commercial, non-industrial use. It is a one-year renewable licence. It is not for teaching or research at degree-granting institutions. Source: https://ni.com/en/support/documentation/supplemental/20/labview-community-edition-usage-details.html and https://www.ni.com/en/shop/labview/select-edition/labview-community-edition.html (seen through search summaries, pages not read in full).
- The G language and the .vi file format have no public specification or open licence that I found. NI's GitHub org has no G compiler or editor: https://api.github.com/orgs/ni/repos (first 100000 characters read, so the rest is unverified).

### Open implementations
| Name | Licence | Activity | What it is |
| --- | --- | --- | --- |
| ni/VireoSDK | MIT (LICENSE.txt, (c) 2020 National Instruments) | archived 2026-09-03, last push 2026-09-03 | Compact parallel runtime for VIs saved as VI assembly (.via text files). Docs folder has "The Big Picture", types and functions, parallel execution, the Type Manager, and a VIA EBNF grammar. https://github.com/ni/VireoSDK , https://api.github.com/repos/ni/VireoSDK (API reports the licence as NOASSERTION, but the page shows MIT) |
| mefistotelis/pylabview | MIT | not archived; pushed 2026-11-26 per api.github.com/repos/mefistotelis/pylabview (the same call shows the fields in that order, so treat the date as likely, not certain) | Python reader for LabVIEW RSRC files (VI, CTL, LLB). Extracts to XML. Wiki describes the file format. README says no graphical viewer exists. https://github.com/mefistotelis/pylabview |
| marcpage/pylavi | Unlicense | unverified | Clean-room VI checker and resource parser. https://pypi.org/project/pylavi/ |
| lvkit | unverified | unverified | Parses .vi/.lvclass/.lvlib/.lvproj into dependency and dataflow graphs, built on pylabview. Not NI. https://pypi.org/project/lvkit/0.5.0/ |

Search found no open G compiler or G editor.

### LabVIEW's model, as readable pages
- Readable and permissive: VireoSDK docs (dataflow and parallel execution, types, VIA grammar), MIT. Not read in depth by me: **unverified** which structures (case, loops, shift registers) they describe.
- NI's help bundle at https://www.ni.com/docs/ar-SD/bundle/labview/page/editions.html is documentation, not licensed for reuse. I did not read the dataflow or structure pages: **unverified**.

## 2. Enso

### Licence
Source is open, binaries are not. Root LICENSE: Apache 2.0 for the Engine. `app/gui/LICENSE` is GNU AGPL 3.0 for the IDE (GUI). https://github.com/enso-org/enso , https://raw.githubusercontent.com/enso-org/enso/develop/app/gui/LICENSE . The graph-mapping code is in `app/gui`, so it is AGPL: ideas only. The root-LICENSE claim comes from a fetch summary; I did not read that file.

### How text maps to the graph
- Principle: "Both are first-class, and are truly equivalent ways to represent and manipulate the program." https://raw.githubusercontent.com/enso-org/enso/develop/docs/syntax/README.md
- One graph is one method or function body. Enso is layout-aware, and "every indented line is considered to be a sub-structure of the nearest previous line" (`docs/syntax/layout.md`). The entry point is `main`.
- One node is one statement line of the body. In `app/gui/src/project-view/util/ast/node.ts`, `nodeFromAst(ast: Ast.Statement, isOutput)` turns one assignment or expression statement into a node. Fields: `outerAst`, `pattern` (the left side of `=`), `rootExpr`, `innerExpr`, `primaryApplication`. A statement that is neither gives no node. A node has type `input` (function parameter, `inputNodeFromAst`), `output` (last expression with no assignment), or `component`.
- Cords: a variable name. The left side of `x = ...` is the node's output. A later use of `x` inside another node's expression is the incoming edge. The code that resolves names is `app/gui/src/project-view/util/ast/aliasAnalysis.ts` and `bindings.ts` (not read in detail: **unverified** that edges come only from these).
- Primary application: `primaryApplication()` follows the left side of a call chain such as `table.filter ...` to find the function and `self` argument. The nested arguments become ports on the node.
- Code outside a method: `docs/syntax/top-level.md` says the top level of a file is non-executable (types, methods, functions only). There is no top-level script graph to show, so the question does not arise in Enso.
- Sync: the text is the shared document. `app/ydoc-shared/src/ast/mutableModule.ts` has `syncToCode(code)` (text edit to AST) and `applyTextEdits(textEdits, metadataSource)`. Graph edits change the AST, which is printed back to text (`__tests__/parsePrint.test.ts` and `syncToCode.test.ts` exist). AST ids and node metadata are kept per AST node (`metadataUpdated` in the same file). So the graph is not rebuilt from nothing after each text edit. Node positions live in metadata, not in the text. How metadata is stored in the file was not read: **unverified**.
- Layout: positions are stored per node. New nodes get `previousNodeDictatedPlacement` in `app/gui/src/project-view/components/ComponentBrowser/placement.ts`, which uses rectangles of the selected nodes, all nodes, screen bounds and a theme gap, and a default size of 300 by 32. Edge routing is in `components/GraphEditor/GraphEdge/layout.ts` (not read). There is no automatic whole-graph layout that I found: **unverified**.

## 3. What OPX can take
- Licence: nothing from Enso's `app/gui` (AGPL). Take ideas only. The Engine is Apache 2.0 but holds no graph logic I found.
- Idea from Enso: one statement line is one node, the left of `=` is the output name, and a name used later is the cord. This matches OPX's code-is-truth rule. Rewrite it ourselves on Tree-sitter.
- Idea from Enso: keep positions outside the text, and place a new node by a small rule (next to the selected node, free of overlap, with a gap).
- LabVIEW: no code to take except VireoSDK (MIT, archived) and pylabview (MIT). Both only read LabVIEW's file formats, so they do not help with drawing text code. VireoSDK's docs are usable for ideas about dataflow execution and a VIA grammar.
- LabVIEW's shift registers and structure frames stay an idea only, until a readable NI or Vireo page is read.
