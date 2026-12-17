# 0009: The Multiplexer is terminals only; VS Code's own views replace T3's side panel

Status: decided by the user 2026-12-17. Replaces ADR 0008. The window and the side panel were replaced the same day by ADR 0010; no chat in the Multiplexer stays.

Every pane is a terminal. There is no chat in the Multiplexer. The side panel at the right (Browser, Terminal, Files, Diff, Pull request) runs on T3's page until VS Code's own views replace it: Source Control, Explorer, browser, and the GitHub Pull Requests extension.

Why no chat: switching had to end Claude and start it again, and one chat page took about 155 MB. The agents' own terminal programs do the job.

Why VS Code's views: OPX has them already, with commit, push and pull. T3's page needs its engine (a second background program) and loads 132 scripts (9.1 MB) to show them. The first opening took 2.8 s with the engine already running (one measurement in the app, 2026-12-17).

Past conversations are found in a History list, read from each agent's own saved sessions, and go on in a terminal.

The IDE's agents pane still runs on T3's page and engine (step 10 of the multiplexer design).
