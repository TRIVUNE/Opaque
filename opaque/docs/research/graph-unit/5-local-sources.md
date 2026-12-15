# Local-source check of the "unverified" claims in note 3

Date: 2026-12-15. Root of all sources: `C:\Users\Rog\Programming\_resources` (called `R` below). Only local files were read. `R\max-docs` holds the Cycling '74 pages; `R\touchdesigner-docs\td_docs` the Derivative wiki; `R\codemaps\unreal` Unreal code maps (symbol plus source path in Unreal 5.5.4).

## Verdicts

Pure Data
1. Pd depth-first message passing: CONFIRMED. `R\sources\pure-data\doc\1.manual\2.theory.of.operation.htm`, 2.4.3: the tree "is executed in depth first fashion".
2. Pd order of fan-out: CORRECTED (nuance). The same section says order "depends on the order the connections were made in", and 2.3 says triggerize keeps creation order. Pd order is creation order, not screen position. Max (tutorial 5) uses position. Note 3 lumps them together as "Max / Pd".
3. Pd hot and cold inlets: CONFIRMED. Section 2.4.4: leftmost inlet is hot, others cold. Also: one outlet reaching two inlets of one object has indeterminate order.
4. Pd right-to-left via `[trigger]`: CONFIRMED. Section 2.3 (around "triggerize") calls `[trigger]` the way to control order right to left.
5. Pd subpatches and abstractions: CONFIRMED. Section 2.8, 2.8.1. `[pd name]` is a one-off subpatch saved inside the parent file. An abstraction is a separate `.pd` file used as an object, with creation arguments. `[inlet]` and `[outlet]` make the box's ports, ordered left to right. Graph-on-parent: 2.8.2.
6. Pd send/receive: CONFIRMED, with a caveat. Section 2.7.6 uses names such as `$0-bear` for sends and receives local to one abstraction instance. Detail lives in `R\sources\pure-data\doc\5.reference\send-receive-help.pd`, which I did not open.
7. Pd feedback and loops: new fact. A loop is legal only with a cold inlet or a `[delay]` (2.4.3, 2.4.4). A pure hot loop overflows the stack.

Max
8. Max right-to-left, then bottom-to-top, depth-first: CONFIRMED. `R\max-docs\learn\articles\basicchapter05.md`, "Right-to-left, bottom-to-top" and the summary rules.
9. Max: the inlet position, not the cord path, decides order: CONFIRMED. Same page, "it is the location of the connected inlet, not the path of the patchcords".
10. Max send/receive: CONFIRMED. `R\max-docs\reference\send.md`: names pair them, across windows or in one window, "without patch cords". Also: the order of several receivers is "not deterministic".
11. Max hot and cold inlets: CONFIRMED. `R\max-docs\how-it-works\userguide_objects.md`, around line 109.
12. Max `trigger`: CONFIRMED. `R\max-docs\reference\trigger.md`: "in order from right to left".
13. Max subpatcher: CONFIRMED. `R\max-docs\reference\p.md`: a patch inside a patch; inlet and outlet objects set its ports; double-click opens it in a new window. Abstraction: `userguide_objects.md` line 22 (an abstraction shows a `p` icon). `bpatcher.md`: embeds a patcher and shows only the UI parts inside its rectangle. `userguide_patching.md` line 28: abstractions and bpatchers open read-only.
14. Max state: STILL UNVERIFIED. I found no page on `value`, `pvar` or `coll` state sharing that I opened (`R\max-docs\reference\pvar.md` exists).

