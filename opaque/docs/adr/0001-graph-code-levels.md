# 0001: The graph's 3 code levels and its toolbars

Status: accepted (2026-12-11), from D30 round 4.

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
- **Open a box** (double-click, Enter, Alt+Down), one rule per level:
  - a box with branches: push its id on `path` (today's behaviour, all levels);
  - repository, file box: replace with a `file` input of that file;
  - file, function box: replace with a `function` input of the file, selection at `box.start`;
  - file, import box with `file`: replace with a `file` input of that file;
  - function, any other box: today's behaviour (open the callee, else Show Code).
- **Up** (Alt+Up, or the Up button at the start of the top row; user, 2026-12-11): pop `path` if it is not empty. Otherwise replace the input with its parent: function → file, file → repository with `folder` = the file's folder, repository → nothing.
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

## Where the graph opens (user, 2026-12-11)

A Graph icon in the activity bar shows the level of the active graph as a badge (1 repository, 2 file, 3 function). It opens a narrow Graph view in the side bar listing where you are: repository › folder › file › function, the current line marked; a click on a line opens that level. Clicking the icon again brings the Explorer back. Plan:
1. Register a view container and one view in `contrib/opaque` (no upstream file).
2. Set the badge with `IActivityService.showViewContainerActivity` and a `NumberBadge`, from the active graph input.
3. The view lists the active graph's crumbs; when no graph is active, it offers Show Workspace Graph.

The graph also opens from:
- the Explorer's title bar, a Graph button beside New File, Refresh and Collapse (Show Workspace Graph);
- the editor title bar button and Ctrl+Alt+G (code ⇄ graph), as today;
- right-clicking a folder in the Explorer, and the command palette, as today.

Keys: Backspace and Delete only delete. Alt+Up goes up one level, Alt+Down or Enter opens the selected box. Alt+Left and Alt+Right stay VS Code's Back and Forward, which step through the levels visited, because each level is its own input.

## Order of boxes (user, 2026-12-11)

Bug today: `layoutGraph` gives each box a row from its incoming cords and assumes a cord runs from a lower id to a higher one. That holds in a function graph, not in the repository graph, whose ids follow names. So nearly every folder lands in one row and import cords run sideways.

- **Top to bottom by use:** a box that others import sits above the boxes that import it; cords flow down, outlet to inlet, as in Max. In a cycle the box imported more goes on top, and the one cord that runs back up is drawn dashed. Rows come from a topological order, not from ids; function graphs keep today's order.
- **Folders nest:** the repository level shows only the top folders. Opening a folder shows its subfolders and files. Between two boxes, all imports become one cord labelled with the count.
- **Long rows wrap:** a row wider than the pane continues below, in name order. Boxes with no cords at all sit last, in a block at the bottom.

## Readability checks (user, 2026-12-11)

Readability and precision come first: the graph must make the code clearer, never harder to read. Every step passes these on a screenshot before it is committed:
1. Nothing overlaps: no box on a box, no cord behind a box or through a label.
2. Every label reads in full at 100% zoom.
3. Cords flow down; only a cord in an import cycle goes up, dashed.
4. The first view of any level fits the pane at 75% zoom or more; a level with too many boxes groups them further instead.
5. Few crossings: the order keeps crossing cords low, and a merged cord shows its count instead of parallel lines.

## Files

- `browser/graph/graphEditorInput.ts`: `level` replaces `isWorkspace`; name, `isDirty` and the serializer follow it.
- `common/graph/fileGraph.ts` (new) and `test/node/graph/fileGraph.test.ts` (new).
- `browser/graph/graphEditor.ts`: read per level, open and up rules, breadcrumb, toolbar rows, positions key.
- `browser/graph/media/graphEditor.css`: top and bottom rows.
- `browser/graph/graph.contribution.ts`: the callers of `isWorkspace`; the Explorer title bar button (done 2026-12-11).
- `test/browser/graph/`: any test that builds inputs with `isWorkspace`.

## Order

0. The order of boxes: layers by use, nested folders, counted cords, wrapped rows, with tests in `layout.test.ts` and `workspace.test.ts`. Check: the repository graph of this repo reads top to bottom (`base` above `workbench`).
1. `fileGraph` with tests. Check: the unit tests pass for TypeScript, Python and one more grammar.
2. The input's `level`, the open and up rules, and the breadcrumb. Check: verify-opx goes repository › file › function and back up.
3. The toolbar rows. Check: a screenshot of each level.
4. The activity bar icon, its badge and the Graph view. Check: the badge follows the level; a click on a line opens it.
5. A faster repository read (it reads up to 5,000 files before it draws). Check: time to first drawing on this repo, before and after.
6. Large graphs: a level that does not fit at 75% gets fewer and shorter cords, in this order, stopping when it passes check 4 and 5:
   1. A long cord, or an outlet with many users, is drawn as a short named stub at both ends; hovering or selecting the box draws the whole cord. The idea is Max's `send` and `receive` by name (`research/MAX_GEN.md`, section 5).
   2. Boxes that use mostly each other fold into one group box, opened in place like a folder (the idea of Max's Encapsulate).
   3. In a long function, a finished block stays one text box until opened, as Gen keeps involved code in a codebox (`research/MAX_GEN.md`, section 4).

   Check: screenshots of `common/graph` and of `layoutGraph`, before and after. Max's program is not decompiled: its shipped docs and examples answer these questions, and nothing of its code is taken.
