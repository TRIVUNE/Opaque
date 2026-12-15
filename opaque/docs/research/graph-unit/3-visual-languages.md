# What makes visual languages readable (research 3 of the graph-unit study)

Date: 2026-12-15. Scope: Max, Pure Data, TouchDesigner, Unreal Blueprints, Node-RED, LabVIEW. Only pages I could fetch count as confirmed. Everything else is marked **unverified**. Many vendor pages (NI, Pd manual chapter 2, Cycling '74 user guide, Blueprint pin pages) refused or returned empty, so those cells are thin.

Our own notes (`MAX_PATCHING.md`, `MAX_ARCHITECTURE.md`, `MAX_GEN.md`, `PLUGDATA.md`, `PUREDATA_UI.md`) were skimmed. They describe the editor and the file format. They do not argue about readability.

## 1. The six languages side by side

| | One graph is | A box is | A cord is | Control flow | Nesting |
|---|---|---|---|---|---|
| Max / Pd | a patcher (patch) | an object (text names a class) | a message path from an outlet to an inlet | objects such as `[sel]`, `[gate]` (Max docs list `trigger`, `bangbang`) | subpatcher, abstraction |
| TouchDesigner | a network inside a component | an operator | a data wire between operators of one family | no if/loop shapes (**unverified**) | component holds its own network |
| Blueprints | a graph (event graph, function, macro) | a node | execution wire plus data wire | execution wires and nodes such as Branch, ForLoop | function, macro, collapsed graph |
| Node-RED | a flow (one tab) | a node | a wire carrying a `msg` object | switch and similar nodes (**unverified** here) | subflow |
| LabVIEW | a VI block diagram | a function or subVI node | a wire, data flow | structures: case, loops | subVI (**unverified**) |

### Max and Pure Data
- Max orders messages right to left, then bottom to top, and finishes a whole branch before the next. [Max tutorial 5](https://docs.cycling74.com/max8/tutorials/basicchapter05)
- The same page says the connected inlet, not the cord path, decides the route. Order is explicit only when you use `trigger` or `bangbang`. [Max tutorial 5](https://docs.cycling74.com/max8/tutorials/basicchapter05)
- So the cord shows what connects. It does not show the order. This is the weak point of fan-out.
- Pd has the same rule, with a depth-first pass and hot and cold inlets. I read only a secondary source and the manual's table of contents. Pd's own wording is **unverified**. [Pd manual index](https://msp.ucsd.edu/Pd_documentation/index.htm), [FLOSS Manuals](https://archive.flossmanuals.net/pure-data/ch039_order-of-operations.html)
- State, sub-patchers and send/receive in Max: **unverified** from primary pages. Our own notes cover them.

### TouchDesigner
- A network is a group of connected operators inside one component. Every component holds a network, and every network lives in a component. [Network docs](https://derivative.ca/UserGuide/Network)
- Coloured wires carry data between operators of the same family, wired left to right. [Network docs](https://derivative.ca/UserGuide/Network)
- Dashed grey lines show links that are not wired: a Python expression, an exported channel, or a path in a parameter. [Network docs](https://derivative.ca/UserGuide/Network)
- A component receives input through In operators and returns output through Out operators. [Network docs](https://derivative.ca/UserGuide/Network)
- So hidden links still get a line. That is a direct answer to the "hidden dependency" problem below.

### Unreal Blueprints
- A graph is a node network that defines execution flow. A Blueprint holds several graphs, and graphs can hold sub-graphs. [Graphs](https://dev.epicgames.com/documentation/en-us/unreal-engine/graphs-in-unreal-engine)
- Events and inputs start the flow. [Graphs](https://dev.epicgames.com/documentation/en-us/unreal-engine/graphs-in-unreal-engine)
- A function is a reusable graph with one entry node. A macro is a collapsed group with entry and exit tunnels. [Graphs](https://dev.epicgames.com/documentation/en-us/unreal-engine/graphs-in-unreal-engine)
- Variables show as rounded boxes. A Get node reads. A Set node writes and must be triggered by an execution wire. [Variables](https://dev.epicgames.com/documentation/en-us/unreal-engine/blueprint-variables-in-unreal-engine)
- Each type has its own colour: boolean maroon, integer sea green, float yellow green, string magenta. [Variables](https://dev.epicgames.com/documentation/en-us/unreal-engine/blueprint-variables-in-unreal-engine)
- The Blueprint page names Branch, ForLoop, Sequence and DoOnce as flow nodes that use execution pins. It gave no detail. [Flow control](https://dev.epicgames.com/documentation/en-us/unreal-engine/flow-control-in-unreal-engine---blueprints)
- White execution wires versus coloured data wires: **unverified** on the pages I could read.
- Key idea: two kinds of line. One says "then". The other says "this value".

### Node-RED
- A node runs when a message arrives or an event happens, and may pass a message on. A wire shows how messages move. A flow is a tab. [Concepts](https://nodered.org/docs/user-guide/concepts)
- A message is a plain JavaScript object, usually with a `payload`. [Messages](https://nodered.org/docs/user-guide/messages)
- State lives in context, with three scopes: node, flow, global. It is kept out of the wires. [Concepts](https://nodered.org/docs/user-guide/concepts)
- A subflow collapses nodes into one node to cut clutter or to reuse them. It cannot contain itself. [Subflows](https://nodered.org/docs/user-guide/editor/workspace/subflows)
- Link nodes: **unverified**.

### LabVIEW
- I could not reach a primary NI page on data flow, structures or subVIs. Every claim in this row is **unverified**.
- The only NI page I read says a Case structure's numeric selector can shift its subdiagrams. [NI](https://www.ni.com/docs/en-AS/bundle/labview/page/shifting-case-structure-subdiagrams.html)
- Patents describe a case structure as a switch with one visible subdiagram, a shift register as carrying a value between loop passes, and a subVI as a reusable block. These are patents, not NI docs. [Patent 8656351](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/8656351), [Patent 5475851](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5475851)

### What is shown at top level with no function
I found nothing in primary sources for any of the six. In Blueprints the event graph is the top level. In Node-RED a tab is. In TouchDesigner the root component is. The first two come from the pages above. This answer is **partly unverified**.

## 2. What makes a graph easy to read

### Cognitive Dimensions (Green and Petre, 1996)
I read the Green and Blackwell tutorial, which cites the 1996 paper as the fullest account for visual languages. [Tutorial](https://www.cl.cam.ac.uk/~afb21/CognitiveDimensions/CDtutorial.pdf) I did not read the 1996 paper itself.

- **Hidden dependency.** An important link is not visible. The cost is search effort. [Tutorial](https://www.cl.cam.ac.uk/~afb21/CognitiveDimensions/CDtutorial.pdf)
- Text code is built on hidden dependencies: a name assigned in one statement is used elsewhere. The cost stays low unless there are side effects. [Tutorial](https://www.cl.cam.ac.uk/~afb21/CognitiveDimensions/CDtutorial.pdf)
- Dataflow languages make the data dependencies the main feature. The price is a more diffuse notation and a new problem: where to draw the next operation. [Tutorial](https://www.cl.cam.ac.uk/~afb21/CognitiveDimensions/CDtutorial.pdf)
- **Secondary notation** is information carried by something other than formal syntax, such as layout. **Diffuseness** is verbosity. [Tutorial](https://www.cl.cam.ac.uk/~afb21/CognitiveDimensions/CDtutorial.pdf)
- Event-based scripting, with small packets of code on buttons sharing global variables, is "notorious" for hidden dependencies. [Tutorial](https://www.cl.cam.ac.uk/~afb21/CognitiveDimensions/CDtutorial.pdf)
- Do not remove every hidden dependency. They are fine for quick, exploratory work. [Tutorial](https://www.cl.cam.ac.uk/~afb21/CognitiveDimensions/CDtutorial.pdf)

### The Deutsch limit
- L. Peter Deutsch said visual programming cannot have more than about 50 visual primitives on screen at once. It is an aphorism, not a measured result. [Wikipedia, citing McIntyre's 1998 FAQ](https://en.wikipedia.org/wiki/Deutsch_limit)
- I found no controlled study of LabVIEW or Blueprint readability. **Unverified.**

### Remedies against spaghetti
| Remedy | Seen in | Source |
|---|---|---|
| Collapse a group into one box | Node-RED subflow, Blueprint macro and collapsed graph | [Subflows](https://nodered.org/docs/user-guide/editor/workspace/subflows), [Graphs](https://dev.epicgames.com/documentation/en-us/unreal-engine/graphs-in-unreal-engine) |
| Named ports on the nested graph | TouchDesigner In and Out, Blueprint tunnels | [Network](https://derivative.ca/UserGuide/Network), [Graphs](https://dev.epicgames.com/documentation/en-us/unreal-engine/graphs-in-unreal-engine) |
| A line for hidden links | TouchDesigner dashed lines | [Network](https://derivative.ca/UserGuide/Network) |
| Colour by type | Blueprint pins | [Variables](https://dev.epicgames.com/documentation/en-us/unreal-engine/blueprint-variables-in-unreal-engine) |
| State kept off the wires | Node-RED context | [Concepts](https://nodered.org/docs/user-guide/concepts) |
| Explicit order objects | Max `trigger`, `bangbang` | [Max tutorial 5](https://docs.cycling74.com/max8/tutorials/basicchapter05) |

Send/receive and buses as anti-spaghetti: **unverified** from primary pages. Our notes describe them. The Dimensions tutorial would call them a trade: less line clutter, more hidden dependency.

## 3. Mapping text code to visual elements

This is our proposal. The sources show what exists in visual tools. They do not prove the mapping.

| Text element | Visual element | Backed by |
|---|---|---|
| Function | one graph | Blueprint function = one graph, one entry node |
| Parameter, return | named port on the box edge and on the inner graph | TouchDesigner In/Out, Blueprint tunnels |
| Variable | the cord itself, plus a Get/Set box when it is written more than once or lives outside the function | Blueprint Get/Set boxes |
| Expression | one box with value inputs | all six |
| Statement with effect | a box on the "then" path | Blueprint exec wires |
| Call | a box with the callee's name, openable into its graph | subVI, subflow, subpatcher |
| if, loop, switch | a box with inner graphs | Blueprint Branch, ForLoop; LabVIEW structures (**unverified**) |
| return | an exit tunnel box | Blueprint tunnels |
| Class | a group of graphs under one name | Blueprint holds several graphs |
| Module, file | a top-level graph of boxes for its functions | **no primary source** |
| State (field, global) | a box kept apart from the wires, read by name | Node-RED context |

### Where text and visual differ
- Text runs top to bottom. Dataflow runs when inputs are ready. Max adds right-to-left and depth-first order that the cords do not show. [Max tutorial 5](https://docs.cycling74.com/max8/tutorials/basicchapter05)
- Blueprints solve this with two line kinds: one for order, one for data (partly unverified above).
- Text code has side effects and shared names. Pure dataflow has none. A drawing of text code must show both kinds of link.

## 4. Rules for drawing any text language as a readable graph

1. **Draw every dependency, including hidden ones.** Hidden dependencies are the main cost of text and spreadsheets. Dataflow pays diffuseness to expose them. Draw a line for each, as TouchDesigner draws a dashed one for references. [Tutorial](https://www.cl.cam.ac.uk/~afb21/CognitiveDimensions/CDtutorial.pdf), [Network](https://derivative.ca/UserGuide/Network)
2. **Show order and data as two different lines.** Max hides order in position. Blueprints give it its own wire. Draw the order line only where the text order matters (effects), so most boxes stay free. [Max tutorial 5](https://docs.cycling74.com/max8/tutorials/basicchapter05), [Graphs](https://dev.epicgames.com/documentation/en-us/unreal-engine/graphs-in-unreal-engine)
3. **Keep one graph small and nest the rest.** Every tool offers a collapse into one named box with named ports. Cap a graph near the Deutsch figure of about 50 boxes, and fold bigger bodies into inner graphs. This cap is our rule from an aphorism, not a measured limit. [Subflows](https://nodered.org/docs/user-guide/editor/workspace/subflows), [Deutsch limit](https://en.wikipedia.org/wiki/Deutsch_limit)
4. **Put state outside the wires.** Node-RED keeps state in context, and Blueprints show Get and Set as boxes. Draw each field or global as one named box, not a cord running across the page. [Concepts](https://nodered.org/docs/user-guide/concepts), [Variables](https://dev.epicgames.com/documentation/en-us/unreal-engine/blueprint-variables-in-unreal-engine)
5. **Use layout and colour as the reading aid.** TouchDesigner wires left to right. Blueprints colour by type. Layout is secondary notation, so it must never change meaning. Place boxes by flow, colour them by kind of value. [Network](https://derivative.ca/UserGuide/Network), [Tutorial](https://www.cl.cam.ac.uk/~afb21/CognitiveDimensions/CDtutorial.pdf)

## What I could not confirm
- Any primary NI page on LabVIEW data flow, structures, shift registers, subVIs.
- Pd's own text on message order, send/receive and subpatches.
- Max send/receive, buses, subpatchers from primary pages.
- Blueprint white versus coloured wire, comment boxes, reroute nodes.
- Node-RED link nodes.
- TouchDesigner families and control-flow answers.
- Any controlled study of LabVIEW or Blueprint readability.
- The 1996 Green and Petre paper itself (read via the 1998 tutorial).
