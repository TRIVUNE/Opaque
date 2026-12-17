# 0006: The Agents window is VS Code's own, in OPX's look

Status: replaced 2026-12-17 by ADR 0010 (one window). Accepted by the user 2026-12-16. Replaced ADR 0005 and decisions 1 and 3 of ADR 0004.

## Decisions

1. **No T3 Code in OPX**, not its server, page or program. It is inspiration, as Warp and Neovim are: what its code teaches is built in our own code.
2. **Two windows.** The Agents window is VS Code's (`src/vs/sessions`, MIT): chats at the left, the chat in the middle, Changes, Files, Browser and terminal at the right. The IDE window is the editor, with the agent in a pane. One button goes from each to the other.
3. **OPX's look, from our folder.** `contrib/opaque/browser/agentsWindow/`, loaded by one line in `sessions.desktop.main.ts`. The reference is Cursor's Agents window; its icon files are not copied.
4. **The engine is VS Code's agent host** (`src/vs/platform/agentHost`), which runs Claude and Codex. Its check for a Claude account does not see a plan sign-in (`isClaudeAccountSetUp`); that needs a small change to one of VS Code's files.
5. **Other machines over plain Tailscale.** The agent host runs without a window (`scripts/code-agent-host.js`), and the Agents window connects to it by address (`chat.remoteAgentHosts`) or SSH. There is a phone layout (`agents.web.mobile.main.ts`). All three are read in the code, not tried.

## Risks

- A VS Code update can change the class names our style uses. A test must check that they exist.
- The agent host loads Anthropic's Agent SDK at run time. Its terms for plan use must be read, and Anthropic asked, before OPX is given to others.
