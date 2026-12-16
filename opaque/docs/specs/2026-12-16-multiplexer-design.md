# The multiplexer: terminals, with a chat face on every agent pane

Status: approved by the user 2026-12-16, with the bar of chips and the inbox added; build all tasks in one go. Builds on `2026-12-16-agents-view-design.md` (server `hc`, Ghostty renderer, split tree, `Alt+W` keys: all built). Where the two differ, this file wins. Pictures: `.workers/proto-agents/one-1.png` and `one-2.png` (T3's real page with the panes drawn in; the chat in the pane is a real one).

## What the user asked for (2026-12-16)

1. Calmer, like Cursor and T3 Code, and one app: not "Rex inside VS Code".
2. The same switch at the top corner of both windows: `Code | Multiplexer`. The word is Multiplexer, not Agents.
3. The multiplexer view stays. Each pane is a terminal and switches to a chat and back when the user wants. No chat in the middle of the window.
4. The side panel never changes with the switch.
5. Browser, files, diff and pull request open at the right.
6. The branch and the pull request are visible in terminals too.
7. T3's icon for each AI program, in place of the dot; Rex's way for the other terminals.
8. Copy T3's code; do not invent.
9. No manager for several subscriptions.
10. A bottom bar of chips the user can arrange, as Warp's, with the account and the lines added and removed.
11. An inbox: a message when an agent asks something, finishes, fails or stops.
12. Notes and plans for agents in a folder, with ideas from Inkdrop and Obsidian. This is the next feature, with its own design.

## The screen

**Title bar, both windows.** `Code | Multiplexer` beside the window buttons, same place and size. A small dot on Multiplexer while a pane waits for the user. It replaces today's single icon.

**Side panel.** T3's row for every pane: project and state on the first line, name on the second, branch and program icon on the third. "Waiting for you" is yellow, "Working" blue, "Done" green (the OPX palette); an idle pane shows its age. Panes that wait come first. Alt+W b still moves the list to tabs on top.

**Panes.** Flat, touching, one 1 px line between them. The header has the program icon, the name, the program, and at the right the face switch (terminal, chat), split right, split below, zoom, close. Panes without the keyboard are dimmed.

**Bar under the panes.** It follows the pane with the keyboard. It is made of chips (Warp's idea, our own code), with a left and a right side:
- Left by default: folder; branch with commits ahead and behind; pull request with its number and state.
- Right by default: files changed with lines added and removed (changes not committed yet); the account; the inbox.
- Also offered: machine, time, date, Node.js version, Python environment, the agent's model.
- **Account** is the one the agent in this pane uses: for Claude Code the e-mail and plan from its own settings on this PC. It is only shown, never stored or sent, and a setting hides the e-mail. Other panes show the Windows user.
- A chip with nothing to say is not drawn. A click opens what belongs to it: the diff, the pull request, the folder in the IDE.
- Right-click, Edit Bar: all chips, two rows to drag them into, a cross to take one out, Restore Default. Keyboard works too. The choice is an OPX setting.

**Inbox.** A bell with the number of unread messages, in the bar and in the side panel.
- A message comes when an agent asks (permission, question), finishes, fails, or ends while it was working. Each shows the program's icon, the pane's name, what happened in the agent's own words, and the time.
- A click goes to the pane and marks it read. Looking at the pane marks its messages read too. Mark All Read; the newest 200 are kept, on the server beside the layout.
- A permission can be answered in the pane, not in the inbox: one place, no double answers.
- When OPX is not in front, Windows shows the message too. Off in settings, and for one pane with Mute.
- Repeated messages of one pane become one line. The pane the user looks at sends none.

**Right side bar.** T3's "Open a surface" list: Browser, Files, Diff, Pull request, Terminal. It works in the folder of the pane with the keyboard. Device, Linked items and Side chat are hidden. The width is remembered; one button and one key open and close it.

**Icons.** Claude, OpenAI, Antigravity, Cursor and the others from T3's `Icons.tsx` (MIT; the marks belong to their companies and only name the program). PowerShell, bash, git, node, python, vim and so on from the fonts OPX ships (codicons, Symbols Nerd Font). Rex's rule: one glyph for each program, a plain terminal for the rest.

## The face switch

A Claude Code session is one file that both faces read and write. Seen 2026-12-16: a session started by `claude` was imported by T3, answered there with its memory, and T3's messages were added to the same file under the same id.

**Terminal to chat**
1. OPX reads the session of the pane: `hc` gives the process id of the foreground program, and Claude Code keeps `~/.claude/sessions/<pid>.json` with `sessionId`, `cwd` and `status`.
2. If Claude is idle, OPX ends it in the terminal (Ctrl+C twice). The terminal itself stays.
3. OPX makes the folder a T3 project if it is none, and imports this one session.
4. The pane shows T3's chat of it (thread `import:claudeAgent:<session id>`), without T3's side panel, header and mode line.

**Chat to terminal**
1. OPX waits until T3 has no turn running, and closes T3's hold on the session.
2. The terminal shows again and runs `claude --resume <session id>`.

**Rules**
- Never both at once: two programs writing one session can damage it. A switch while the agent works asks: "Claude is working. Switch when it is done, or stop it now?"
- The chat starts with T3's "approval required" permissions, not "full access". The user can change it in the chat.
- A pane with no agent has no switch. Claude Code is first; Codex follows with `codex resume`, once it is installed here to test.
- If the sessions file is missing (Claude Code may change it), the switch is off and says why. Nothing is guessed.

## How it is built

| Part | Copied or existing | New |
| --- | --- | --- |
| Chat in a pane | T3's page in an iframe; the `pane` view in `src/opx/host.ts` shows only the conversation | a view name `chat`, and one for each pane |
| Tools at the right | T3's `ChatRightPanel` with its maximized state | a view name `tools` that shows only the panel |
| Import of one session | `AgentSessionImporter` (it imports a whole project) | an optional `providerSessionId` filter |
| Browser | VS Code's own browser editor, in a group at the right | T3's Browser row asks OPX to open it |
| Chips | `git status --porcelain=v2 --branch`, `git diff --shortstat HEAD`, `gh pr view --json`; Claude's account from `~/.claude.json` | the bar and Edit Bar; refreshed on focus and when a program ends, never more than once in 5 s |
| Inbox | `hc`'s `status` and `finished` events, `doc.set`; VS Code's notifications for Windows | the list, unread count, the rules above |
| Side panel, headers | `view/navigation.ts`, `view/terminalPane.ts` | T3's row layout, icons, flat look |
| Title bar switch | the `titleBar` menu, `look/titleBar.css` | two commands drawn as one control |

T3's browser is not used: without T3's desktop app it needs a separate Chrome download and shows a video of the page.
The engine must be built from `opaque/agents`. Today it runs from `.build/t3-page`, and the two sources differ. The first task makes them one.

## Tasks, each ends with a picture of the real window

1. **One T3 source.** Bring the differences of `.build/t3-page` into `opaque/agents`, build from there, page loads and signs in. *Check:* a chat answers in the IDE's left pane.
2. **Names and look.** Multiplexer everywhere the user reads it, the `Code | Multiplexer` switch in both windows, flat panes, T3's rows, icons. *Check:* picture beside `one-1.png`; a click switches both ways.
3. **Chat face.** Views `chat` and the one-session import; the switch in the pane header with its rules. *Check:* a word told in the terminal is known in the chat, and the other way round; a switch while working asks first.
4. **Right side bar.** View `tools`, the browser beside it, open and close. *Check:* a file, the diff and a local web page, each opened from a pane in two different folders.
5. **Bar of chips**, with Edit Bar. *Check:* right for two panes on two branches; a folder without git shows only its folder; a chip moved and removed is still so after a restart.
6. **Inbox.** *Check:* one message each for a question, an end, a failure and a program that died; none for the pane in view; the count goes down on reading; a Windows message while OPX is behind another window.
7. **Keep the layout** (Task 7 of plan 1): tabs, names and the face of each pane on the server with `doc.set`. *Check:* OPX closed and opened again.
8. **Finish the Warp changes.** List what the user asked for from Warp earlier, check each in the real window, add what is missing. *Check:* the list, each line with a picture or a reason.
9. **Rename and colour a terminal**, as in Warp: each PowerShell session gets a name and a colour the user picks. *Check:* a renamed, coloured session is the same after OPX is closed and opened.
10. **One agents panel in the IDE**, as Copilot's: a choice of Copilot, Claude and other agents, on the user's own subscriptions as in T3 Code, plus autocomplete from Copilot or another agent. Reference: the Claude Code extension for VS Code. The user asked which is easier: its design, or all subscriptions in one panel. Answer: one panel on T3's page, which OPX already runs with Claude and Codex; Copilot and autocomplete need a check first. *Check:* a message answered by each agent in the list; a completion accepted in the editor.
11. **New switch and icons.** Code/Multiplexer becomes two icons with an animated switch; no Copilot icon in the Multiplexer window; icons match Warp's; the side, top and bottom panel icons of the IDE are in the Multiplexer window too. *Check:* pictures of both windows; each panel icon opens and closes its panel.
12. **Notes** while coding, with Inkdrop and Obsidian as references. Own design first. *Check:* set in that design.
13. **The server, then phone access.** Explain how the server closes when the work is done and when the user wants it closed, then how to reach it from a phone. *Check:* the server stopped by the described way; a terminal opened from the user's phone.
14. **Warp's terminal look** for PowerShell and for Claude. Reference: `C:\Users\Rog\Visuals\Screenshots\Screenshot 2026-12-16 192746.png`. *Check:* both in the Multiplexer beside the same two in Warp.
15. **Command input at the bottom**, if possible: the input stays fixed at the bottom of a terminal and output goes up above it, as in agent harnesses. *Check:* three commands in PowerShell; a full-screen program still works.
16. **Review and full check**, steps 8 to 15 included, then a commit.

## Risks

- Task 1 is the least certain: the page's build broke the connection once before (B21).
- Claude Code's sessions file is not a documented interface. It is read in one place, behind one function.
- `gh` is not signed in on this PC, so the pull request stays empty until the user runs `gh auth login`.
