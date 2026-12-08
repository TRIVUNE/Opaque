# Opaque as a workspace: VS Code for audio research

Opaque is a sound editor and prototyper: an editor for audio code, with MATLAB-like figures and live
visualizers, for research, understanding and prototyping. The modules that ship with it are content; the
architecture (writing modules, patching them, and building visualizers for them) is the product.

## The model

- **A workspace is a folder** (File > Open folder). Everything in it is plain files under version control.
- **A module is a file or a folder.** `name.opx` (opx: the easy, Gen-like language, compiled to near C++ speed)
  or `name/` holding `name.opx` or C++ (`name.cpp`, `name.h`) plus optional `figures` and `help`. C++ gives
  absolute freedom; opx gives the fastest way to try an idea. Both compile into the same kind of module.
- **A thread (`.othread`) is a patch**: modules and processes wired together. It is one view of the workspace,
  not the centre of it.

## The views (as VS Code and Warp)

| Where | What |
|---|---|
| Left activity bar | Explorer (the workspace's files), Modules (the library of processes and modules), Search |
| Editor area, tabs | Code tabs (opx with live compile and inline problems, C++ with highlighting), the patch graph of a thread, figures |
| Right side tabs | Inspector, Reference (generated from the module's own declarations and doc comments), Console |
| Bottom panel, tabs | Figures (live spectrum, scope, the module's own figures) and Terminal (Warp-style: commands and their output as blocks; later an agent) |
| Status bar | Hints, the thread's size, live state, version |

## Visualizers: the main architecture

A visualizer is code too. Every module can declare what it wants to show, and the app draws it with its
figure engine (a C++ port of the site's PaperFig: axes, colour maps, 3D surfaces and waterfalls):

- **Taps**, built in: every node's output can be read live (the live engine's taps), so every module gets a
  scope, a level meter and a spectrum waterfall without writing anything.
- **Declared figures** (2026-11-18): a module names signals or state it wants plotted, and how
  (`figure wave out`, `figure spectrum out`, `figure state x`, `figure response`), with its `///` comment as
  the caption. The compiler checks kinds and targets and puts them in ModuleInfo. In the app, selecting a Code
  node shows the declared wave and spectrum figures in the Figures panel, drawn from the last render (the
  spectrum analysed from it), and the reference page lists them. While the thread plays, each declared state
  is drawn as a live state scope (the live engine writes it once per block; `tapState` reads it). C++ modules
  declare the same figures through module.h (docs/MODULES_CPP.md); response figures are drawn with M19's
  analysis.
- **Analysis figures** (M19): for linear modules the app derives the frequency response and pole-zero plot,
  and typesets the formula from the opx source, so a module reads like a page of a paper.

## Order of work

1. The workspace shell: Explorer, editor tabs (code and patch), activity bar, bottom panel with Figures and a
   Warp-style Terminal. *(done 2026-11-17)*
2. Modules as folders: a module's folder opens as one unit (code, figures, help); new module from a template.
   *(done 2026-11-18: the library lists folder modules, "New module folder" from a template, opening a folder
   opens its code; the Modules view presents them side by side later, with M18)*
3. Declared figures in opx and the C++ module API; a Figures tab per module.
   *(started 2026-11-18: the `figure` statement compiles into ModuleInfo and is checked; the Figures panel
   draws declared wave and spectrum figures from the last render; state figures are read live while playing;
   the reference page lists them. The C++ side of the API and response figures remain.)*
4. C++ modules compiled by the app (a toolchain, hot reload), with the same API as opx modules.
   *(done 2026-11-18: opaque/module.h is the API; the engine loads built modules (module_host.h) and plays
   them through the C++ effect and C++ generator processes, offline and live; the app builds name.cpp with the
   machine's compiler (CppBuilder: MSVC via vswhere, else c++) when it is saved, and every node using it
   crossfades to the new build. File > New C++ module starts one. Guide: docs/MODULES_CPP.md.)*
5. The terminal's agent (M20), the modules view (M18) and the math view (M19).
