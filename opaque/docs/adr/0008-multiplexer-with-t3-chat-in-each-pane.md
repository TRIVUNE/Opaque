# 0008: The multiplexer stays the window; each pane can show T3's chat

Status: proposed 2026-12-16, from the user's messages of that day; waiting for the yes to build. Replaces the removal of T3 Code in step 5 of `specs/2026-12-16-agents-view-design.md`.

T3 Code's page and engine stay in OPX. The window is our terminal multiplexer on `hc`, and one pane at a time switches between its terminal and T3's chat of the same session. T3's tools panel (files, diff, pull request) opens at the right. The user's T3 chats are **not** deleted.

Why not T3's page as the window, with our terminals inside it: the user does not want "a chat in the middle". Why not our own chat: T3's exists, is MIT, and was seen to continue a session that a terminal started, in the same session file.

Cost: two background programs (`hc` and T3's engine). The engine starts only when a chat or the tools panel opens.
