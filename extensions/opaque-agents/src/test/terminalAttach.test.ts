/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// Tests of the native attach program (terminalServer/attach.c, built to dist/opaque-attach.exe by `node esbuild.mts`).
// Most tests play the server themselves: this process listens on the pipe and writes server.json with its own pid.
// The last two run the real server, started by the attach program, on Opaque's Electron as Node.

import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';
import * as fs from 'node:fs';
import * as net from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import { after, describe, test } from 'node:test';
import { encodeFrame, FrameReader, FrameType, type Frame } from '../terminalServer/protocol.ts';

const extensionDir = path.join(import.meta.dirname, '..', '..');
const attachProgram = path.join(extensionDir, 'dist', 'opaque-attach.exe');
const serverFile = path.join(extensionDir, 'dist', 'terminalServer.js');
const electron = path.join(extensionDir, '..', '..', '.build', 'electron', 'Opaque.exe');
const powerShell = 'C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
const key = 'ab'.repeat(32);
const timeoutMs = 30_000;
const skipReason = process.platform === 'win32' && fs.existsSync(attachProgram) && fs.existsSync(electron) ? undefined : 'dist/opaque-attach.exe or Opaque.exe is missing';
const realServerSkip = skipReason ?? (fs.existsSync(electron) && fs.existsSync(serverFile) ? undefined : 'Opaque.exe or dist/terminalServer.js is missing');

const folders: string[] = [];
let pipeCount = 0;

/** A fresh pipe name and state folder. */
function newPlace(): { readonly pipe: string; readonly state: string } {
	const state = fs.mkdtempSync(path.join(os.tmpdir(), 'opaque-attach-test-'));
	folders.push(state);
	return { pipe: `opaque-attach-test-${process.pid}-${pipeCount++}`, state };
}

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitFor<T>(what: string, check: () => T | undefined | false, ms = 10_000): Promise<T> {
	const deadline = Date.now() + ms;
	while (Date.now() < deadline) {
		const result = check();
		if (result !== undefined && result !== false) {
			return result;
		}
		await sleep(25);
	}
	throw new Error(`Timed out waiting for ${what}.`);
}

/** A server played by the test: it records what the attach program sends and lets the test answer. */
class FakeServer {
	readonly frames: Frame[] = [];
	receivedBytes = 0;
	socket: net.Socket | undefined;
	private readonly server: net.Server;
	readonly pipe: string;

	constructor(pipe: string) {
		this.pipe = pipe;
		this.server = net.createServer(socket => {
			this.socket = socket;
			const reader = new FrameReader();
			socket.on('data', chunk => {
				this.receivedBytes += chunk.length;
				this.frames.push(...reader.push(chunk));
			});
			socket.on('error', () => { });
		});
	}

	listen(): Promise<void> {
		return new Promise(resolve => this.server.listen(`\\\\.\\pipe\\${this.pipe}`, resolve));
	}

	send(type: FrameType, payload: string | Uint8Array): void {
		this.socket?.write(encodeFrame(type, payload));
	}

	close(): void {
		this.socket?.destroy();
		this.server.close();
	}
}

/** Writes server.json as server.ts does. */
function writeServerFile(state: string, pid: number): void {
	fs.writeFileSync(path.join(state, 'server.json'), JSON.stringify({ pipe: 'unused', key, pid }));
}

/** Runs the attach program with pipes for stdin and stdout (no console, so its size is 80 by 24). */
function runAttach(args: string[], env: NodeJS.ProcessEnv = process.env, cwd = os.tmpdir()): { child: ChildProcessWithoutNullStreams; output: () => string; exited: Promise<number> } {
	const child = spawn(attachProgram, args, { env, cwd, windowsHide: true });
	let output = '';
	child.stdout.on('data', (chunk: Buffer) => { output += chunk.toString('utf8'); });
	const exited = new Promise<number>(resolve => child.on('exit', code => resolve(code ?? -1)));
	return { child, output: () => output, exited };
}

function attachArgs(place: { pipe: string; state: string }, name: string): string[] {
	return ['--pipe', place.pipe, '--state', place.state, '--name', name, '--history', '100', '--node', electron, '--server', serverFile];
}

