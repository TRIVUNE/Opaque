/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The terminal server: it keeps shells alive (keptTerminal.ts) and shows each to one viewer at a time over a named
// pipe. It writes server.json (pipe, key, pid) when it listens; every connection must prove it knows the key.

import * as crypto from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as path from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { shellEnvironment, shellStart } from '../hc/shellStart.ts';
import { measureProcessTrees } from './processMemory.ts';
import { KeptTerminal, type Viewer } from './keptTerminal.ts';
import { SavedFolders } from './savedFolders.ts';
import {
	encodeFrame, FrameReader, FrameType, parseControl, parseHello, parseResize, parseStartRequest,
	type ControlRequest, type CreateRequest, type ExitNotice, type Frame, type Hello, type ListReply, type ScreenReply,
} from './protocol.ts';

const defaultIdleMs = 5 * 60 * 1000;
/** A viewer whose socket holds more than this many unwritten bytes is lagging: its shell is paused. */
const maxViewerBacklogBytes = 1024 * 1024;

/** What the server needs to run. */
export interface TerminalServerOptions {
	readonly pipeName: string;
	/** The folder for server.json. */
	readonly stateDir: string;
	/** How long the server waits with no terminal and no connection before it exits. */
	readonly idleMs?: number;
	/** Ends the process. */
	readonly exit: (code: number) => void;
}

/** What a connection is, known from its first frame. */
type ConnectionState =
	| { readonly kind: 'new' }
	| { readonly kind: 'viewer'; readonly terminal: KeptTerminal }
	| { readonly kind: 'control' };

/** The server. */
export class TerminalServer {
	private readonly terminals = new Map<string, KeptTerminal>();
	private readonly server: net.Server;
	private readonly key = crypto.randomBytes(32).toString('hex');
	private readonly idleMs: number;
	/** Loaded when the server starts, before it listens. */
	private savedFolders: SavedFolders | undefined;
	private connectionCount = 0;
	private idleTimer: NodeJS.Timeout | undefined;

	/**
	 * @param options Where to listen and write, and how to end.
	 */
	constructor(private readonly options: TerminalServerOptions) {
		this.idleMs = options.idleMs ?? defaultIdleMs;
		this.server = net.createServer(socket => this.accept(socket));
	}

	/**
	 * Listens on the pipe and, once that worked, writes server.json.
	 * @returns A promise that rejects when the pipe cannot be listened on (code EADDRINUSE: another server owns it).
	 */
	async start(): Promise<void> {
		this.savedFolders = await SavedFolders.load(this.options.stateDir);
		const pipe = `\\\\.\\pipe\\${this.options.pipeName}`;
		return new Promise((resolve, reject) => {
			this.server.once('error', reject);
			this.server.listen(pipe, () => {
				this.server.off('error', reject);
				this.writeServerFile(pipe).then(() => {
					this.updateIdleTimer();
					resolve();
				}, reject);
			});
		});
	}

	/** Writes server.json in one step: a temporary file in the same folder, then a rename. */
	private async writeServerFile(pipe: string): Promise<void> {
		await fs.mkdir(this.options.stateDir, { recursive: true });
		const target = path.join(this.options.stateDir, 'server.json');
		const temporary = `${target}.${process.pid}.tmp`;
		await fs.writeFile(temporary, JSON.stringify({ pipe, key: this.key, pid: process.pid }));
		await fs.rename(temporary, target);
	}