TouchDesigner
15. Network, component, In/Out, coloured wire, dashed grey line: CONFIRMED. `R\touchdesigner-docs\td_docs\Glossary\Network.md`, `Link.md`, `Wire.md`.
16. Operator families: CONFIRMED and sharper. `Glossary\Operator_Family.md`: seven families (COMP, TOP, CHOP, POP, DAT, MAT, SOP), each a colour. "Only operators of the same family (color) can be Wired". Cross-family links are the dashed Links.
17. Dashed lines: CORRECTED (broader). `Glossary\Link.md` lists five kinds: a parameter holding an operator path, a Python expression naming an operator, a CHOP export to a parameter, a DAT export, and a DAT that executes on another node's change. Note 3 lists three. `Network.md` adds: scripts in DATs that reference nodes get no line at all. So the dashed line does not cover every hidden dependency.
18. TouchDesigner has no if/loop shapes: CORRECTED (mostly right, one nuance). No if or loop operator exists. There is a selection operator, `CHOPs\Switch_CHOP.md`: "control the flow of channels", picks one input by index. `Replicator_COMP` and `Feedback_CHOP` exist. Branching is data selection, not a control-flow box.
19. Root: CONFIRMED. `Glossary\Root.md`: "Root is the top-most network", path `/`, itself a Base COMP. Normal work sits in `/project1`. Root holds startup scripts, window components, audio-out CHOPs, and `/local`.

Unreal Blueprints (code maps; no pin colours are in them)
20. Branch, Sequence nodes: CONFIRMED as classes. `R\codemaps\unreal\BlueprintGraph.md`: `UK2Node_IfThenElse` (`Engine/Source/Editor/BlueprintGraph/Classes/K2Node_IfThenElse.h:23`), `UK2Node_ExecutionSequence` (`K2Node_ExecutionSequence.h:27`).
21. ForLoop and DoOnce: CORRECTED. DoOnce exists as a class, `UK2Node_DoOnceMultiInput` (`K2Node_DoOnceMultiInput.h:23`). ForLoop has no K2Node class in the map (`grep ForLoop` finds only `MaterialExpressionForLoop`). In Blueprints it is a library macro. That is not provable from these maps, so it stays STILL UNVERIFIED.
22. Execution wire versus data wire: CONFIRMED. `R\codemaps\unreal\KismetCompiler.md`: `FNodeVisitorDownExecWires` traverses "exec wires" to find impure nodes; `FNodeVisitorUpDataWires` walks "data wires" from exec nodes to find pure nodes that are kept (`Engine/Source/Editor/KismetCompiler/Private/KismetCompiler.cpp:1909`, `:1948`). `GraphEditor.md`: `SGraphPinExec` (`GraphEditor/Public/KismetPins/SGraphPinExec.h:15`) is a separate pin widget. Pure nodes run only when an exec node needs them.
23. White exec wires versus coloured data wires: STILL UNVERIFIED. No colour constants are in the maps (`GraphColor.md` is not about pin types).
24. Function, macro, composite, tunnel: CONFIRMED. `UK2Node_FunctionEntry` (`K2Node_FunctionEntry.h:36`) and `UK2Node_FunctionResult` (`K2Node_FunctionResult.h:28`) are the entry and exit. `UK2Node_MacroInstance` (`K2Node_MacroInstance.h:36`) and `UK2Node_Composite` (collapsed graph, `K2Node_Composite.h:24`) both derive from `UK2Node_Tunnel`. `UK2Node_Knot` (`K2Node_Knot.h:25`) is the reroute node: CONFIRMED.
25. Get and Set variable nodes: CONFIRMED. `K2Node_VariableGet.cpp`, `K2Node_VariableSet.cpp` sit under `Engine/Source/Editor/BlueprintGraph/`. `FKCHandler_VariableGet` is at `K2Node_VariableGet.cpp:44`. A Get is pure; "Set needs an exec wire" follows from point 22 but is not stated in the maps.
26. Events: `UK2Node_Event`, `UK2Node_CustomEvent` (`K2Node_Event.h:38`, `K2Node_CustomEvent.h:35`): CONFIRMED as the entry nodes of an event graph.

"No top-level home for a file's statements": see the section below. Verdict: CORRECTED. Each tool does have a top level, and it is a container of nodes, not a function.

