/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The relay between the Agents webview and the `hc` connection: the webview's messages become calls and frames,
// and the connection's output and events become messages to the webview. This module does not import `vscode`.

import type { Faces } from './faces.ts';
import type { Disposable, HcStream } from './hc/connection.ts';

/** Messages from the webview to the extension. */
export type WebviewMessage =
	| { readonly type: 'attach'; readonly paneId: string; readonly address: string; readonly cols: number; readonly rows: number }
	| { readonly type: 'input'; readonly paneId: string; readonly bytes: ArrayBuffer | ArrayBufferView }
	| { readonly type: 'reply'; readonly paneId: string; readonly bytes: ArrayBuffer | ArrayBufferView }
	| { readonly type: 'resize'; readonly paneId: string; readonly cols: number; readonly rows: number }
	/** The pane is hidden: stop its stream. The program keeps running; attaching again repaints the screen. */
	| { readonly type: 'detach'; readonly paneId: string }
	| { readonly type: 'consumed'; readonly paneId: string; readonly count: number }
	| { readonly type: 'call'; readonly id: number; readonly method: string; readonly params?: object }
	/** A new terminal for a pane: the extension runs it (the default shell) and allows the pane to attach it. */
	| { readonly type: 'newTerminal'; readonly id: number; readonly paneId: string; readonly cwd?: string }
	/** Looks for the Claude Code session in a pane's terminal. */
	| { readonly type: 'faceFind'; readonly id: number; readonly paneId: string }
	/** Opens a chat of a session the extension found for a pane. */
	| { readonly type: 'faceOpen'; readonly id: number; readonly paneId: string; readonly session: string; readonly again: boolean }
	/** Opens the tools view for the folder of a pane's terminal. */
	| { readonly type: 'toolsOpen'; readonly id: number; readonly paneId: string }
	/** Asks the extension to open the browser. */
	| { readonly type: 'openBrowser' }
	| { readonly type: 'retry' };

/** Messages from the extension to the webview. */
export type ExtensionMessage =
	| { readonly type: 'output'; readonly paneId: string; readonly bytes: ArrayBuffer }
	| { readonly type: 'closed'; readonly paneId: string; readonly reason: string }
	| { readonly type: 'event'; readonly method: string; readonly params: unknown }
	| { readonly type: 'result'; readonly id: number; readonly value?: unknown; readonly error?: string }
	| { readonly type: 'start'; readonly address: string; readonly paneId: string }
	| { readonly type: 'failed'; readonly text: string };

/** What the relay needs of `HcConnection`. */
export interface BridgeConnection {
	call<T>(method: string, params?: object): Promise<T>;
	onEvent(listener: (method: string, params: unknown) => void): Disposable;
	attach(address: string, cols: number, rows: number): Promise<HcStream>;
}

function toBytes(bytes: ArrayBuffer | ArrayBufferView): Uint8Array {
	return ArrayBuffer.isView(bytes) ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : new Uint8Array(bytes);
}

/** A copy of the bytes in an `ArrayBuffer` of their own, which can be posted to a webview. */
function ownBuffer(bytes: Uint8Array): ArrayBuffer {
	return bytes.slice().buffer;
}

/** The methods the webview may call on `hc`. */
const allowedMethods: ReadonlySet<string> = new Set(['terminal.list', 'terminal.get', 'terminal.run', 'terminal.label', 'terminal.kill', 'terminal.keep', 'doc.get', 'doc.set']);
const sessionPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const maxInputBytes = 1024 * 1024;
const maxGrid = 1000;

function isGridSize(value: unknown): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= maxGrid;
}