	/** Takes a new connection. */
	private accept(socket: net.Socket): void {
		this.connectionCount++;
		this.updateIdleTimer();
		const reader = new FrameReader();
		// Keeps a character that the viewer's input split over two frames until its last byte arrives.
		const inputDecoder = new StringDecoder('utf8');
		let state: ConnectionState = { kind: 'new' };
		const viewer: Viewer = {
			send: frame => {
				socket.write(frame);
				return socket.writableLength <= maxViewerBacklogBytes;
			},
			close: () => { socket.end(); },
		};
		socket.on('drain', () => {
			if (state.kind === 'viewer') {
				state.terminal.drained(viewer);
			}
		});
		const handle = (frame: Frame): void => {
			state = this.handleFrame(state, frame, viewer, inputDecoder, socket);
		};
		socket.on('data', chunk => {
			try {
				reader.push(chunk).forEach(handle);
			} catch {
				socket.destroy();
			}
		});
		socket.on('error', () => socket.destroy());
		socket.on('close', () => {
			if (state.kind === 'viewer') {
				state.terminal.detach(viewer);
			}
			this.connectionCount--;
			this.updateIdleTimer();
		});
	}

	/**
	 * Handles one frame and returns what the connection is afterwards.
	 * A frame that is not allowed closes the connection.
	 */
	private handleFrame(state: ConnectionState, frame: Frame, viewer: Viewer, inputDecoder: StringDecoder, socket: net.Socket): ConnectionState {
		try {
			switch (state.kind) {
				case 'new':
					return this.handleFirstFrame(frame, viewer, socket);
				case 'viewer':
					this.handleViewerFrame(state.terminal, viewer, inputDecoder, frame);
					return state;
				case 'control':
					this.handleControlFrame(frame, socket);
					return state;
			}
		} catch {
			socket.destroy();
			return state;
		}
	}

	/** The first frame must be a Hello or a Control with the right key. */
	private handleFirstFrame(frame: Frame, viewer: Viewer, socket: net.Socket): ConnectionState {
		if (frame.type === FrameType.Hello) {
			const hello = parseHello(frame.payload);
			this.requireKey(hello.key);
			const terminal = this.findOrCreate(hello);
			if (terminal === undefined) {
				sendExit(viewer, { reason: 'missing' });
				viewer.close();
				return { kind: 'new' };
			}
			terminal.attach(viewer, hello.cols, hello.rows, hello.history);
			return { kind: 'viewer', terminal };
		}
		if (frame.type === FrameType.Control) {
			this.answerControl(parseControl(frame.payload), socket);
			return { kind: 'control' };
		}
		throw new Error('The first frame must be a Hello or a Control.');
	}

	/** Input and Resize are what a viewer may send, and only while the terminal is shown to it. */
	private handleViewerFrame(terminal: KeptTerminal, viewer: Viewer, inputDecoder: StringDecoder, frame: Frame): void {
		if (!terminal.isShownTo(viewer)) {
			return;
		}
		if (frame.type === FrameType.Input) {
			terminal.input(inputDecoder.write(frame.payload));
		} else if (frame.type === FrameType.Resize) {
			const size = parseResize(frame.payload);
			terminal.resize(size.cols, size.rows);
		}
	}

	/** A control connection stays open for more requests. */
	private handleControlFrame(frame: Frame, socket: net.Socket): void {
		if (frame.type !== FrameType.Control) {
			throw new Error('Only Control frames are allowed on a control connection.');
		}
		this.answerControl(parseControl(frame.payload), socket);
	}