/** Sends one control request to a real server and returns its reply. */
async function control(pipe: string, request: object): Promise<string> {
	const socket = net.connect(`\\\\.\\pipe\\${pipe}`);
	const reader = new FrameReader();
	socket.write(encodeFrame(FrameType.Control, JSON.stringify(request)));
	return new Promise((resolve, reject) => {
		socket.on('data', chunk => {
			const reply = reader.push(chunk).find(frame => frame.type === FrameType.ControlReply);
			if (reply !== undefined) {
				socket.end();
				resolve(reply.payload.toString('utf8'));
			}
		});
		socket.on('error', reject);
	});
}

function isAlive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
}

function readServerFile(state: string): { readonly key: string; readonly pid: number } {
	return JSON.parse(fs.readFileSync(path.join(state, 'server.json'), 'utf8')) as { key: string; pid: number };
}

after(() => {
	for (const folder of folders) {
		fs.rmSync(folder, { recursive: true, force: true });
	}
});

describe('opaque-attach', { skip: skipReason }, () => {
	test('the Hello carries the key, the size, the folder and the whole environment', { timeout: timeoutMs }, async () => {
		const place = newPlace();
		const fake = new FakeServer(place.pipe);
		await fake.listen();
		writeServerFile(place.state, process.pid);
		const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'opaque-attach-cwd-é-'));
		folders.push(cwd);
		const value = 'café "quoted" back\\slash\ttab ✓';
		const attach = runAttach(attachArgs(place, 'hello-name'), { ...process.env, OPAQUE_TEST_VALUE: value }, cwd);

		const hello = await waitFor('the Hello', () => fake.frames.find(frame => frame.type === FrameType.Hello));
		const parsed = JSON.parse(hello.payload.toString('utf8')) as { key: string; name: string; cols: number; rows: number; history: number; create: { cwd: string; env: Record<string, string> } };
		assert.deepStrictEqual(
			{ key: parsed.key, name: parsed.name, cols: parsed.cols, rows: parsed.rows, history: parsed.history, cwd: parsed.create.cwd, value: parsed.create.env.OPAQUE_TEST_VALUE, driveEntries: Object.keys(parsed.create.env).filter(name => name.startsWith('=')) },
			{ key, name: 'hello-name', cols: 80, rows: 24, history: 100, cwd, value, driveEntries: [] },
		);
		fake.send(FrameType.Exit, JSON.stringify({ reason: 'exited', code: 0 }));
		await attach.exited;
		fake.close();
	});

	test('output is shown without CSI ?9001h/l, also when cut between frames, and the shell\'s exit code is passed on', { timeout: timeoutMs }, async () => {
		const place = newPlace();
		const fake = new FakeServer(place.pipe);
		await fake.listen();
		writeServerFile(place.state, process.pid);
		const attach = runAttach(attachArgs(place, 'output'));
		await waitFor('the Hello', () => fake.frames.length > 0);

		fake.send(FrameType.Output, 'a\x1b[?90');
		fake.send(FrameType.Output, '01hb\x1b[?9001lc\x1b[?25l');
		fake.send(FrameType.Exit, JSON.stringify({ reason: 'exited', code: 7 }));

		assert.deepStrictEqual({ code: await attach.exited, output: attach.output() }, { code: 7, output: 'abc\x1b[?25l' });
		fake.close();
	});

	test('every key goes to the server, Ctrl+\\ too (closing Opaque is the only detach)', { timeout: timeoutMs }, async () => {
		const place = newPlace();
		const fake = new FakeServer(place.pipe);
		await fake.listen();
		writeServerFile(place.state, process.pid);
		const attach = runAttach(attachArgs(place, 'keys'));
		await waitFor('the Hello', () => fake.frames.length > 0);

		attach.child.stdin.write('dir\r\x1c');
		const input = () => Buffer.concat(fake.frames.filter(frame => frame.type === FrameType.Input).map(frame => frame.payload)).toString('utf8');
		await waitFor('the input', () => input().includes('\x1c'));
		fake.send(FrameType.Exit, JSON.stringify({ reason: 'exited', code: 0 }));

		assert.deepStrictEqual({ input: input(), code: await attach.exited }, { input: 'dir\r\x1c', code: 0 });
		fake.close();
	});

	test('a server that cannot start writes its reason to server.log', { timeout: timeoutMs }, async () => {
		const place = newPlace();
		const args = attachArgs(place, 'broken');
		args[args.indexOf('--server') + 1] = path.join(place.state, 'missing-server.js');
		const attach = runAttach(args);

		const code = await attach.exited;
		const log = fs.readFileSync(path.join(place.state, 'server.log'), 'utf8');
		assert.deepStrictEqual({ code, toldWhere: attach.output().includes('server.log'), reason: log.includes('missing-server.js') }, { code: 1, toldWhere: true, reason: true });
	});

	test('a frame longer than 16 MiB ends the attach with a message, not a crash', { timeout: timeoutMs }, async () => {
		const place = newPlace();
		const fake = new FakeServer(place.pipe);
		await fake.listen();
		writeServerFile(place.state, process.pid);
		const attach = runAttach(attachArgs(place, 'long'));
		await waitFor('the Hello', () => fake.frames.length > 0);

		const header = Buffer.alloc(5);
		header[0] = FrameType.Output;
		header.writeUInt32LE(0xffffffff, 1);
		fake.socket?.write(header);

		assert.deepStrictEqual({ code: await attach.exited, tooLong: attach.output().includes('too long') }, { code: 1, tooLong: true });
		fake.close();
	});

	test('a pipe owned by another process than server.json names gets no key', { timeout: timeoutMs }, async () => {
		const place = newPlace();
		const fake = new FakeServer(place.pipe);
		await fake.listen();
		writeServerFile(place.state, process.pid + 4);
		const attach = runAttach(attachArgs(place, 'squatted'));

		const code = await attach.exited;
		assert.deepStrictEqual({ code, received: fake.receivedBytes, refused: attach.output().includes('not Opaque') }, { code: 1, received: 0, refused: true });
		fake.close();
	});

	test('kill sends a kill request with the key; with no server it does nothing', { timeout: timeoutMs }, async () => {
		const place = newPlace();
		const fake = new FakeServer(place.pipe);
		await fake.listen();
		writeServerFile(place.state, process.pid);
		const kill = runAttach(['--pipe', place.pipe, '--state', place.state, '--kill', 'gone']);
		const request = await waitFor('the kill request', () => fake.frames.find(frame => frame.type === FrameType.Control));
		fake.send(FrameType.ControlReply, JSON.stringify({ ok: true }));
		const killed = await kill.exited;
		fake.close();

		const nobody = newPlace();
		const started = Date.now();
		const noServer = await runAttach(['--pipe', nobody.pipe, '--state', nobody.state, '--kill', 'gone']).exited;

		assert.deepStrictEqual(
			{ request: JSON.parse(request.payload.toString('utf8')) as object, killed, noServer, fast: Date.now() - started < 2000 },
			{ request: { key, op: 'kill', name: 'gone' }, killed: 0, noServer: 0, fast: true },
		);
	});

	test('--list --out writes the reply to the file; with no server it writes an empty list and starts nothing', { timeout: timeoutMs }, async () => {
		const place = newPlace();
		const fake = new FakeServer(place.pipe);
		await fake.listen();
		writeServerFile(place.state, process.pid);
		const outFile = path.join(place.state, 'list.json');
		const reply = JSON.stringify({ terminals: [{ name: 'a', pid: 1, cols: 80, rows: 24, viewer: false, cwd: 'C:\\x', memoryBytes: 5 }] });
		const list = runAttach(['--pipe', place.pipe, '--state', place.state, '--list', '--out', outFile]);
		const request = await waitFor('the list request', () => fake.frames.find(frame => frame.type === FrameType.Control));
		fake.send(FrameType.ControlReply, reply);
		const listed = await list.exited;
		fake.close();

		const nobody = newPlace();
		const emptyFile = path.join(nobody.state, 'list.json');
		const noServer = await runAttach(['--pipe', nobody.pipe, '--state', nobody.state, '--list', '--out', emptyFile]).exited;

		assert.deepStrictEqual(
			{
				request: JSON.parse(request.payload.toString('utf8')) as object, listed, written: fs.readFileSync(outFile, 'utf8'), leftover: fs.existsSync(`${outFile}.tmp`), output: list.output(),
				noServer, empty: fs.readFileSync(emptyFile, 'utf8'), started: fs.existsSync(path.join(nobody.state, 'server.json')),
			},
			{ request: { key, op: 'list', details: true }, listed: 0, written: reply, leftover: false, output: '', noServer: 0, empty: '{"terminals":[]}', started: false },
		);
	});

	test('--quit sends a quit request and waits for the reply; with no server it exits at once', { timeout: timeoutMs }, async () => {
		const place = newPlace();
		const fake = new FakeServer(place.pipe);
		await fake.listen();
		writeServerFile(place.state, process.pid);
		const quit = runAttach(['--pipe', place.pipe, '--state', place.state, '--quit']);
		const request = await waitFor('the quit request', () => fake.frames.find(frame => frame.type === FrameType.Control));
		const earlyExit = await Promise.race([quit.exited, sleep(300).then(() => 'waiting')]);
		fake.send(FrameType.ControlReply, JSON.stringify({ ok: true }));
		const quitCode = await quit.exited;
		fake.close();

		const nobody = newPlace();
		const noServer = await runAttach(['--pipe', nobody.pipe, '--state', nobody.state, '--quit']).exited;

		assert.deepStrictEqual(
			{ request: JSON.parse(request.payload.toString('utf8')) as object, earlyExit, quitCode, noServer },
			{ request: { key, op: 'quit' }, earlyExit: 'waiting', quitCode: 0, noServer: 0 },
		);
	});
});