function isBytes(value: unknown): value is ArrayBuffer | ArrayBufferView {
	return (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) && value.byteLength <= maxInputBytes;
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/**
 * Finds the terminal with a name, or starts it: a shell that keeps running without a viewer.
 * @param connection The connection to `hc`.
 * @param name The terminal's name.
 * @param cwd The folder to start in, if known.
 * @returns The terminal's address, such as `t7`.
 */
export async function ensureTerminal(connection: BridgeConnection, name: string, cwd?: string): Promise<string> {
	const listed = await connection.call<{ terminals: ReadonlyArray<{ address: string; name?: string | null }> }>('terminal.list', {});
	const found = listed.terminals.find(terminal => terminal.name === name);
	if (found !== undefined) {
		return found.address;
	}
	const params: Record<string, unknown> = { name, no_parent: true, outlive_parent: true };
	if (cwd !== undefined) {
		params.cwd = cwd;
	}
	return (await connection.call<{ address: string }>('terminal.run', params)).address;
}

/** Relays between one webview and one connection. */
export class Bridge {
	private readonly streams = new Map<string, { readonly stream: HcStream; readonly subscriptions: Disposable[] }>();
	private readonly eventSubscription: Disposable;
	private disposed = false;
	private readonly connection: BridgeConnection;
	private readonly post: (message: ExtensionMessage) => void;
	/** Finds and opens the Claude session of a pane, when the extension host provided it. */
	private readonly faces?: Pick<Faces, 'find' | 'open' | 'tools'>;
	/** Opens the browser when the page asks. */
	private readonly openBrowser?: () => void;

	/** Terminals that the webview may attach: pane id to address, both chosen by the extension. */
	private readonly allowed: Map<string, string>;
	/** The newest attach of each pane; an older one that finishes late is dropped. */
	private readonly generations = new Map<string, number>();

	/** The folder a new terminal starts in when the view names none. */
	private readonly defaultCwd?: string;

	constructor(connection: BridgeConnection, post: (message: ExtensionMessage) => void, allowed: ReadonlyMap<string, string>, defaultCwd?: string, faces?: Pick<Faces, 'find' | 'open' | 'tools'>, openBrowser?: () => void) {
		this.faces = faces;
		this.openBrowser = openBrowser;
		this.defaultCwd = defaultCwd;
		this.allowed = new Map(allowed);
		this.connection = connection;
		this.post = post;
		this.eventSubscription = connection.onEvent((method, params) => this.post({ type: 'event', method, params }));
	}

	/** Whether a message from the webview is well formed and names only what the extension allowed. */
	private isValid(message: unknown): message is WebviewMessage {
		if (typeof message !== 'object' || message === null) {
			return false;
		}
		const value = message as Record<string, unknown>;
		const attached = () => typeof value.paneId === 'string' && this.streams.has(value.paneId);
		switch (value.type) {
			case 'attach':
				return typeof value.paneId === 'string' && typeof value.address === 'string' && this.allowed.get(value.paneId) === value.address && isGridSize(value.cols) && isGridSize(value.rows);
			case 'input':
			case 'reply':
				return attached() && isBytes(value.bytes);
			case 'resize':
				return attached() && isGridSize(value.cols) && isGridSize(value.rows);
			case 'detach':
				return typeof value.paneId === 'string' && this.allowed.has(value.paneId);
			case 'consumed':
				return attached() && typeof value.count === 'number' && Number.isSafeInteger(value.count) && value.count >= 0;
			case 'newTerminal':
				return typeof value.id === 'number' && typeof value.paneId === 'string' && value.paneId !== '' && value.paneId.length <= 64
					&& !this.allowed.has(value.paneId) && (value.cwd === undefined || (typeof value.cwd === 'string' && value.cwd.length <= 4096));
			case 'call':
				return typeof value.id === 'number' && typeof value.method === 'string' && allowedMethods.has(value.method)
					&& (value.params === undefined || (typeof value.params === 'object' && value.params !== null));
			case 'faceFind':
				return this.faces !== undefined && typeof value.id === 'number' && typeof value.paneId === 'string' && this.allowed.has(value.paneId);
			case 'faceOpen':
				return this.faces !== undefined && typeof value.id === 'number' && typeof value.paneId === 'string' && this.allowed.has(value.paneId)
					&& typeof value.session === 'string' && sessionPattern.test(value.session) && typeof value.again === 'boolean';
			case 'toolsOpen':
				return this.faces !== undefined && typeof value.id === 'number' && typeof value.paneId === 'string' && this.allowed.has(value.paneId);
			case 'openBrowser':
				return true;
			default:
				return false;
		}
	}

	/** Handles one message of the webview. A message that is not valid is ignored; this never throws. */
	handle(message: WebviewMessage): void {
		try {
			if (this.isValid(message)) {
				this.dispatch(message);
			} else {
				console.warn('The Agents webview sent a message that was ignored', typeof message === 'object' && message !== null ? (message as { type?: unknown }).type : message);
				this.refuse(message);
			}
		} catch (error) {
			console.warn('The Agents webview message failed', error);
		}
	}

	/** A refused request that waits for an answer gets an error, so the view never waits forever. */
	private refuse(message: unknown): void {
		const { type, id } = (typeof message === 'object' && message !== null ? message : {}) as { type?: unknown; id?: unknown };
		if ((type === 'newTerminal' || type === 'call' || type === 'faceFind' || type === 'faceOpen' || type === 'toolsOpen') && typeof id === 'number') {
			this.post({ type: 'result', id, error: 'The request was refused' });
		}
	}

	private dispatch(message: WebviewMessage): void {
		switch (message.type) {
			case 'attach':
				void this.attach(message.paneId, message.address, message.cols, message.rows);
				break;
			case 'input':
				this.streams.get(message.paneId)?.stream.send(toBytes(message.bytes));
				break;
			case 'reply':
				this.streams.get(message.paneId)?.stream.reply(toBytes(message.bytes));
				break;
			case 'resize':
				this.streams.get(message.paneId)?.stream.resize(message.cols, message.rows);
				break;
			case 'detach':
				this.detach(message.paneId);
				break;
			case 'consumed':
				// Credit goes back only now, after the webview wrote the bytes: a slow view slows the program down.
				this.streams.get(message.paneId)?.stream.consumed(message.count);
				break;
			case 'newTerminal':
				void this.newTerminal(message.id, message.paneId, message.cwd);
				break;
			case 'call':
				this.connection.call(message.method, message.params ?? {}).then(
					value => this.post({ type: 'result', id: message.id, value }),
					error => this.post({ type: 'result', id: message.id, error: messageOf(error) }),
				);
				break;
			case 'faceFind': {
				const faces = this.faces;
				const address = this.allowed.get(message.paneId);
				if (faces !== undefined && address !== undefined) {
					this.answer(message.id, () => faces.find(message.paneId, address));
				}
				break;
			}
			case 'faceOpen': {
				const faces = this.faces;
				if (faces !== undefined) {
					this.answer(message.id, () => faces.open(message.paneId, message.session, message.again));
				}
				break;
			}
			case 'toolsOpen': {
				const faces = this.faces;
				const address = this.allowed.get(message.paneId);
				if (faces !== undefined && address !== undefined) {
					this.answer(message.id, () => faces.tools(address));
				}
				break;
			}
			case 'openBrowser':
				this.openBrowser?.();
				break;
		}
	}

	/** Answers a face request with its value or with why it failed. */
	private answer(id: number, work: () => Promise<unknown>): void {
		void work().then(
			value => this.post({ type: 'result', id, value }),
			error => this.post({ type: 'result', id, error: messageOf(error) }),
		);
	}

	/** Ends the stream of a pane, and cancels an attach that is still on its way. */
	private detach(paneId: string): void {
		this.generations.set(paneId, (this.generations.get(paneId) ?? 0) + 1);
		const old = this.streams.get(paneId);
		if (old !== undefined) {
			for (const subscription of old.subscriptions) {
				subscription.dispose();
			}
			old.stream.detach();
			this.streams.delete(paneId);
		}
	}

	/** Runs a background shell for a pane and records the address the extension got, never one the webview names. */
	private async newTerminal(id: number, paneId: string, cwd?: string): Promise<void> {
		try {
			const params: Record<string, unknown> = { no_parent: true, outlive_parent: true };
			const folder = cwd !== undefined && cwd !== '' ? cwd : this.defaultCwd;
			if (folder !== undefined && folder !== '') {
				params.cwd = folder;
			}
			const { address } = await this.connection.call<{ address: string }>('terminal.run', params);
			this.allowed.set(paneId, address);
			this.post({ type: 'result', id, value: { address } });
		} catch (error) {
			this.post({ type: 'result', id, error: messageOf(error) });
		}
	}

	private async attach(paneId: string, address: string, cols: number, rows: number): Promise<void> {
		const generation = (this.generations.get(paneId) ?? 0) + 1;
		this.generations.set(paneId, generation);
		try {
			const stream = await this.connection.attach(address, cols, rows);
			if (this.disposed || this.generations.get(paneId) !== generation) {
				stream.detach();
				return;
			}
			const old = this.streams.get(paneId);
			if (old !== undefined) {
				for (const subscription of old.subscriptions) {
					subscription.dispose();
				}
				old.stream.detach();
			}
			const subscriptions: Disposable[] = [];
			this.streams.set(paneId, { stream, subscriptions });
			subscriptions.push(
				stream.onData(bytes => this.post({ type: 'output', paneId, bytes: ownBuffer(bytes) })),
				stream.onClose(reason => this.post({ type: 'closed', paneId, reason })),
			);
		} catch (error) {
			if (this.generations.get(paneId) === generation) {
				this.post({ type: 'closed', paneId, reason: messageOf(error) });
			}
		}
	}

	/** Detaches every terminal: the programs keep running in `hc`. */
	dispose(): void {
		this.disposed = true;
		this.eventSubscription.dispose();
		for (const { stream, subscriptions } of this.streams.values()) {
			for (const subscription of subscriptions) {
				subscription.dispose();
			}
			stream.detach();
		}
		this.streams.clear();
	}
}
