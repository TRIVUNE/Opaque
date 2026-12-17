# 0009: The Multiplexer is terminals only; its side panel becomes our own

Status: decided by the user 2026-12-17. Replaces ADR 0008.

Every pane is a terminal. There is no chat in the Multiplexer. The side panel at the right (Browser, Terminal, Files, Diff, Pull request) runs on T3's page until our own replaces it, in the same look.

Why no chat: switching had to end Claude and start it again, and one chat page took about 155 MB. The agents' own terminal programs do the job.

Why our own panel: files, diff and pull request are views of data that `git`, `gh` and the disk give directly. T3's page needs its engine (a second background program) and loads 132 scripts (9.1 MB) to show them. The first opening took 2.8 s with the engine already running (one measurement in the app, 2026-12-17).

Past conversations are found in a History list, read from each agent's own saved sessions, and go on in a terminal.

The IDE's agents pane still runs on T3's page and engine (step 10 of the multiplexer design).
