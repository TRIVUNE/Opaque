/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// Integration test of the terminal server. node-pty is built for Electron, so the server runs as a child process of
// Opaque's Electron as Node, from the built file (run `node esbuild.mts` in this extension first).

import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as net from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import { after, afterEach, before, describe, test } from 'node:test';
import xtermHeadless from '@xterm/headless';
import { encodeFrame, FrameReader, FrameType, type ExitNotice, type Frame } from '../terminalServer/protocol.ts';

const electron = 'C:\\Users\\Rog\\Programming\\Opaque\\.build\\electron\\Opaque.exe';
const serverFile = path.join(import.meta.dirname, '..', '..', 'dist', 'terminalServer.js');
const powerShell = 'C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
const skipReason = fs.existsSync(electron) && fs.existsSync(serverFile) ? undefined : 'Opaque.exe or dist/terminalServer.js is missing';
const timeoutMs = 20_000;
const ansi = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[()][A-Z0-9]/gu;

const pipeName = `opaque-terminal-test-${process.pid}`;
const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opaque-terminal-test-'));
const shellEnvironment = Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined));
const start = { executable: powerShell, args: ['-NoLogo', '-NoProfile'] };
const create = { cwd: 'C:\\', env: { ...shellEnvironment, OPAQUE_TERMINAL_START: JSON.stringify(start) } };

let server: ChildProcess | undefined;
let key = '';

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms));
}

function plain(text: string): string {
	return text.replace(ansi, '');
}

/** Waits until `check` returns something, polling. */
async function waitFor<T>(what: string, check: () => T | undefined | false | Promise<T | undefined | false>, ms = 10_000): Promise<T> {
	const deadline = Date.now() + ms;
	while (Date.now() < deadline) {
		const result = await check();
		if (result !== undefined && result !== false) {
			return result;
		}
		await sleep(25);
	}
	throw new Error(`Timed out waiting for ${what}.`);
}

const { Terminal } = xtermHeadless;

/** A connection to the server that records every frame. A terminal of its own answers the shell's queries, as a real viewer does. */
class Client {
	readonly frames: Frame[] = [];
	isClosed = false;
	private readonly reader = new FrameReader();
	private readonly socket: net.Socket;
	private readonly terminal = new Terminal({ cols: 100, rows: 24, allowProposedApi: true });

	/** The connection itself, for a test that makes the viewer slow. */
	get connection(): net.Socket {
		return this.socket;
	}

	/** @param allowHalfOpen Keep sending after the server closed its side, as a slow viewer can. */
	constructor(allowHalfOpen = false) {
		this.terminal.onData(answer => this.send(FrameType.Input, answer));
		this.socket = net.connect({ path: `\\\\.\\pipe\\${pipeName}`, allowHalfOpen });
		this.socket.on('data', chunk => this.receive(chunk));
		this.socket.on('close', () => { this.isClosed = true; });
		this.socket.on('error', () => { this.isClosed = true; });
	}

	private receive(chunk: Buffer): void {
		for (const frame of this.reader.push(chunk)) {
			this.frames.push(frame);
			if (frame.type === FrameType.Screen || frame.type === FrameType.Output) {
				this.terminal.write(frame.payload.toString('utf8'));
			}
		}
	}

	send(type: FrameType, payload: string | Uint8Array): void {
		this.socket.write(encodeFrame(type, payload));
	}

	hello(name: string, fields: { readonly create?: boolean | object; readonly cols?: number; readonly rows?: number; readonly key?: string } = {}): void {
		this.send(FrameType.Hello, JSON.stringify({
			key: fields.key ?? key, name, cols: fields.cols ?? 100, rows: fields.rows ?? 24, history: 1000,
			...fields.create === undefined || fields.create === false ? {} : { create: fields.create === true ? create : fields.create },
		}));
	}

	/** Everything the shell showed, as text without escape sequences: the screen, then the output. */
	text(): string {
		return plain(this.frames.filter(f => f.type === FrameType.Screen || f.type === FrameType.Output).map(f => f.payload.toString('utf8')).join(''));
	}

	hasFrame(type: FrameType): boolean {
		return this.frames.some(frame => frame.type === type);
	}

