/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// One shell that the server keeps alive: the shell process (node-pty), a copy of its screen (a headless xterm), and at
// most one viewer that sees it. The shell outlives its viewers. While no viewer is there, the copy answers the shell's
// queries (ConPTY asks for the cursor position at start and waits), so a detached shell never hangs.

import * as os from 'node:os';
import { SerializeAddon } from '@xterm/addon-serialize';
import { Terminal } from '@xterm/headless';
import * as nodePty from 'node-pty';
import { decodeCwdReport } from './savedFolders.ts';
import { encodeFrame, FrameType, type ExitNotice, type ScreenReply } from './protocol.ts';

const scrollbackLines = 10_000;

/** Something that shows the terminal: a connection, to the server. */
export interface Viewer {
	/** Sends one frame. Returns false when the viewer lags: it holds more than it has read. */
	send(frame: Buffer): boolean;
	/** Closes the connection after what was sent. */
	close(): void;
}

/** Who sees the terminal. A viewer first primes (gets the screen), and only then gets live output. */
type ViewerState =
	| { readonly kind: 'none' }
	| { readonly kind: 'priming'; readonly viewer: Viewer; readonly pending: string[] }
	| { readonly kind: 'live'; readonly viewer: Viewer };

/** What it takes to start the shell process. */
export interface ShellProcess {
	readonly file: string;
	/** Arguments, or a finished command line (Windows). */
	readonly args: string[] | string;
	readonly cwd: string;
	readonly env: Readonly<Record<string, string>>;
}

/** One kept shell. */
export class KeptTerminal {
	private readonly pty: nodePty.IPty;
	private readonly headless: Terminal;
	private readonly serializer = new SerializeAddon();
	private state: ViewerState = { kind: 'none' };
	private currentCols: number;
	private currentRows: number;
	private isGone = false;
	private lastFolder: string;
	/** Whether the shell is paused because the viewer lags. Never true while no viewer is there. */
	private isPaused = false;

	/**
	 * Starts the shell.
	 * @param name The name viewers use.
	 * @param shell How to start the process.
	 * @param cols Columns of the first screen.
	 * @param rows Rows of the first screen.
	 * @param onGone Called once, when the shell has exited and nobody needs the terminal any more.
	 * @param onFolder Called with the folder each time the shell reports one (shell integration, OSC 633 Cwd).
	 */
	constructor(
		readonly name: string,
		shell: ShellProcess,
		cols: number,
		rows: number,
		private readonly onGone: (terminal: KeptTerminal) => void,
		private readonly onFolder: (folder: string) => void,
	) {
		this.currentCols = cols;
		this.currentRows = rows;
		this.lastFolder = shell.cwd;
		this.pty = nodePty.spawn(shell.file, shell.args, {
			name: 'xterm-256color',
			cols,
			rows,
			cwd: shell.cwd,
			env: { ...shell.env },
			useConptyDll: true,
		});
		this.headless = new Terminal({
			cols,
			rows,
			scrollback: scrollbackLines,
			allowProposedApi: true,
			windowsPty: { backend: 'conpty', buildNumber: windowsBuildNumber() },
		});
		this.headless.loadAddon(this.serializer);
		this.headless.parser.registerOscHandler(633, data => this.reportFolder(data));
		this.headless.onData(answer => this.answerShell(answer));
		this.pty.onData(output => this.receiveOutput(output));
		this.pty.onExit(({ exitCode }) => this.handleExit(exitCode));
	}

	/** The process id of the shell. */
	get pid(): number {
		return this.pty.pid;
	}

	/** The last folder the shell reported, else the folder it started in. */
	get folder(): string {
		return this.lastFolder;
	}

	/** Columns of the screen now. */
	get cols(): number {
		return this.currentCols;
	}

	/** Rows of the screen now. */
	get rows(): number {
		return this.currentRows;
	}

	/** Whether a viewer is attached, primed or live. */
	get hasViewer(): boolean {
		return this.state.kind !== 'none';
	}

	/**
	 * Shows the terminal to a viewer. A viewer that was there is told it was taken, and closed.
	 * @param viewer The new viewer.
	 * @param cols Columns of the viewer's window.
	 * @param rows Rows of the viewer's window.
	 * @param history Lines of scrollback to send with the screen.
	 */
	attach(viewer: Viewer, cols: number, rows: number, history: number): void {
		if (cols !== this.currentCols || rows !== this.currentRows) {
			this.resize(cols, rows);
		}
		this.dismissViewer({ reason: 'taken' });
		const priming: ViewerState = { kind: 'priming', viewer, pending: [] };
		this.state = priming;
		// An empty write completes after everything written before it is parsed: the screen is then up to date.
		this.headless.write('', () => this.finishPriming(priming, history));
	}

