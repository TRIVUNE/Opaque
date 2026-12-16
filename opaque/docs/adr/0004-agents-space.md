# 0004: The Agents space is an extension that drives the user's own agent programs

Status: decisions 1, 3 and 5 replaced by ADR 0005 the same day (user, 2026-12-16: T3 Code itself, so the phone and other machines work). Accepted before that (user: "just do it the way T3 does it"). Research: `opaque/docs/research/AGENTS_SPACE.md`.

## Decisions

1. **The engine is the user's installed program.** OPX starts `claude` (later `codex app-server`) as a child process and talks JSON lines over stdin and stdout. The program signs in and uses the user's plan; OPX never reads, stores or asks for a login. `ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN` are removed from the child's environment, so a key never replaces the plan.
2. **No Agent SDK in the repo.** The SDK is not under a permissive licence (D18), and the program speaks the same protocol directly. Proved 2026-12-16 with Claude Code 2.1.348: `-p --input-format stream-json --output-format stream-json --verbose --include-partial-messages --permission-prompt-tool stdio`, then a `control_request` of subtype `initialize`. It returned the plan, 14 models and the commands, streamed the answer, asked `can_use_tool` before a file write, and reported the five-hour and weekly limits.
3. **A built-in extension, `extensions/opaque-agents`, on VS Code's public API only.** A pane is a webview editor tab, so VS Code's editor groups give splits, drag, zoom and second windows, next to the terminals of `opaque-terminal`. A VS Code update can neither conflict with this folder nor break its compile. D22 (built in, not a webview) holds for the graph, whose boxes contain real code editors; a chat has none.
4. **Only what needs the graph goes in `contrib/opaque`**: keys in the graph, sending a box, marking changed boxes. The two sides talk through commands.

5. **One Agent pane for every subscription** (user, 2026-12-16; shape learned from T3 Code's `packages/provider-core`, MIT).
   - The unit the user picks is an *account*: one sign-in of one program. Two Claude plans, or Claude and ChatGPT, stand side by side in the same picker, and choosing a model chooses its account.
   - Each program is one adapter behind one interface. The pane, the conversation and the list never check which company it is: an adapter declares its abilities, and the pane shows only those.
   - There are three kinds of adapter: Claude's JSON lines, Codex's app-server, and the open agent protocol (ACP) for the many others. ACP is the one that brings most subscriptions for the least work.
   - Sign-in happens inside the pane. OPX runs the maker's own sign-in (`claude auth login --claudeai`, Codex's `account/login`), which opens the maker's page. OPX passes on at most the one-time code the page shows; it reads, stores and logs no password and no token.
   - A chat can move to another account in the middle; the new program gets the history.

## Not chosen

- VS Code's agent host as the engine: it does not accept a plan sign-in without a change to VS Code's file, and its internal API changes with every release.
- T3 Code's server as the engine: a second large app to ship and update, and its page refuses to be shown in a panel.

## Risks

- The control messages (`initialize`, `can_use_tool`, `interrupt`, `set_model`, `set_permission_mode`) are the ones Anthropic's SDK uses; they are not a documented public protocol. All of them are in one file, `claudeProtocol.ts`, and unknown messages are ignored.
- Before OPX is given to other people: accept Anthropic's Commercial Terms for running Claude Code in a product, and ask about plan use through this protocol.
