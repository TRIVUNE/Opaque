# How Max 9 documents its objects (model for Opaque's in-app docs)

Read 2026-11-20 from Max 9's installed files (976 help patches in `resources/help`, 1178 reference pages in
`resources/docs/refpages`, the help template in `resources/help/resources`). Structure and behaviour only;
nothing copied.

## Two documents per object
1. **Reference page** (`<object>.maxref.xml`): the data. Per object: a one-line digest, a description, the
   category, inlets/outlets with their types and descriptions, arguments (name, type, optional, description),
   messages, attributes with inspector metadata (label, category, basic, order, style, default — see
   [MAX_INSPECTOR.md](MAX_INSPECTOR.md)), see-also links, and a palette entry (palette category + icon).
2. **Help patch** (`<object>.maxhelp`): an ordinary, runnable patch that teaches by example.

## The help patch layout
- **A title banner** at the top, drawn by a script from the object's name and digest (not hand-made).
- **Tabs** = subpatches marked "show on tab". Across all 976 help patches:
  - **basic** is first in 966 of them; **?** is in 964; on average a help patch has **3 tabs**.
  - Topic tabs between them: *appearance* (68, for interface objects), *mc* (36), *advanced* (28), *mcs* (16),
    *more* (12), and object-specific topics (e.g. cycle~: phase, buffer, sawtooth).
- **basic tab**: a generated **details block** (description from the reference page) at the top, a generated
  **arguments box**, then the hand-made example: the object, controls to play with it, comments explaining
  each step.
- **? tab**: generated from the reference page — related objects (see also), reference link.
- **Template**: a starter script creates the banner, the basic tab with details and arguments, and the ? tab;
  the author only writes the examples. A `template.maxhelp` exists for new objects.

## Building blocks inside examples
- Comments next to each part ("signal input sets oscillator frequency", "double-click to see …").
- Controls to try values: sliders, number boxes, messages, buttons.
- **attrui** boxes (in 351 of 976 help patches): a one-row inspector inside the patch that sets one attribute
  of the object — the reader changes attributes without opening the inspector.
- **Safe audio output**: a gain control and **ezdac~** (an on/off speaker) in 276 help patches, so the example
  plays at a controlled level.
- **loadbang** to set up state when the help opens; subpatches for helper material (e.g. filling a buffer).

## Access from the patch
- Right-click any object → *Open <object> Help* (Ctrl+Shift+H) and *Open <object> Reference* (Ctrl+Shift+R);
  see [MAX_PATCHING.md](MAX_PATCHING.md) section 0.
- The sidebar has a reference panel (book icon) that follows the selection.

## For Opaque (to build in the reference library, ongoing from step 3)
- One **source** per module (spec + doc fields) generates: the reference page, the inspector metadata, the
  title banner, the details block, the arguments box and the "?" tab. Authors write only examples.
- Every help patch has a **basic** tab first and a **?** tab last; topic tabs between (appearance, multichannel,
  advanced, …).
- An **attribute row** object (like attrui) so examples change parameters in place.
- Every sounding example ends in a gain control and an `out` with its on/off switch, at a safe level.
- Help and reference reachable from the right-click menu, the same shortcuts, and a sidebar panel that
  follows the selection.
- A test checks that every module has a help patch with a basic tab, and that each help patch loads and
  renders without errors.