	/**
	 * Sends what the viewer typed to the shell.
	 * @param data The text of the keys.
	 */
	input(data: string): void {
		if (!this.isGone) {
			this.pty.write(data);
		}
	}

	/**
	 * Changes the size of the shell and of its screen copy.
	 * @param cols New columns.
	 * @param rows New rows.
	 */
	resize(cols: number, rows: number): void {
		if (this.isGone) {
			return;
		}
		this.currentCols = cols;
		this.currentRows = rows;
		this.headless.resize(cols, rows);
		this.pty.resize(cols, rows);
	}

	/**
	 * Whether the terminal is shown to this viewer now. A viewer that was taken is not: what it still sends is ignored.
	 * @param viewer The viewer to check.
	 */
	isShownTo(viewer: Viewer): boolean {
		return this.state.kind !== 'none' && this.state.viewer === viewer;
	}

	/**
	 * Lets a viewer go. Only the current viewer can: a viewer that was taken has nothing to detach.
	 * @param viewer The viewer that left.
	 */
	detach(viewer: Viewer): void {
		if (this.isShownTo(viewer)) {
			this.state = { kind: 'none' };
			this.resumeShell();
		}
	}

	/**
	 * The viewer's connection can take more again: lets the shell run on.
	 * @param viewer The viewer whose connection drained.
	 */
	drained(viewer: Viewer): void {
		if (this.isShownTo(viewer)) {
			this.resumeShell();
		}
	}

	/** Ends the shell. The exit is reported to the viewer like any other. */
	kill(): void {
		if (!this.isGone) {
			this.pty.kill();
		}
	}

	/** The visible rows and the scrollback as text, with trailing spaces trimmed. */
	screenText(): ScreenReply {
		const buffer = this.headless.buffer.active;
		const lines: string[] = [];
		for (let index = 0; index < buffer.length; index++) {
			lines.push(buffer.getLine(index)?.translateToString(true) ?? '');
		}
		return { lines, cols: this.currentCols, rows: this.currentRows };
	}

	/** Passes on a reported folder. Returns false: the report is left to the parser's other handlers. */
	private reportFolder(data: string): boolean {
		const folder = decodeCwdReport(data);
		if (folder !== undefined) {
			this.lastFolder = folder;
			this.onFolder(folder);
		}
		return false;
	}

	/** Sends the screen, then what the shell wrote while it was being made, and goes live. */
	private finishPriming(priming: ViewerState, history: number): void {
		if (this.state !== priming || priming.kind !== 'priming' || this.isGone) {
			return;
		}
		priming.viewer.send(encodeFrame(FrameType.Screen, this.serializer.serialize({ scrollback: history })));
		for (const output of priming.pending) {
			priming.viewer.send(encodeFrame(FrameType.Output, output));
		}
		this.state = { kind: 'live', viewer: priming.viewer };
	}

	/** What the screen copy says back to the shell: only while no viewer is there, a viewer's terminal answers otherwise. */
	private answerShell(answer: string): void {
		if (this.state.kind === 'none' && !this.isGone) {
			this.pty.write(answer);
		}
	}

	/** Shell output goes to the screen copy always, and to the viewer when it is live. */
	private receiveOutput(output: string): void {
		this.headless.write(output);
		if (this.state.kind === 'live') {
			const isKeepingUp = this.state.viewer.send(encodeFrame(FrameType.Output, output));
			if (!isKeepingUp && !this.isPaused && !this.isGone) {
				this.isPaused = true;
				this.pty.pause();
			}
		} else if (this.state.kind === 'priming') {
			this.state.pending.push(output);
		}
	}

	/** The shell ended: tell the viewer, free the screen copy, and tell the server to forget the terminal. */
	private handleExit(code: number): void {
		this.isGone = true;
		this.dismissViewer({ reason: 'exited', code });
		this.headless.dispose();
		this.onGone(this);
	}

	/** Lets a paused shell run on. */
	private resumeShell(): void {
		if (this.isPaused) {
			this.isPaused = false;
			if (!this.isGone) {
				this.pty.resume();
			}
		}
	}

	/** Tells the current viewer why it must go, closes it, and leaves no viewer. */
	private dismissViewer(notice: ExitNotice): void {
		if (this.state.kind === 'none') {
			return;
		}
		const { viewer } = this.state;
		this.state = { kind: 'none' };
		this.resumeShell();
		viewer.send(encodeFrame(FrameType.Exit, JSON.stringify(notice)));
		viewer.close();
	}
}

/** The Windows build number, which the screen copy needs to follow ConPTY's way of wrapping lines. */
function windowsBuildNumber(): number {
	return Number(os.release().split('.')[2]);
}