	exitNotice(): Promise<ExitNotice> {
		return waitFor('an Exit frame', () => this.frames.find(f => f.type === FrameType.Exit)).then(f => JSON.parse(f.payload.toString('utf8')) as ExitNotice);
	}

	waitForText(what: string, pattern: RegExp, ms = 10_000): Promise<string> {
		return waitFor(what, () => this.text().match(pattern)?.[0], ms);
	}

	close(): void {
		this.socket.destroy();
		this.terminal.dispose();
	}
}

/** Sends one control request on a new connection and returns the reply. */
async function control<T>(request: { readonly op: string; readonly name?: string; readonly details?: boolean }, useKey = key): Promise<T> {
	const client = new Client();
	client.send(FrameType.Control, JSON.stringify({ key: useKey, ...request }));
	const frame = await waitFor('a control reply or a closed connection', () => client.frames.find(f => f.type === FrameType.ControlReply) ?? client.isClosed);
	client.close();
	if (frame === true) {
		throw new Error('The server closed the connection.');
	}
	return JSON.parse(frame.payload.toString('utf8')) as T;
}

interface ListedTerminal { name: string; pid: number; viewer: boolean }

async function listTerminals(): Promise<ListedTerminal[]> {
	return (await control<{ terminals: ListedTerminal[] }>({ op: 'list' })).terminals;
}

function isAlive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
}

function startServer(state: string, name: string, extraArgs: readonly string[] = []): ChildProcess {
	return spawn(electron, [serverFile, '--pipe', name, '--state', state, ...extraArgs], {
		env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
		stdio: 'ignore',
		windowsHide: true,
	});
}

function exitCodeOf(child: ChildProcess): Promise<number | null> {
	return new Promise(resolve => child.once('exit', code => resolve(code)));
}

/** Kills every terminal, so the next test starts clean. */
async function killAll(): Promise<void> {
	for (const terminal of await listTerminals()) {
		await control({ op: 'kill', name: terminal.name });
	}
}

/** The folders reportedFolder made, removed after the suite. */
const reportedFolders: string[] = [];

/** A folder that exists and differs from the shell's start folder. */
function reportedFolder(): string {
	const folder = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'opaque-saved-folder-')));
	reportedFolders.push(folder);
	return folder;
}

/** A PowerShell line that prints the report VS Code's shell integration prints after a prompt. */
function reportCommand(folder: string): string {
	return `Write-Host -NoNewline "$([char]27)]633;P;Cwd=${folder.replaceAll('\\', '\\\\')}$([char]7)"\r`;
}

/** What terminals.json holds now. */
function savedFolders(): Map<string, { cwd: string }> {
	try {
		const file = JSON.parse(fs.readFileSync(path.join(stateDir, 'terminals.json'), 'utf8')) as { terminals: Record<string, { cwd: string }> };
		return new Map(Object.entries(file.terminals));
	} catch {
		return new Map();
	}
}