	/** Throws unless the key is the server's key. */
	private requireKey(candidate: string): void {
		const given = Buffer.from(candidate, 'utf8');
		const expected = Buffer.from(this.key, 'utf8');
		if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
			throw new Error('Wrong key.');
		}
	}

	/** Finds the named terminal, or starts it when the Hello says how. */
	private findOrCreate(hello: Hello): KeptTerminal | undefined {
		const existing = this.terminals.get(hello.name);
		if (existing !== undefined || hello.create === undefined) {
			return existing;
		}
		const terminal = this.startTerminal(hello.name, hello.create, hello.cols, hello.rows);
		this.terminals.set(hello.name, terminal);
		this.updateIdleTimer();
		return terminal;
	}

	/** Starts a shell the way hc's start program does: the same arguments, the same environment. */
	private startTerminal(name: string, create: CreateRequest, cols: number, rows: number): KeptTerminal {
		const request = parseStartRequest(create.env);
		const start = shellStart({ hcPath: '', name, executable: request.executable, args: request.args, scriptsFolder: request.scriptsFolder });
		const env = shellEnvironment(create.env, start.env);
		const isLine = start.line !== undefined;
		const file = isLine ? request.executable : start.argv?.[0] ?? request.executable;
		const args = isLine ? request.args as string : start.argv?.slice(1) ?? [];
		return new KeptTerminal(name, { file, args: [...args], cwd: this.savedFolders?.folderOf(name) ?? create.cwd, env }, cols, rows, gone => this.forget(gone), folder => this.savedFolders?.set(name, folder));
	}

	/** Removes a terminal whose shell has exited. */
	private forget(terminal: KeptTerminal): void {
		if (this.terminals.get(terminal.name) === terminal) {
			this.terminals.delete(terminal.name);
		}
		this.updateIdleTimer();
	}

	/** Checks the key, runs the request and writes the reply. */
	private answerControl(request: ControlRequest, socket: net.Socket): void {
		this.requireKey(request.key);
		if (request.op === 'list' && request.details === true) {
			void this.listWithDetails().then(reply => writeReply(socket, reply));
			return;
		}
		const reply = this.runControl(request);
		writeReply(socket, reply, () => {
			if (request.op === 'quit') {
				this.exitAfterSaving();
			}
		});
	}

	/** The list with each shell's folder and the memory of the shell and everything it runs. */
	private async listWithDetails(): Promise<ListReply> {
		const terminals = [...this.terminals.values()];
		const memory = await measureProcessTrees(terminals.map(terminal => terminal.pid));
		return { terminals: terminals.map(terminal => ({ ...describeTerminal(terminal), cwd: terminal.folder, memoryBytes: memory.get(terminal.pid) ?? null })) };
	}

	/** Runs a control request. A failure is a reply `{ error }`, not an exception. */
	private runControl(request: ControlRequest): ListReply | ScreenReply | { ok: true } | { error: string } {
		switch (request.op) {
			case 'list':
				return { terminals: [...this.terminals.values()].map(describeTerminal) };
			case 'screen': {
				const terminal = this.terminals.get(request.name);
				return terminal === undefined ? { error: `No terminal named ${request.name}.` } : terminal.screenText();
			}
			case 'kill': {
				const terminal = this.terminals.get(request.name);
				if (terminal === undefined) {
					return { error: `No terminal named ${request.name}.` };
				}
				this.forget(terminal);
				// The user closed the terminal: its folder is not needed again. A shell that exits by itself keeps its entry (Windows kills shells at shutdown).
				this.savedFolders?.remove(request.name);
				terminal.kill();
				return { ok: true };
			}
			case 'quit':
				this.terminals.forEach(terminal => terminal.kill());
				this.terminals.clear();
				return { ok: true };
		}
	}

	/** Saves the folders that are waiting to be saved, then ends the process. */
	private exitAfterSaving(): void {
		void Promise.resolve(this.savedFolders?.flush()).then(() => this.options.exit(0));
	}

	/** With no terminal and no connection the server waits `idleMs`, then exits. Any change starts the wait again. */
	private updateIdleTimer(): void {
		clearTimeout(this.idleTimer);
		this.idleTimer = undefined;
		if (this.terminals.size === 0 && this.connectionCount === 0) {
			this.idleTimer = setTimeout(() => this.exitAfterSaving(), this.idleMs);
		}
	}
}

function describeTerminal(terminal: KeptTerminal): ListReply['terminals'][number] {
	return { name: terminal.name, pid: terminal.pid, cols: terminal.cols, rows: terminal.rows, viewer: terminal.hasViewer };
}

function writeReply(socket: net.Socket, reply: object, onWritten?: () => void): void {
	if (socket.destroyed) {
		return;
	}
	socket.write(encodeFrame(FrameType.ControlReply, JSON.stringify(reply)), onWritten);
}

/** Sends an Exit frame. */
function sendExit(viewer: Viewer, notice: ExitNotice): void {
	viewer.send(encodeFrame(FrameType.Exit, JSON.stringify(notice)));
}
