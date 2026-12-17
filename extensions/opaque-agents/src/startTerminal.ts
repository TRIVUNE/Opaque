/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The start program of an Opaque terminal: Opaque runs it as the terminal's shell, and it reads the request from the
// variable OPAQUE_TERMINAL_START. It asks `hc` (the server that keeps programs alive) to run the shell. The program exists
// because `hc run` starts a shell with the server's environment, not Opaque's; only the API takes one. `hc attach`, which
// runs after this program, then shows the shell.

import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { shellEnvironment, shellStart, type TerminalRequest } from './hc/shellStart.ts';

const replyTimeoutMs = 15_000;
/** Clears the screen and the scrollback, and moves the cursor home. */
const clearScreen = '\x1b[2J\x1b[3J\x1b[H';

/** The reply to a request, as hc writes it: one JSON line. */
interface RunReply {
	readonly error?: { readonly message: string; readonly data?: { readonly kind?: string } };
}

/** Reads the request that Opaque put in the environment. */
function readRequest(): TerminalRequest {
	return JSON.parse(process.env.OPAQUE_TERMINAL_START ?? '') as TerminalRequest;
}

/** The screen size of this terminal, when Node knows it. */
function terminalSize(): { readonly cols: number; readonly rows: number } | undefined {
	const { columns, rows } = process.stdout;
	return columns === undefined || rows === undefined ? undefined : { cols: columns, rows };
}

/**
 * Starts the shell through hc, then exits. Exit code 0 is always used: `hc attach` reports what is left.
 */
function main(): void {
	const request = readRequest();
	const start = shellStart(request);
	// The first call starts the server, which keeps its folder locked as long as it runs: never the user's project.
	const child = spawn(request.hcPath, ['connect'], { cwd: homedir(), stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
	let received = '';
	let finished = false;

	const finish = (message?: string, screenToClear = false): void => {
		if (finished) {
			return;
		}
		finished = true;
		clearTimeout(timer);
		if (screenToClear) {
			process.stdout.write(clearScreen);
		}
		if (message !== undefined) {
			console.log(message);
		}
		child.kill();
		process.exit(0);
	};

	const handleReply = (line: string): void => {
		let reply: RunReply;
		try {
			reply = JSON.parse(line) as RunReply;
		} catch {
			finish('hc sent a reply that is not JSON');
			return;
		}
		if (reply.error === undefined) {
			finish();
		} else if (reply.error.data?.kind === 'name_taken') {
			// The shell is still alive and shown by hc attach, so only the screen is cleared.
			finish(undefined, true);
		} else {
			finish(reply.error.message);
		}
	};

	const timer = setTimeout(() => finish('hc did not answer in 15 seconds'), replyTimeoutMs);
	child.on('error', error => finish(error.message));
	child.stdout.on('data', (chunk: Buffer) => {
		received += chunk.toString('utf8');
		const newline = received.indexOf('\n');
		if (newline !== -1) {
			handleReply(received.slice(0, newline));
		}
	});

	const run = {
		jsonrpc: '2.0',
		id: 1,
		method: 'terminal.run',
		params: {
			name: request.name,
			argv: start.argv,
			line: start.line,
			cwd: process.cwd(),
			env: shellEnvironment(process.env, start.env),
			no_parent: true,
			size: terminalSize(),
		},
	};
	child.stdin.write(`${JSON.stringify(run)}\n`);
}

try {
	main();
} catch (error) {
	console.log(error instanceof Error ? error.message : String(error));
	process.exit(0);
}
