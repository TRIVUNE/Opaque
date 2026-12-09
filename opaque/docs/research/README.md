# Research (2026-11-20)

Max 9 and plugdata are the base for Opaque's design; SuperCollider is studied for its engine. Ideas and
behaviour only; nothing copied. Each document says how it was obtained (files on disk, driving the app,
public SDK or source, decompilation) and marks what is observed versus inferred.

| Document | What it covers |
|---|---|
| [MAX_INSPECTOR.md](MAX_INSPECTOR.md) | Max 9's inspector: observed behaviour (section 0) + attribute data for 15 objects |
| [MAX_PATCHING.md](MAX_PATCHING.md) | modes, menus, shortcuts, palettes, themes, patcher attributes |
| [MAX_DOCS.md](MAX_DOCS.md) | reference pages and help patches: structure and generation |
| [MAX_MSP_OBJECTS.md](MAX_MSP_OBJECTS.md) | all 244 audio objects mapped onto Opaque; top 25 gaps |
| [MAX_OBJECTS.md](MAX_OBJECTS.md) | the 474 non-audio objects; the missing message layer; a 1.0 vocabulary |
| [MAX_MENUS_SETTINGS.md](MAX_MENUS_SETTINGS.md) | every menu and the Preferences window, what they target, Opaque's differences |
| [MAX_ARCHITECTURE.md](MAX_ARCHITECTURE.md) | inside Max: subsystems, threads, DSP chain compile, buffers, plugins |
| [MAX_GEN.md](MAX_GEN.md) | Max 9's gen: a patcher as a function, the codebox, GenExpr, boxes and text both ways, abstractions; what OPX takes for every language |
| [PLUGDATA.md](PLUGDATA.md) | plugdata's UI, inspector, object creation, hardware export, toolchain; Max vs plugdata |
| [SUPERCOLLIDER.md](SUPERCOLLIDER.md) | SuperCollider's engine and how Opaque compares |
| [COMMUNITY.md](COMMUNITY.md) | what users complain about in Max and plugdata, with Opaque's answer |
| [WISHLIST.md](WISHLIST.md) | what developers, Max users and researchers want; planned vs new |

### Other apps (`apps/`, each with "what Opaque takes" and our own code sketches)
| Document | Studied from | UI observed |
|---|---|---|
| [apps/ATELIER.md](apps/ATELIER.md) | strings + 95 C++ class names + Ghidra (save format, converters) | yes, driven |
| [apps/WARP.md](apps/WARP.md) | 1,335 source paths in the binary | yes, screenshots (not driven) |
| [apps/VSCODE.md](apps/VSCODE.md) | public source (MIT) | yes, opened |
| [apps/CURSOR.md](apps/CURSOR.md) | shipped theme, setting defaults and CSS variables | no |
| [apps/OBSIDIAN.md](apps/OBSIDIAN.md) | public plugin API (MIT) | no — the user judged the overview enough |
| [apps/SOUNDTHREAD.md](apps/SOUNDTHREAD.md) | source (MIT) | no — needs a Godot build |
| [apps/CDP.md](apps/CDP.md) | source (LGPL) | n/a — command line |
| [apps/SOUNDSHAPER.md](apps/SOUNDSHAPER.md) | earlier decompilation (Inspiration/_re) | from its form files |
| [SUPERCOLLIDER.md](SUPERCOLLIDER.md) | installed docs | yes, IDE opened |
| [apps/SPATIAL_PLUGINS.md](apps/SPATIAL_PLUGINS.md) | IEM and SPARTA/COMPASS binaries decompiled (strings, RTTI) | from their option texts |
| [apps/ENVELOP.md](apps/ENVELOP.md) | Envelop for Live source (GPLv2): devices, decoders, patchers | from device parameters |
| [apps/UNREAL.md](apps/UNREAL.md) | Unreal Engine 5.8 headers read for study (nothing copied): how Blueprints turn C++ into boxes | no — editor not opened |

## Decisions
All decided on 2026-11-20 (Daisy both ways, the message layer, every wishlist item, everything before 1.0) and written into [docs/PLAN.md](../PLAN.md).