describe('opaque-attach with the real server', { skip: realServerSkip }, () => {
	test('it starts the server when none runs, runs the shell, and kill ends it', { timeout: 60_000 }, async () => {
		const place = newPlace();
		const env = { ...process.env, OPAQUE_TERMINAL_START: JSON.stringify({ executable: powerShell, args: ['-NoLogo', '-NoProfile'] }) };
		const attach = runAttach(attachArgs(place, 'real'), env);
		attach.child.stdin.write('Write-Output (\'ok-\' + (6 * 7))\r');
		await waitFor('the shell\'s answer', () => attach.output().includes('ok-42'), 30_000);

		const kill = await runAttach(['--pipe', place.pipe, '--state', place.state, '--kill', 'real']).exited;
		const attachCode = await attach.exited;
		const server = readServerFile(place.state);
		const list = JSON.parse(await control(place.pipe, { key: server.key, op: 'list' })) as { terminals: object[] };
		await control(place.pipe, { key: server.key, op: 'quit' });

		assert.deepStrictEqual({ kill, attachEnded: attachCode !== -1, terminals: list.terminals }, { kill: 0, attachEnded: true, terminals: [] });
	});

	test('--quit ends the real server and its shells', { timeout: 60_000 }, async () => {
		const place = newPlace();
		const env = { ...process.env, OPAQUE_TERMINAL_START: JSON.stringify({ executable: powerShell, args: ['-NoLogo', '-NoProfile'] }) };
		const attach = runAttach(attachArgs(place, 'quitting'), env);
		attach.child.stdin.write('Write-Output (\'ok-\' + (6 * 7))\r');
		await waitFor('the shell\'s answer', () => attach.output().includes('ok-42'), 30_000);
		const server = readServerFile(place.state);

		const quit = await runAttach(['--pipe', place.pipe, '--state', place.state, '--quit']).exited;
		await waitFor('the server to end', () => !isAlive(server.pid), 15_000);
		await attach.exited;

		assert.equal(quit, 0);
	});

	test('the server it starts outlives the ConPTY of the terminal that started it', { timeout: 60_000 }, async () => {
		const place = newPlace();
		// node-pty is built for Electron, so a ConPTY is made by a script that Opaque's Electron runs as Node.
		const script = `
			const pty = require('node-pty');
			const term = pty.spawn(${JSON.stringify(attachProgram)}, ${JSON.stringify(attachArgs(place, 'survivor'))}, {
				cols: 80, rows: 24, useConptyDll: true,
				env: { ...process.env, OPAQUE_TERMINAL_START: ${JSON.stringify(JSON.stringify({ executable: powerShell, args: ['-NoLogo', '-NoProfile'] }))} },
			});
			let seen = '';
			term.onData(data => { seen += data; if (seen.includes('PS ')) { term.kill(); setTimeout(() => process.exit(0), 500); } });
			setTimeout(() => process.exit(2), 30000);
		`;
		const repoRoot = path.join(extensionDir, '..', '..');
		const run = spawnSync(electron, ['-e', script], { cwd: repoRoot, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, timeout: 45_000 });
		const server = readServerFile(place.state);
		await sleep(1000);
		const alive = isAlive(server.pid);
		const list = alive ? JSON.parse(await control(place.pipe, { key: server.key, op: 'list' })) as { terminals: { name: string }[] } : { terminals: [] };
		if (alive) {
			await control(place.pipe, { key: server.key, op: 'quit' });
		}

		assert.deepStrictEqual({ ptyScript: run.status, alive, names: list.terminals.map(terminal => terminal.name) }, { ptyScript: 0, alive: true, names: ['survivor'] });
	});
});
