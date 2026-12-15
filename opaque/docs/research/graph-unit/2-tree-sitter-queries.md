# Tree-sitter query files as the graph reader (research 2)

Date: 2026-12-15. Question: can `tags.scm`, `locals.scm` and friends replace the node-type guessing in `guess.ts`?

## 1. What the query files define

**tags.scm.** Tree-sitter's code-navigation page says a tag capture follows the form `@role.kind`, plus an inner `@name` capture that holds the identifier, and an optional `@doc` capture. The standard vocabulary is: `@definition.class`, `@definition.function`, `@definition.interface`, `@definition.method`, `@definition.module`, `@reference.call`, `@reference.class`, `@reference.implementation`. Source: https://tree-sitter.github.io/tree-sitter/4-code-navigation.html

tags.scm gives where a function or class is and its name. It does not give parameters, bodies, reads or writes.

**locals.scm.** The syntax-highlighting page defines three captures. Source: https://tree-sitter.github.io/tree-sitter/3-syntax-highlighting.html#local-variables
- `@local.scope`: the node starts a new local scope.
- `@local.definition`: the node holds the name of a definition in the current scope.
- `@local.reference`: the node holds a name that may refer to an earlier definition.

The page says Tree-sitter resolves a reference by looking for a definition with the same text in the enclosing scopes. The default path is `queries/locals.scm`. The page does not define dotted sub-kinds such as `@local.definition.parameter`. Those come from convention (nvim-treesitter uses them), not from the official page.

**textobjects.scm.** It is not an official Tree-sitter file. It belongs to the nvim-treesitter-textobjects plugin. Only 16 of 138 languages ship one in their own repository (see section 2). It would give `@function.outer`, `@parameter.inner` and similar, but too rarely to rely on. This is a description from memory of the plugin and is unverified here; I did not fetch its docs.

**Can the VS Code runtime run these queries? Yes.**
- `node_modules/@vscode/tree-sitter-wasm` is version 0.3.1. Its `wasm/web-tree-sitter.d.ts` declares `class Query` with `constructor(language, source)`, `matches(node, options)`, `captures(node, options)`, `captureNames`, `predicatesForPattern`, `setProperties`, `assertedProperties` and `refutedProperties`. Language also has `query(source)` (line 324).
- The d.ts says the engine handles `match?`, `eq?`, `not-eq?`, `any-of?`, `not-any-of?`, `is?`, `is-not?` and `set!` itself. Other predicates are returned in `predicates` and the caller must apply them.
- The query API is documented at https://tree-sitter.github.io/tree-sitter/using-parsers/queries
- Gap: the wasm package ships compiled grammars, not query files. OPX would have to bundle the `.scm` text next to each grammar. Opening a file also needs the grammar and the query to match the same revision. `grammars.json` already pins a revision per grammar, so the query can be fetched at that same revision.
- Not checked: whether an extra predicate such as `#has-parent?` or `#lua-match?` (used by nvim-treesitter) is needed. nvim-treesitter does define extra predicates for Neovim only. Those queries would need a small shim. Unverified how many of them use them.

## 2. Coverage in our grammars

How I measured: `extensions/opaque-graph/grammars.json` lists 362 grammars. `opaque/docs/research/COVERAGE.md` lists 138 programming languages. I checked **all 138**. For each I requested `queries/tags.scm`, `locals.scm`, `textobjects.scm` and `highlights.scm` from raw.githubusercontent.com at the revision pinned in `grammars.json` (HEAD for 13 grammars that have no pinned revision, such as python and rust), using the `location` sub-folder when one is set. A 404 means the file is absent at that path. A repository can point to another path in its `tree-sitter.json`; I did not check that. So "missing" means "not at the default path".

| Own repository ships | Languages (of 138) |
| --- | --- |
| tags.scm | 46 |
| locals.scm | 61 |
| both | 30 |
| tags or locals (at least one) | 77 |
| neither | 61 |
| textobjects.scm | 16 |
| highlights.scm | 116 |

Languages with both: apex, cython, elm, enforce, fortran, fsharp, gap, gdshader, gleam, glimmer-typescript, gren, haxe, javascript, lua, moonbit, nix, ocaml, picat, pony, r, racket, roc, ruby, scala, solidity, sourcepawn, swift, tact, tsx, typescript.

