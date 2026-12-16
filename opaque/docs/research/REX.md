# Rex (superlogical.com/rex)

Looked at 2026-12-16: a light study. Read in full: "What's Rex" and the home page down to its feature list, with pictures. Read in part: program status (OSC 7501), remote access, key modes, agent skill; only the first lines of session restore. Not read: Lua scripting, server API, configuration, security, and about 30 other pages; the page about Windows was opened but not read. Not installed; its source was not seen. Ideas only.

| What Rex does | What it means for OPX |
| --- | --- |
| A server owns the sessions; apps only show them, so closing one loses nothing | The engine belongs to no window (W1, W3) |
| Programs say what they do with a terminal sequence: idle, working, blocked, done, failed, with a reason. Blocked comes first in the list | W4: a sign on every terminal; no guessing from the screen text |
| Every pane has a title line with split, zoom and close | W4 |
| Key modes: a named set of keys until Escape, for example for resizing panes | W5 |
| After a restart, panes, labels and folders come back, and programs that say how to resume do so | W4 |
| Other machines over SSH (recommended) or Tailscale; the server listens only locally by default | W6, W7 |
| Agents open panes, run commands and read screens through a command line tool | Later |

Before W4: read session restore, program status and the server API in full.
