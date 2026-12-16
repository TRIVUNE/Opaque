# Inkdrop and Obsidian: what OPX's notes can learn

Read 2026-12-16 from the installed programs' own files (command lists, texts, data shapes), not run, no user notes opened. Both are closed source: ideas only, no code, text or pictures.

| | Inkdrop | Obsidian |
| --- | --- | --- |
| Where notes live | a private database; agents reach it through a server inside the app | plain Markdown files in a folder the user picks |
| State of a note | none, active, on hold, completed, dropped | free fields at the top of the file, each with a type (text, list, number, date, checkbox) |
| Progress | every note stores how many tasks it has and how many are ticked | tasks are ticked in the reading view too |
| Links | `[[` to a note, a heading or a line | `[[`, with links renamed when a file moves, and a list of notes that link here |
| Editor | edit, side by side, read, distraction-free; slash commands; edit a selection with AI | formats while typing, keeps the Markdown; outline; slash commands |
| Another program changes the file | not possible from outside | merges the change and says so |
| Safety | versions of each note | a copy every 5 minutes, kept 7 days |
| For agents | a setup page that knows Claude Code and Codex; plan templates with instructions for the agent inside the note | a command-line program |

Inkdrop's plan template is the best idea for OPX. One note for each task. The agent writes open choices as a numbered list, each option as a checkbox with one marked as recommended. The user ticks, the agent works phase by phase and ticks those.

**What OPX takes** (to be designed with the user): Obsidian's plain files, in an `agents/` folder of the project, so every agent reads and writes them with no server; Inkdrop's states, progress and plan template; safe merging while an agent writes; `[[` links; a Notes row in the list at the right, and Send to Agent.
