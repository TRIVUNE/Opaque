/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The entry of the terminal server. Opaque runs it as Node (ELECTRON_RUN_AS_NODE=1):
//   --pipe <name>   the name of the named pipe to listen on
//   --state <dir>   the folder where server.json is written
//   --idle-ms <n>   optional: how long to wait with no terminal and no connection before exiting (default 5 minutes)
// Exit code 3: another server already owns the pipe name.

import { TerminalServer } from './server.ts';

const alreadyRunningExitCode = 3;

/** Reads the value that follows a flag. */
function argument(flag: string): string {
	const index = process.argv.indexOf(flag);
	const value = index === -1 ? undefined : process.argv[index + 1];
	if (value === undefined) {
		console.error(`Missing ${flag}.`);
		process.exit(2);
	}
	return value;
}

const idleIndex = process.argv.indexOf('--idle-ms');
const idleMs = idleIndex === -1 ? undefined : Number(process.argv[idleIndex + 1]);

const server = new TerminalServer({
	pipeName: argument('--pipe'),
	stateDir: argument('--state'),
	idleMs,
	exit: code => process.exit(code),
});

server.start().catch((error: NodeJS.ErrnoException) => {
	console.error(error.message);
	process.exit(error.code === 'EADDRINUSE' ? alreadyRunningExitCode : 1);
});
