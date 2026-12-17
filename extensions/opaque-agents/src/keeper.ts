/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// Runs the agents engine for as long as any Opaque window uses it. It is a small program of its own, so closing the
// window that started the engine does not stop the agents of another window. Every window holds one connection to it;
// when the last connection ends, also after a crash, the engine stops a few seconds later. Nothing stays behind.

import { spawn, spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { createServer } from 'node:net';

const [address, graceText, program, ...args] = process.argv.slice(2);
const graceMs = Number(graceText);

let holders = 0;
let ending: NodeJS.Timeout | undefined;

const server = createServer(holder => {
	holders++;
	clearTimeout(ending);
	holder.on('error', () => undefined);
	holder.on('close', () => {
		holders--;
		endWhenUnused();
	});
	holder.resume();
});

function endWhenUnused(): void {
	if (holders === 0) {
		clearTimeout(ending);
		ending = setTimeout(end, graceMs);
	}
}

let engine: ReturnType<typeof spawn> | undefined;

/** Stops the engine with the agents and terminals it started. */
function end(): void {
	if (engine?.pid !== undefined && engine.exitCode === null) {
		if (process.platform === 'win32') {
			spawnSync('taskkill', ['/pid', String(engine.pid), '/T', '/F'], { windowsHide: true });
		} else {
			engine.kill('SIGTERM');
		}
	}
	process.exit();
}

// A second keeper finds the address in use and leaves: the first one already runs the engine.
server.on('error', () => process.exit());
server.listen(address, () => {
	engine = spawn(process.execPath, [program, ...args], { stdio: 'ignore', windowsHide: true });
	engine.on('error', () => process.exit(1));
	engine.on('exit', () => process.exit());
	endWhenUnused();
});

if (process.platform !== 'win32') {
	process.on('exit', () => rmSync(address, { force: true }));
}