Python, Java, Go, Rust, C++, C# and PHP have tags.scm only. Python has no locals.scm in its own repository (https://raw.githubusercontent.com/tree-sitter/tree-sitter-python/HEAD/queries/). Kotlin, Bash, Zig, Perl, Erlang, Haskell-literate, Scheme and Crystal have neither.

One entry (spade) answered with an HTTP redirect (307) and I did not follow it. Treat spade as unverified.

Source of the numbers: the pinned file URLs follow the pattern `https://raw.githubusercontent.com/<owner>/<repo>/<revision>/queries/<name>.scm`, for example https://raw.githubusercontent.com/tree-sitter/tree-sitter-python/HEAD/queries/tags.scm.

### nvim-treesitter fills part of the gap

- Licence: **Apache-2.0** (permissive). GitHub API: https://api.github.com/repos/nvim-treesitter/nvim-treesitter (not archived, branch `main`, last push 2026-12-12). Licence text: https://github.com/nvim-treesitter/nvim-treesitter/blob/main/LICENSE
- Layout: `runtime/queries/<language>/*.scm`. Tree listing: https://api.github.com/repos/nvim-treesitter/nvim-treesitter/git/trees/main?recursive=1 . It has 322 language folders, 151 with `locals.scm`. It has **no tags.scm** and no textobjects.scm (those live elsewhere).
- I matched our language names to its folder names by replacing `-` with `_`, plus five hand aliases (glimmer, haskell, janet_simple, wgsl_bevy, c_sharp). Those aliases are guesses; check them before use.
- Result: nvim-treesitter has a locals.scm for 80 of our 138 languages. It adds **24 languages** that have no query of their own: bash, clojure, cuda, fennel, fish, forth, gdscript, glimmer-javascript, glsl, haskell-literate, hlsl, ispc, janet-simple, jq, kotlin, matlab, powershell, slang, snakemake, snl, v, vim, zig, zsh. It also gives Python its locals.scm (https://raw.githubusercontent.com/nvim-treesitter/nvim-treesitter/main/runtime/queries/python/locals.scm).
- Combined: **77 + 24 = 101 of 138** languages would have at least one query file. Locals from any source: 98 of 138.
- **37 languages stay with nothing**: agda, amber, awk, batch, c3, chuck, clarity, cmake, crystal, dhall, eiffel, elvish, erlang, func, hack, kcl, koka, leo, llvm, move, nickel, nu, opencl, perl, quint, scheme, sml, spade, systemverilog, tcl, tolk, unison, vhdl, wast, wat, wgsl, wgsl-bevy.
- Risk on licence: the repo licence is Apache-2.0, but individual query files may have been copied from other projects with other licences. I did not audit file headers. Unverified. Each file used must be checked and listed in `opaque/THIRD_PARTY.md`.

Other licence facts from `grammars.json` (the field `license`): of 362 grammars, 317 are MIT, 30 Apache-2.0, 4 ISC, 3 CC0, 3 Unlicense, 2 0BSD, 2 Apache-2.0 with LLVM exception and 1 BSD-3-Clause. All are permissive, so their query files fall under the same licence as the grammar repository.

GitHub's tools:
- stack-graphs (https://github.com/github/stack-graphs) is Apache-2.0 or MIT, but **archived** (last push 2025-09-09) and ships rules for only four languages: Java, JavaScript, Python, TypeScript (https://github.com/github/stack-graphs/tree/main/languages). Not usable for 138 languages.
- tree-sitter-graph (https://github.com/tree-sitter/tree-sitter-graph) is Apache-2.0 and active in its repository, last push 2024-12-11. It is a Rust library with its own DSL. It needs one hand-written rule file per language, so it has the same work problem as our tables.

## 3. Would the queries answer what OPX needs?

Three real examples.

**Python.** tags.scm (https://raw.githubusercontent.com/tree-sitter/tree-sitter-python/HEAD/queries/tags.scm):

```
(function_definition
  name: (identifier) @name) @definition.function
(call
  function: [(identifier) @name
             (attribute attribute: (identifier) @name)]) @reference.call
```

This answers "where is a function and what is it called". No parameters. Parameters, writes and scopes come from nvim-treesitter's locals.scm (https://raw.githubusercontent.com/nvim-treesitter/nvim-treesitter/main/runtime/queries/python/locals.scm):

```
(parameters (identifier) @local.definition.parameter)
((function_definition
  name: (identifier) @local.definition.function) @local.scope
  (#set! definition.function.scope "parent"))
(assignment left: (identifier) @local.definition.var)
(identifier) @local.reference
```

That answers: which names a statement defines (assignment, for, walrus), the parameters, the scope (function, class, comprehension, module) and the reads (every identifier). A read versus write is only a difference of "this identifier node is also a definition capture".

**Racket (a Lisp).** https://raw.githubusercontent.com/6cdh/tree-sitter-racket/b3cbbde75ce2de3079e33c7fe90bd41b1d45be48/queries/locals.scm

```
(symbol) @local.reference
(list . (symbol) @reference._def . (list . (symbol) . (symbol)+ @local.definition)
  (#match? @reference._def "^(define|define/contract)$")) @local.scope
(list . (symbol) @reference._def . [(symbol) @local.definition (list . (symbol)+ @local.definition)]
  (#match? @reference._def "^(lambda|λ)$")) @local.scope
```

A Lisp has no node types for "function": everything is a `list`. The query solves this by matching the head word with `#match?`. So queries can express what regular expressions on node types cannot. The cost: someone writes it per language, and the head words are a fixed list.

**Pony (a rare language).** https://raw.githubusercontent.com/tree-sitter-grammars/tree-sitter-pony/73ff874ae4c9e9b45462673cbc0a1e350e2522a7/queries/locals.scm:

```
[(use_statement) (actor_definition) (class_definition) (method) (if_statement) (for_statement) ...] @scope
(identifier) @reference
```

and its tags.scm uses `@definition.class`, `@definition.interface`. Note the capture names are `@scope` and `@reference`, with **no `local.` prefix**. This shows the main weakness: capture names are not uniform.

Naming survey over the 50 locals.scm files from grammar repositories that are bigger than 200 bytes:
- Prefixed (`@local.scope`) in 40; unprefixed (`@scope`) in 10.
- 34 mention `parameter` in some capture; 20 mark functions or methods.
- Totals across them: `@local.definition` untyped 250 times, typed forms (`.var`, `.parameter`, `.function`) about 30.
So untyped definitions are the common case: the query tells you "this name is defined here", usually not whether it is a parameter, a function or a variable.

What the queries do **not** give (for any language):
1. The body of a function (the span is the `@definition.function` node, or the `@local.scope` node, which is usually enough).
2. Execution order, branches, loops, returns, cords between statements. OPX needs these for a graph; they come from node types (if, for, return), not from tags or locals.
3. Read vs write inside one statement: only by comparing the `@local.definition` capture against the `@local.reference` captures.

## 4. Conclusion

**Numbers.** Of 138 languages: 77 ship tags.scm or locals.scm themselves (46 tags, 61 locals, 30 both). nvim-treesitter (Apache-2.0) adds locals.scm for 24 more: 101 in total. 37 have nothing.

**Better than guessing?** Partly. For function location and names (tags), scopes, parameters and definitions (locals), a query is better than guessing: it is written by someone who knows the grammar, it is data not code, it works in the existing wasm `Query` class, and new languages need only a new file. For control flow (branches, loops, returns), nothing in these files helps. Node-type guessing remains necessary there, or a different small table for that part.

**Recommendation.** Use queries as the first source for "function, parameter, definition, reference, scope". Keep `languages.ts` tables for the 15 hand-written languages (they are more precise). Keep the guesser as the fallback for the 37 languages with no file and for control flow. This is a hybrid, not a replacement.

**Main risk.** Query quality and naming are not uniform. In the sample, a quarter of locals files use `@scope` instead of `@local.scope`, most definitions are untyped, and many grammars' queries were written for highlighting, not for navigation. A reader must normalise names and be tested on the 138 coverage samples. If it is wrong in a language, the failure is silent (a missing parameter), not an error. Second risk: licence of individual nvim-treesitter files is not audited.

**Next step if approved.** One language at a time: run the Python and Racket queries through the existing wasm `Query` on the coverage samples and compare with today's `COVERAGE.md` cells.
