# 0001: The graph's 3 code levels and its toolbars

Status: proposed (2026-12-11), from D30 round 4. No code until the user approves.

## What the code does today

- `GraphEditorInput` holds `resource` and `isWorkspace`. The input decides the kind: a workspace graph of a folder, or the graph of one file.
- The file graph is really level 3: it shows the function at the cursor (`_offsets`, `options.selection`).
- `GraphState.path` opens boxes inside one graph tree: folder boxes in the workspace graph, control boxes in a function graph. The breadcrumb is built from that path.
- Double-click on a workspace file box opens the text editor, not a graph.
- Level 2 (a file's functions with call cords) does not exist.
- The title row holds the breadcrumb, Show Code and Tidy. Zoom is a floating card.
- Backspace and Delete delete the selected box or cord in editable graphs.

## Shape A: one tree

The repository graph is the only input. File boxes get `branches` filled on open with the file graph, and function boxes get `branches` filled on open with the function graph. Every move is a step in `GraphState.path`.

- Good: the breadcrumb and drill-in already work this way.
- Bad: the input's resource is the folder, so the tab title, dirty state and save stop matching the file being edited.
- Bad: the pane must also own "which text model is open" for the drilled file. That state then has two owners: the path and the model reference.
- Bad: lazily filled branches make a shared, mutable graph tree. A file edit must find and refresh its subtree.
- Bad: Ctrl+Alt+G from a text editor must build a path from the root down.

## Shape B: the level is the input (chosen)

Each level is its own `GraphEditorInput`. Going down or up replaces the input in the same tab, with `IEditorService.replaceEditors`.

```ts
// graphEditorInput.ts: replaces `isWorkspace: boolean`
export type GraphLevel = 'repository' | 'file' | 'function';
constructor(readonly resource: URI, readonly level: GraphLevel = 'function', ...)
// repository: resource = a workspace folder; file and function: resource = the file
// matches(): same resource and same level. Serializer: old `isWorkspace: true` reads as 'repository', else 'function'.

// graphEditor.ts: the options a graph input opens with
interface IGraphEditorOptions extends IEditorOptions {
	readonly folder?: string; // repository level: open this folder box (path from the workspace folder, '/')
	// function level keeps `selection` as the offset of the function to show (today's rule)
}
```

```ts
// common/graph/fileGraph.ts (new, pure, tested like workspace.ts)
/** Level 2: the file's functions as boxes, call cords between them, its imports as boxes at the edge. */
export function fileGraph(root: TreeSitter.Node, table: LanguageTable, name: string): Graph;
// - one box per top-level function: label = functionName, start/end = its node, kind 'function', no branches
// - a class or other holder of functions: a box with kind 'control' and one branch with its methods
//   (opened in place through GraphState.path, like a folder box)
// - a cord from function A to function B when A's body calls B by name (callCallee + collectFunctions)
// - one box per import (readImports): label = the module text; `file` set when resolveImport finds it
//   in the workspace; a cord to each function that names a binding of that import, when the reader knows it
```

`IGraphLanguageService.withTree` already parses with the right grammar, so the editor reads level 2 with `withTree(source, languageId, name, (root, table) => fileGraph(root, table, name))`. No new service and no new reader per language.

What the editor owns:

- **Where am I:** the input (resource and level) plus `GraphState.path`. Nothing else stores it.
- **Open a box** (double-click, Enter), one rule per level:
  - a box with branches: push its id on `path` (today's behaviour, all levels);
  - repository, file box: replace with a `file` input of that file;
  - file, function box: replace with a `function` input of the file, selection at `box.start`;
  - file, import box with `file`: replace with a `file` input of that file;
  - function, any other box: today's behaviour (open the callee, else Show Code).
- **Up** (Back button, Alt+Left, Backspace; see the open question): pop `path` if it is not empty. Otherwise replace the input with its parent: function → file, file → repository with `folder` = the file's folder, repository → nothing.
- **Breadcrumb:** workspace folder name › folder › file › function › opened boxes. File and function inputs get the folder from `IWorkspaceContextService.getWorkspaceFolder(resource)` and the relative path. A click replaces the input with that crumb's level and options.
- **Positions:** keyed by input resource, level and crumb names. Today's key is `resource::names`, so add the level to it.

Why B:
- Each piece of state has one owner. The input owns the level; `path` only opens boxes inside one graph.
- The tab title, dirty state, save, revert, editor history and session restore come from VS Code for free.
- Callers need to know one thing: which input to open. The pure `fileGraph` is tested without the pane.
- Ctrl+Alt+G stays as it is: it opens a `function` input.

Cost: each level change lays the graph out again and resets zoom. That matches D30 ("laid out again"). The open animation needs the opened box's place, so the editor keeps it in one field until the next `setInput` draws.

## Toolbars (D30 round 2)

- Top row: breadcrumb, then Add Box, Tidy, Show Code. One method sets which buttons show, from the level and read-only state:
  - Add Box only on an editable function graph;
  - Show Code on file and function levels;
  - Tidy everywhere.
- Bottom row: Zoom Out, zoom %, Zoom In, Fit, as a bar along the pane's bottom edge. It replaces the floating card. Same buttons and handlers, moved from `_createZoomControls` into a `.bottom-row`.
- Only `graphEditor.ts` and its CSS change. Icons stay codicons until the `opaque-icons` theme exists. The theme then swaps them with no code change.

## The activity bar icon

VS Code's activity bar only shows view containers. Plan:
1. Register an "OPX Graph" view container with one view, in `contrib/opaque` (no upstream file).
2. When the view becomes visible, run `opaqueGraph.showWorkspace`, which opens or reveals the repository graph.
3. The view itself shows only a welcome text: an Open Repository Graph button and the keys.

Side effect: the Graph view takes the side bar's place, so the Explorer hides while it is open.

## Files

- `browser/graph/graphEditorInput.ts`: `level` replaces `isWorkspace`; name, `isDirty` and the serializer follow it.
- `common/graph/fileGraph.ts` (new) and `test/node/graph/fileGraph.test.ts` (new).
- `browser/graph/graphEditor.ts`: read per level, open and up rules, breadcrumb, toolbar rows, positions key.
- `browser/graph/media/graphEditor.css`: top and bottom rows.
- `browser/graph/graph.contribution.ts`: the callers of `isWorkspace` and the view container.
- `test/browser/graph/`: any test that builds inputs with `isWorkspace`.

## Order

1. `fileGraph` with tests. Check: the unit tests pass for TypeScript, Python and one more grammar.
2. The input's `level`, the open and up rules, and the breadcrumb. Check: verify-opx goes repository › file › function and back up.
3. The toolbar rows. Check: a screenshot of each level.
4. The activity bar icon. Check: a click opens the repository graph.

## Open questions for the user

1. Backspace already deletes the selected box. Proposal: Backspace goes up only when nothing is selected, and Alt+Left always goes up.
2. The Graph icon hides the Explorer while it is open, because that is how the activity bar works. Is that acceptable?