describe('terminal server', { skip: skipReason, timeout: 120_000 }, () => {
	before(async () => {
		server = startServer(stateDir, pipeName);
		const file = path.join(stateDir, 'server.json');
		key = await waitFor('server.json', () => fs.existsSync(file) && (JSON.parse(fs.readFileSync(file, 'utf8')) as { key: string }).key, 15_000);
	});

	afterEach(killAll);

	after(async () => {
		if (server?.pid !== undefined && server.exitCode === null) {
			await control({ op: 'quit' }).catch(() => undefined);
			await Promise.race([exitCodeOf(server), sleep(5000)]);
			if (server.exitCode === null) {
				process.kill(server.pid);
			}
		}
		fs.rmSync(stateDir, { recursive: true, force: true });
		reportedFolders.forEach(folder => fs.rmSync(folder, { recursive: true, force: true }));
	});

	test('server.json holds pipe, key and pid, and a second server on the same pipe exits with code 3', { timeout: timeoutMs }, async () => {
		const info = JSON.parse(fs.readFileSync(path.join(stateDir, 'server.json'), 'utf8')) as { pipe: string; key: string; pid: number };
		const otherState = fs.mkdtempSync(path.join(os.tmpdir(), 'opaque-terminal-test-'));
		const second = startServer(otherState, pipeName);
		const code = await exitCodeOf(second);
		const wroteFile = fs.existsSync(path.join(otherState, 'server.json'));
		fs.rmSync(otherState, { recursive: true, force: true });
		assert.deepStrictEqual(
			{ pipe: info.pipe, keyLength: info.key.length, pid: info.pid === server?.pid, code, wroteFile },
			{ pipe: `\\\\.\\pipe\\${pipeName}`, keyLength: 64, pid: true, code: 3, wroteFile: false },
		);
	});

	test('a wrong key closes the connection and creates no terminal', { timeout: timeoutMs }, async () => {
		const client = new Client();
		client.hello('wrong', { create: true, key: 'f'.repeat(64) });
		await waitFor('the connection to close', () => client.isClosed);
		const reply = await control({ op: 'list' }, 'f'.repeat(64)).catch((error: Error) => error.message);
		assert.deepStrictEqual([await listTerminals(), reply], [[], 'The server closed the connection.']);
	});

	test('create shows a screen, then a prompt, and echoes input', { timeout: timeoutMs }, async () => {
		const client = new Client();
		client.hello('create', { create: true });
		await client.waitForText('a prompt', /PS [^\r\n]*>/u);
		assert.equal(client.frames[0].type, FrameType.Screen);
		client.send(FrameType.Input, 'echo one\r');
		await client.waitForText('the echo', /^one$/mu);
		client.close();
	});

	test('a new viewer gets the screen of the shell that kept running', { timeout: timeoutMs }, async () => {
		const first = new Client();
		first.hello('reattach', { create: true });
		await first.waitForText('a prompt', /PS [^\r\n]*>/u);
		first.send(FrameType.Input, 'echo one\r');
		await first.waitForText('the echo', /^one$/mu);
		first.close();
		const kept = await waitFor('the terminal without a viewer', async () => (await listTerminals()).find(t => t.name === 'reattach' && !t.viewer));
		assert.deepStrictEqual([kept.viewer, isAlive(kept.pid)], [false, true]);
		const second = new Client();
		second.hello('reattach');
		await second.waitForText('one on the screen', /^one$/mu);
		assert.equal(second.frames[0].type, FrameType.Screen);
		second.close();
	});

	test('a second viewer takes the terminal and the first is told', { timeout: timeoutMs }, async () => {
		const first = new Client();
		first.hello('taken', { create: true });
		await first.waitForText('a prompt', /PS [^\r\n]*>/u);
		const second = new Client();
		second.hello('taken');
		await second.waitForText('a prompt', /PS [^\r\n]*>/u);
		assert.deepStrictEqual(await first.exitNotice(), { reason: 'taken' });
		await waitFor('the first connection to close', () => first.isClosed);
		second.close();
	});

	test('a viewer that was taken can no longer type or resize', { timeout: timeoutMs }, async () => {
		const first = new Client(true);
		first.hello('stray', { create: true });
		await first.waitForText('a prompt', /PS [^\r\n]*>/u);
		const second = new Client();
		second.hello('stray');
		await second.waitForText('a prompt', /PS [^\r\n]*>/u);
		await first.exitNotice();
		first.send(FrameType.Input, 'echo stray\r');
		first.send(FrameType.Resize, JSON.stringify({ cols: 50, rows: 10 }));
		await sleep(1000);
		const [terminal] = await listTerminals();
		const { cols } = await control<{ cols: number }>({ op: 'screen', name: 'stray' });
		assert.deepStrictEqual({ stray: /^stray$/mu.test(second.text()), cols, viewer: terminal.viewer }, { stray: false, cols: 100, viewer: true });
		first.close();
		second.close();
	});

	test('a character split over two input frames arrives whole', { timeout: timeoutMs }, async () => {
		const client = new Client();
		client.hello('split', { create: true });
		await client.waitForText('a prompt', /PS [^\r\n]*>/u);
		const word = Buffer.from('echo café\r', 'utf8');
		const cut = word.indexOf(0xa9);
		client.send(FrameType.Input, word.subarray(0, cut));
		client.send(FrameType.Input, word.subarray(cut));
		await client.waitForText('the echo', /^café$/mu);
		client.close();
	});

	test('a server with no terminal and no connection exits after its idle time', { timeout: timeoutMs }, async () => {
		const idleState = fs.mkdtempSync(path.join(os.tmpdir(), 'opaque-terminal-test-'));
		const idle = startServer(idleState, `${pipeName}-idle`, ['--idle-ms', '300']);
		const code = await Promise.race([exitCodeOf(idle), sleep(10_000).then(() => 'still running')]);
		if (code === 'still running' && idle.pid !== undefined) {
			process.kill(idle.pid);
		}
		fs.rmSync(idleState, { recursive: true, force: true });
		assert.equal(code, 0);
	});

	test('a shell that starts with nobody attached still shows its prompt (the screen copy answers ConPTY)', { timeout: timeoutMs }, async () => {
		const early = new Client();
		early.hello('detached', { create: true });
		await sleep(30);
		early.close();
		await sleep(3000);
		const viewer = new Client();
		viewer.hello('detached');
		await viewer.waitForText('a prompt within 1 s', /PS [^\r\n]*>/u, 1000);
		viewer.close();
	});

	test('B28: after a resize the typed text sits on the prompt line and nowhere else', { timeout: timeoutMs }, async () => {
		const client = new Client();
		client.hello('b28', { create: true, cols: 98, rows: 24 });
		await client.waitForText('a prompt', /PS [^\r\n]*>/u);
		client.send(FrameType.Input, '1..40 | % { "line $_" }\r');
		await client.waitForText('the last line', /^line 40$/mu);
		client.send(FrameType.Resize, JSON.stringify({ cols: 98, rows: 31 }));
		await sleep(500);
		client.send(FrameType.Input, 'echo typed');
		const lastLine = await waitFor('typed text on the screen', async () => {
			const { lines } = await control<{ lines: string[] }>({ op: 'screen', name: 'b28' });
			const filled = lines.filter(line => line.trim() !== '');
			return filled.at(-1)?.endsWith('echo typed') ? { filled, last: filled.at(-1) } : undefined;
		});
		assert.match(lastLine.last ?? '', /^PS [^>]*> echo typed$/u);
		assert.equal(lastLine.filled.filter(line => line.includes('echo typed')).length, 1);
		client.close();
	});

	test('exit ends the shell: the viewer is told and the terminal is gone', { timeout: timeoutMs }, async () => {
		const client = new Client();
		client.hello('exits', { create: true });
		await client.waitForText('a prompt', /PS [^\r\n]*>/u);
		client.send(FrameType.Input, 'exit\r');
		assert.deepStrictEqual(await client.exitNotice(), { reason: 'exited', code: 0 });
		await waitFor('an empty list', async () => (await listTerminals()).length === 0);
	});

	test('an unknown name without create says missing', { timeout: timeoutMs }, async () => {
		const client = new Client();
		client.hello('nobody');
		assert.deepStrictEqual(await client.exitNotice(), { reason: 'missing' });
		client.close();
	});

	test('a Hello whose start request is missing closes the connection and creates no terminal', { timeout: timeoutMs }, async () => {
		const client = new Client();
		client.hello('nostart', { create: { cwd: 'C:\\', env: shellEnvironment } });
		await waitFor('the connection to close', () => client.isClosed);
		assert.deepStrictEqual(await listTerminals(), []);
	});

	// About 4.4 MB of numbered lines: unpaused, the shell needs about 12 s for them, so two screens 3 s apart differ.
	test('a viewer that reads nothing pauses its shell, and reading again resumes it', { timeout: 90_000 }, async () => {
		const client = new Client();
		client.hello('slow', { create: true });
		await client.waitForText('a prompt', /PS [^\r\n]*>/u);
		client.connection.pause();
		client.send(FrameType.Input, `1..40000 | % { "$_ " + ('x' * 100) }; 'END-' + 'MARK'\r`);
		const snapshot = async (): Promise<string> => {
			const { lines } = await control<{ lines: string[] }>({ op: 'screen', name: 'slow' });
			return lines.join('\n');
		};
		await sleep(4000);
		const early = await snapshot();
		await sleep(3000);
		const later = await snapshot();
		client.connection.resume();
		const resumed = await waitFor('END-MARK on the screen', async () => {
			const { lines } = await control<{ lines: string[] }>({ op: 'screen', name: 'slow' });
			return lines.some(line => line.includes('END-MARK')) ? true : undefined;
		}, 60_000);
		assert.deepStrictEqual([early.includes('END-MARK'), later === early, resumed], [false, true, true]);
		client.close();
	});

	test('kill ends the shell process and the terminal is gone', { timeout: timeoutMs }, async () => {
		const client = new Client();
		client.hello('killed', { create: true });
		await client.waitForText('a prompt', /PS [^\r\n]*>/u);
		const [terminal] = await listTerminals();
		assert.deepStrictEqual(await control({ op: 'kill', name: 'killed' }), { ok: true });
		await waitFor('the shell process to end', () => !isAlive(terminal.pid));
		assert.deepStrictEqual(await listTerminals(), []);
		client.close();
	});

	test('list without details has only the basic fields, so polling stays cheap', { timeout: timeoutMs }, async () => {
		const client = new Client();
		client.hello('plain', { create: true });
		await client.waitForText('a prompt', /PS [^\r\n]*>/u);
		const [terminal] = await listTerminals();
		assert.deepStrictEqual(Object.keys(terminal).sort(), ['cols', 'name', 'pid', 'rows', 'viewer']);
		client.close();
	});

	test('list with details gives the start folder, then the reported folder, and the memory of the shell', { timeout: timeoutMs }, async () => {
		const client = new Client();
		client.hello('detailed', { create: true });
		await client.waitForText('a prompt', /PS [^\r\n]*>/u);
		const listDetails = async (): Promise<{ cwd: string; memoryBytes: number | null }> => (await control<{ terminals: { cwd: string; memoryBytes: number | null }[] }>({ op: 'list', details: true })).terminals[0];
		const before = await listDetails();
		const folder = reportedFolder();
		client.send(FrameType.Input, reportCommand(folder));
		const after = await waitFor('the reported folder in the list', async () => {
			const listed = await listDetails();
			return listed.cwd === folder ? listed : undefined;
		});
		assert.deepStrictEqual(
			{ startFolder: before.cwd, reported: after.cwd, hasMemory: (after.memoryBytes ?? 0) > 1_000_000 },
			{ startFolder: 'C:\\', reported: folder, hasMemory: true },
		);
		client.close();
	});

	test('a folder the shell reports is saved in terminals.json, and kill removes it', { timeout: timeoutMs }, async () => {
		const client = new Client();
		client.hello('reports', { create: true });
		await client.waitForText('a prompt', /PS [^\r\n]*>/u);
		const folder = reportedFolder();
		client.send(FrameType.Input, reportCommand(folder));
		const saved = await waitFor('the folder in terminals.json', () => savedFolders().get('reports')?.cwd === folder ? folder : undefined);
		await control({ op: 'kill', name: 'reports' });
		const removed = await waitFor('the entry to be removed', () => savedFolders().has('reports') ? undefined : true);
		assert.deepStrictEqual([saved, removed], [folder, true]);
		client.close();
	});

	test('after a restart a shell with the same name starts in its saved folder', { timeout: 60_000 }, async () => {
		const first = new Client();
		first.hello('restarted', { create: true });
		await first.waitForText('a prompt', /PS [^\r\n]*>/u);
		const folder = reportedFolder();
		first.send(FrameType.Input, reportCommand(folder));
		await waitFor('the folder in terminals.json', () => savedFolders().get('restarted')?.cwd === folder ? folder : undefined);
		first.close();
		const old = server;
		await control({ op: 'quit' });
		if (old !== undefined) {
			await Promise.race([exitCodeOf(old), sleep(5000)]);
		}
		server = startServer(stateDir, pipeName);
		key = await waitFor('the new server.json', () => {
			const info = JSON.parse(fs.readFileSync(path.join(stateDir, 'server.json'), 'utf8')) as { key: string; pid: number };
			return info.pid === server?.pid ? info.key : undefined;
		}, 15_000);
		const second = new Client();
		second.hello('restarted', { create: true });
		await second.waitForText('a prompt', /PS [^\r\n]*>/u);
		second.send(FrameType.Input, '\'CWD-IS[\' + (Get-Location).Path + \']\'\r');
		const shown = await second.waitForText('the folder', /CWD-IS\[[^\]]*\](?=\r?\n)/u);
		assert.equal(shown, `CWD-IS[${folder}]`);
		second.close();
	});
});
