# 0007: The Agents window is our own copy of T3 Code's source

Status: accepted (user, 2026-12-16: "copy the code if it fits and it's legal", "update our agentic view to that", with a picture of T3 Code's window). Replaces decisions 1, 2 and 4 of ADR 0006 for the Agents window. No T3 Code program is used or needed.

## Decisions

1. **A copy of T3 Code 0.1.16's source (MIT), changed in the source, under OPX's name and logo.** T3's licence text stays; its name and logos go (its TRADEMARK.md). New versions of T3 Code come in only when we take them.
2. **Its layout is kept**: chats at the left, the chat in the middle, "Open a surface" at the right (browser, terminal, files, changes).
3. **Its own window, switched with the IDE window.** The same chat also in the IDE's left pane.
4. **OPX's look in both windows**, with the Neovim feel.

## Proved 2026-12-16

Built from source with OPX's X, name, greys and fonts; page and server. Claude answered on the Claude Pro plan; four terminals ran in one group beside the chat. Seen in a browser, not yet in an OPX window.

## Open

- Two packages it uses are not free to copy: `@cursor/sdk` (remove it) and `@anthropic-ai/claude-agent-sdk` (Claude runs through it; the user installs it, or our own engine in `.workers/old-agent-pane` replaces it).
- Usage data goes to T3 Tools unless turned off: remove that code, and T3 Connect.
- About 1.2 million lines: it lives in `opaque/agents` (user, 2026-12-16: everything inside OPX).
- A terminal group splits in one direction at a time; Warp mixes both.
