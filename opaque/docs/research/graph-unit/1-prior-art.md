# Prior art: turning code into a readable graph

Date: 2026-12-15. Sources are primary pages. Anything I could not open is marked "unverified".

## 1. Theory: elements and graph kinds

Elements every language has (my summary; no single primary source, so unverified as a "complete list"): names and bindings, scopes, expressions, statements, control flow, data flow, state and side effects, functions and closures, modules.

Tree-sitter already splits a file into typed nodes with named fields and "supertypes" (groups such as "statement" or "expression"). Each grammar lists them in `node-types.json`. Source: https://tree-sitter.github.io/tree-sitter/using-parsers/6-static-node-types.html

| Graph | What it shows | Unit |
| --- | --- | --- |
| AST | Syntax nesting. No flow. | File or any subtree. |
| Control-flow graph (CFG) | Order in which statements may run. | Function (CodeQL and Joern build it per callable; see below). |
| Data-flow graph, def-use | Which write reaches which read. | CodeQL: "local" flow is inside one method or callable; "global" flow crosses the program and is less precise and costs more. https://codeql.github.com/docs/codeql-language-guides/analyzing-data-flow-in-python/ |
| SSA form | Each name is written once, so each read has one source. | Function. Cytron et al. 1991, https://dl.acm.org/doi/10.1145/115372.115320 (page blocked; the citation is from memory: unverified). |
| Program dependence graph (PDG) | "A directed graph of a program's control and data dependencies"; nodes are statements. Ferrante, Ottenstein, Warren 1987, TOPLAS. https://en.wikipedia.org/wiki/Program_dependence_graph (secondary; the paper itself I did not open). | Procedure (unverified). |
| Code property graph (CPG) | AST, control flow and data flow merged in one multigraph (Yamaguchi et al. 2014). Node types include METHOD and LOCAL. Later "overlays" add higher levels. https://docs.joern.io/code-property-graph/ | Whole program; methods are nodes inside it. |

Closest to a Max patch: the data-flow graph and the PDG. Both have one box per statement or expression and a cord for each value passing between them. This is what OPX draws now. A pure data graph loses order and side effects, so a patch also needs control cords (the PDG's second edge kind).

## 2. Tools that use one method for many languages

- **tree-sitter-graph.** A DSL with "stanzas". Each stanza is a Tree-sitter query. For each match it creates graph nodes and edges. https://docs.rs/tree-sitter-graph/latest/tree_sitter_graph/reference/index.html The queries use one grammar's node names, so a stanza file is tied to one language. This is a per-language table, written in a DSL.
- **stack-graphs.** Built on scope graphs (Visser's group, TU Delft). Models names only: definitions, references, and paths between them. It lets you "define the name resolution rules for an arbitrary programming language". Each file's chunk of graph depends only on that file. https://github.com/github/stack-graphs and https://docs.rs/stack-graphs/latest/stack_graphs/ So: unit = file, elements = names and scopes, rules per language.
- **Joern / CPG.** One CPG format "across all languages", fed by separate language frontends (eight on the page). https://docs.joern.io/code-property-graph/ The frontends are per language. Only the output is shared. Flow across calls stops at a depth limit (default 4). https://docs.joern.io/cpgql/data-flow-steps/
- **CodeQL.** One `DataFlow::Node` class (expressions, control-flow nodes, calls, parameters). Library is per language (the page I read is the Python one). Local flow is per callable. https://codeql.github.com/docs/codeql-language-guides/analyzing-data-flow-in-python/
- **Sourcetrail.** Not read. Unverified.

Finding: no tool avoids a per-language table. All share the output shape (one node and edge vocabulary) and write the language rules per language. This matches OPX's 15 hand tables plus guessed tables.

## 3. Languages that are both text and graph

- **Unison.** Stores code as syntax trees. Each definition is named by "a hash of its syntax tree". Text is "a view" and any definition can be printed back as text. Unit = one definition. https://www.unison-lang.org/docs/the-big-idea/
- **Unreal Blueprints.** Graph types named in the editor reference: Event Graph, Construction Script, function graphs, macros. Execution pins are white; data pins are coloured. https://dev.epicgames.com/documentation/en-us/unreal-engine/blueprint-editor-reference-for-unreal-engine The Event Graph is the place for code that is not in a function. Fuller semantics: unverified (page too short).
- **Node-RED.** "A Node-RED flow works by passing messages between nodes." https://nodered.org/docs/user-guide/messages That the unit is a tab: unverified.
- **Enso (Luna).** Idea: each line of a function body is a node, cords are names. I could not open the docs (the old URL redirects, the new one gave 404). Unverified.
- **LabVIEW G.** Unit is the VI with its block diagram; a node runs when its inputs arrive. Not confirmed: the NI page was a navigation page. Unverified.

Pattern: in every case the graph is one "body" (function, VI, event graph, definition). Code that is not in a function has a named home of its own (Event Graph, a flow tab). None of these keep text and graph equal by reading any text. Blueprints, G and Node-RED store the graph and have no text source. Unison stores a tree and renders text. Enso is the only one claimed to keep text as the source (unverified). OPX is the reverse: text is the truth and the graph is drawn from it, so only the Tree-sitter route applies.

## 4. Candidate designs for OPX

**A. Body graph (today plus script graph).** Unit = one body: a function, or the file's top-level statements (ADR 0002). Box = statement, cord = name write to read, control statements hold inner graphs.
- Evidence: CodeQL local flow and CFG are per callable; the PDG has statement nodes; Blueprints keep an Event Graph for loose code.
- Scripts: yes, as one body. Flat languages: as one long body; many have no real statements, so risk of nonsense.
- Risk: still needs "what is a function" per language (guessed tables).

**B. Scope graph first.** Unit = a scope (file, function, block). Box = a scope or a binding; cords = reference to definition (stack-graphs style).
- Evidence: scope graphs are built for any language, one file at a time (https://github.com/github/stack-graphs).
- Scripts: natural, since a file is a scope. Flat languages: weak, since Forth has no names to bind.
- Risk: shows names, not computation. Less like a Max patch. Rules are per language anyway.

**C. Dependence graph of the file (PDG/CPG style).** Unit = a file, with zoom: functions collapse into one box. Box = statement or call; two cord kinds: order (control) and value (data).
- Evidence: PDG nodes are statements with both dependence kinds; CPG merges AST, control and data in one graph (https://docs.joern.io/code-property-graph/).
- Scripts and flat languages: handled the same as any code, since no function is needed. Stack-based languages: unverified, need a stack model.
- Risk: big graphs for big files; collapsing needs a function rule again. Joern cuts depth at 4 for cost.

**D. Selectable unit by selection.** Unit = whatever range the user selects or the cursor sits in (statement list, block, function, file). Box and cord as in A. No function table needed to open a graph.
- Evidence: Tree-sitter gives a node tree with "supertype" groups for statements for any grammar (https://tree-sitter.github.io/tree-sitter/using-parsers/6-static-node-types.html). Unison also treats the smallest named piece as the unit (https://www.unison-lang.org/docs/the-big-idea/).
- Scripts, flat languages: fit with no special case. Nothing is rejected.
- Risk: no stable "page" to remember; a function with parameters needs the table to name box 0.

## Not confirmed

- Sourcetrail, Enso, LabVIEW G, Node-RED unit, the Ferrante 1987 and Cytron 1991 papers themselves (only a secondary page or a blocked page was reached).
- Joern edge names (AST, CFG, REACHING_DEF) and stack-graph node kinds: pages did not list them.
- The "complete list" of language elements has no single primary source.
