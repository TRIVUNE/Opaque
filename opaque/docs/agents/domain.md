# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

All Opaque docs live under `opaque/`, never at the repo root: the rest of the repo is upstream VS Code, and
files there would conflict when a new VS Code release is merged.

## Before exploring, read these

- **`opaque/GLOSSARY.md`**: one name per concept.
- **`opaque/docs/adr/`**: read ADRs that touch the area you're about to work in.
- **`opaque/docs/PLAN.md`**: the plan and its decisions (D1–D18).

If any of these files don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved, at the paths above.

## File structure

Single-context:

```
/
├── opaque/
│   ├── GLOSSARY.md
│   └── docs/
│       ├── PLAN.md
│       ├── adr/
│       │   └── 0001-graph-is-a-view-of-code.md
│       └── agents/
└── extensions/opaque-*/      ← Opaque's code
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `opaque/GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (graph view follows the cursor), but worth reopening because…_