## What a top-level graph is in Pd, Max, TouchDesigner and Blueprints

Pure Data. The top level is a canvas, the patch: one window per patch (`2.theory.of.operation.htm`, 2.1.1: "canvas ... also referred to as patch"). It holds boxes and cords and runs by itself when messages arrive. There is no main function. Objects in it that need a start use `[loadbang]` (not read here). A subpatch or abstraction is the same kind of canvas, nested behind one box. The top-level canvas has no ports of its own. Its file is the unit of reuse: an abstraction is the file used as an object.

Max. The top level is a patcher, the file window. It has the same parts as Pd: objects, cords, subpatchers (`p.md`), abstractions, and bpatchers for a visible UI (`bpatcher.md`). A patcher that is loaded inside another is opened read-only (`userguide_patching.md`, line 28), so the file is the unit and the parent decides how it is shown. As in Pd, top-level boxes are live: a `button` or `message` box starts a chain. Order inside the patcher is positional (basicchapter05).

TouchDesigner. The top level is the root network at `/`, which is a Base COMP (`Glossary\Root.md`). Every network lives in a component, so there is no free-floating top level. Users work in a child such as `/project1`, which can be saved as a component. A component's In and Out operators are its ports (`Network.md`). Startup logic is an Execute DAT in root, a script operator, not a graph shape.

Blueprints. A Blueprint asset holds several graphs. The event graph is the always-live one, with `UK2Node_Event` and `UK2Node_CustomEvent` as its entry nodes. Functions and macros are separate graphs, with `UK2Node_FunctionEntry` and a tunnel pair. The code maps use "ubergraph" only in a test class, `UMVVMFakeTestUbergraph` (`ModelViewViewModelBlueprint/Private/MVVMConversionFunctionGraphSchema.h:59`), so that name for the event graph is only a hint. Top level statements therefore sit in the event graph, started by an event node, and not in a function.

What this means for note 3. In all four, the file's own top level is a graph of live boxes with no function wrapper. It starts from an event or an input, never from "run top to bottom". The nearest match for a text file's top-level statements is the Pd canvas or Max patcher, or a Blueprint event graph. Note 3's row "Module, file = no primary source" can now cite these four.

## Addendum: Blueprints from the Unreal Engine 5.5 source on this computer (2026-12-15)

Read from the launcher install `C:\Program Files\Epic Games\UE_5.5\Engine\Source` (Epic's EULA: read for ideas only, nothing copied into OPX). These settle the Blueprint items above that were still unverified.

- **Execution wires are white, data wires take their type's colour. CONFIRMED.** `Editor/GraphEditor/Private/GraphEditorSettings.cpp` lines 38 to 54 set `ExecutionPinTypeColor` to white, `BooleanPinTypeColor` maroon, `IntPinTypeColor` green-blue, `FloatPinTypeColor` bright green, `StringPinTypeColor` bright pink and `DefaultPinTypeColor` light brown. `Editor/BlueprintGraph/Private/EdGraphSchema_K2.cpp` line 3044 picks the execution colour for exec pins, and lines 3060 to 3137 pick a colour per data type.
- **Branch and Sequence are nodes. CONFIRMED.** `BlueprintGraph/Classes/K2Node_IfThenElse.h` (Branch) and `K2Node_ExecutionSequence.h` (Sequence) exist.
- **ForLoop is a macro, not a node class. CONFIRMED.** There is no `K2Node_*Loop*` header; the loops live in `Engine/Content/EditorBlueprintResources/StandardMacros.uasset`, used through `K2Node_MacroInstance.h`.
- **Variables are read and written by their own boxes. CONFIRMED.** `K2Node_VariableGet.h` and `K2Node_VariableSet.h`.
- **A function graph has an entry box and a result box; a macro has tunnels. CONFIRMED.** `K2Node_FunctionEntry.h`, `K2Node_FunctionResult.h`, `K2Node_Tunnel.h`.
