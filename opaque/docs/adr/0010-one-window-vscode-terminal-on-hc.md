# 0010: One window; the Multiplexer is VS Code's terminal, kept alive by hc

Status: decided by the user 2026-12-17. Replaces ADR 0006 (own Agents window) and the parts of ADR 0009 about the window and the side panel. "No chat in the Multiplexer" stays.

The Multiplexer is not a second window and not our own terminal page. It is VS Code's terminal panel: hc keeps its programs running, and VS Code's grid splits it in both directions. The switch swaps the terminals with the text editor.

Why VS Code's terminal: the user wants every option it has. Our page would have to build each one again.

Why hc: Ghostty understands and draws a terminal, but has no part that keeps programs running after the app closes. Rex wrote its own server for that (`research/REX.md`). hc is such a server, open source (Apache 2.0), with Ghostty's engine inside. In the trial it added no measurable delay to typing.

Cost: our own terminal page and its Ghostty drawing go. Three lines of VS Code's `terminalGroup.ts` change. On Windows hc restores only PowerShell after a restart, so OPX starts the shells again itself.

Trial and numbers: `specs/2026-12-17-one-window-multiplexer.md`.
