# OPX Agents

The source of OPX's agents window and its engine: our own copy of T3 Code 0.1.16 (https://github.com/pingdotgg/t3code, MIT, Copyright (c) 2026 T3 Tools Inc., see `LICENSE`), changed for OPX. OPX is not made, endorsed or supported by T3 Tools. Why and what: `opaque/docs/adr/0007-own-copy-of-t3-code.md`.

Our own parts: `apps/web/src/opx/`, the end of `apps/web/src/index.css`, the sign-in in `PairingRouteSurface.tsx`, the IDE button in `SidebarChrome.tsx`, and who may show the page in `apps/server/src/http.ts`.

Build, from this folder: `pnpm install --frozen-lockfile --ignore-scripts --filter "@t3tools/web..." --filter "t3..." --filter "."`, then `vp build` in `apps/web` with `VITE_HOSTED_APP_URL=http://127.0.0.1:3775`, then `vp pack` in `apps/server`, then copy `apps/web/dist` to `apps/server/dist/client`. `extensions/opaque-agents/engine` must lead to `apps/server`.

This folder is the only source. It holds no installed packages: on the development PC the build runs in the copy `.build/t3-page` (not in git), which `extensions/opaque-agents/engine` leads to. Change files here, copy them there, build there.
