# 0005: The Agents space is T3 Code's own server, shown in OPX's browser tab

Status: accepted (user, 2026-12-16: T3 Code embedded, reachable from the main laptop and the phone, several machines as servers, through Tailscale). Replaces decisions 1, 3 and 5 of ADR 0004. Its rules on sign-in and permissive code still hold.

## Why

T3 Code is one server per machine, and every client (browser, desktop, phone) shows the same threads of it. A chat of our own in OPX would give the phone nothing to connect to.

## Proved 2026-12-16

- The real T3 Code 0.1.16 (npm package `t3`, MIT, the release checked against its SHA256SUMS) runs inside an OPX browser tab, paired, and reports the Claude Pro subscription as ready. No change to T3 Code and none to VS Code's files.
- `t3 pair --tailscale`, run by OPX's Connect a Phone or Computer to Agents, publishes it at the PC's own HTTPS Tailscale address. It answers there, and not on the PC's normal network address.
- Its page refuses to be framed (`X-Frame-Options: DENY`). VS Code's built-in browser tab shows it all the same, because there it is a page of its own and not a frame. ADR 0004 called this impossible; that holds only for a webview.

## Decisions

1. **The user's installed T3 Code, unmodified.** OPX finds it, starts it in a terminal of OPX when nothing answers, and opens it beside the code. Closing that terminal, or OPX, stops it. Nothing starts with the computer (user, 2026-12-16). OPX does not ship it.
2. **Every machine that runs agents has its own T3 Code server.** It listens on 127.0.0.1 only. `t3 pair --tailscale` lets Tailscale publish it to the user's own devices under HTTPS. The port is never opened to the local network or the internet.
3. **HTTPS on every machine.** The phone opens an HTTPS page, and a browser blocks plain HTTP from such a page (T3 Code: `connection/registry.ts`, `connection/routes.ts`). Tailscale's HTTPS certificates must be on.
4. **Each client pairs once with each machine.** The list of machines is kept in the client's browser storage (`apps/web/src/connection/storage.ts`), so the laptop and the phone each have their own list. A lost phone is revoked on each machine (`t3 auth`).
5. **OPX's look through a T3 Code theme** (palette, editor font, custom CSS), published on the server. A version with OPX's name and logo is an own build of `apps/web` (MIT). It is needed before OPX is given to others with T3 Code inside (T3 Code's TRADEMARK.md).
6. **T3 Code's usage data is off** (`T3CODE_TELEMETRY_ENABLED=false`).

## Risks

- A paired device can run commands on that machine as the user. Pairing codes are passwords: OPX never logs or stores them.
- Background alerts on the phone need T3 Connect, T3 Code's own online service. Tailscale alone does not bring them.
- A machine answers only while it is on and awake.
- T3 Code updates often. OPX depends only on its command line and its address.

## Not tested yet

Two machines, the phone, an answer from an agent inside the tab, and the theme.
