/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// One framed connection to herdr-core: `hc connect` speaks its protocol on stdin and stdout. It starts in plain
// mode (one JSON message per line); the reply to `hello {framed: true}` switches it to frames. Channel 0 carries
// JSON-RPC; every other channel is a terminal stream. This module does not import `vscode`.

import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { encodeFrame, FrameKind, FrameReader, type Frame } from './frames.ts';

/** Something to dispose, like `vscode.Disposable` without the dependency. */
export interface Disposable {
	dispose(): void;
}

/** The bytes pipe under a connection: the child process of `hc connect`, or a fake in tests. */
export interface HcTransport {
	write(bytes: Uint8Array): void;
	onData(listener: (bytes: Uint8Array) => void): void;
	onClose(listener: () => void): void;
	close(): void;
}

/** One attached terminal: its output, its input and the flow control between them. */
export interface HcStream {
	readonly channel: number;
	/** Terminal output. Bytes that arrived before the first listener are delivered to it. */
	onData(listener: (bytes: Uint8Array) => void): Disposable;
	/** Tells the core that `byteCount` bytes were written out, which sends CREDIT. */
	consumed(byteCount: number): void;
	/** Typed input. */
	send(bytes: Uint8Array): void;
	/** Terminal-generated reply bytes (AUTOMATIC_INPUT, or DATA when the core cannot tell them apart). */
	reply(bytes: Uint8Array): void;
	resize(cols: number, rows: number): void;
	focus(gained: boolean): void;
	/** Ordered size notices: apply each one before the DATA that follows it. `leads` is true when this viewer leads. */
	onSizeControl(listener: (cols: number, rows: number, leads: boolean) => void): Disposable;
	/** The stream ended: the program exited, the core closed it, or the connection dropped. */
	onClose(listener: (reason: string) => void): Disposable;
	/** Detaches from the terminal; the program keeps running. */
	detach(): void;
}

interface Pending {
	resolve(result: unknown): void;
	reject(error: Error): void;
	/** Runs inside the frame loop, before later frames of the same chunk are read. */
	onResult?(result: unknown): void;
}

interface RpcMessage {
	id?: number;
	method?: string;
	params?: unknown;
	result?: unknown;
	error?: { code?: number; message?: string };
}

/** Protocol generation that this client speaks. */
const protocolGeneration = 1;
/** Most output kept for a stream that has no listener yet. */
const maxQueuedBytes = 4 * 1024 * 1024;
const maxCredit = 0xffffffff;
/** Longest part of a JSON line kept while it waits for its newline. */
const maxPartialLine = 8 * 1024 * 1024;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
	const joined = new Uint8Array(a.length + b.length);
	joined.set(a, 0);
	joined.set(b, a.length);
	return joined;
}

function u32(value: number): Uint8Array {
	const bytes = new Uint8Array(4);
	new DataView(bytes.buffer).setUint32(0, value, true);
	return bytes;
}

/** Runs a listener; its exception is reported and never reaches the connection's own error handling. */
function callListener<T extends unknown[]>(listener: (...args: T) => void, args: T): void {
	try {
		listener(...args);
	} catch (error) {
		console.error('An hc listener threw', error);
	}
}

function newListeners<T extends unknown[]>(): { add(listener: (...args: T) => void): Disposable; emit(...args: T): void } {
	const listeners = new Set<(...args: T) => void>();
	return {
		add(listener) {
			listeners.add(listener);
			return { dispose: () => { listeners.delete(listener); } };
		},
		emit(...args) {
			for (const listener of [...listeners]) {
				callListener(listener, args);
			}
		},
	};
}

class Stream implements HcStream {
	private readonly data = newListeners<[Uint8Array]>();
	private readonly size = newListeners<[number, number, boolean]>();
	private readonly closeEvents = newListeners<[string]>();
	private queued: Uint8Array[] = [];
	private queuedBytes = 0;
	private hasDataListener = false;
	private closeReason: string | undefined;

	readonly channel: number;
	private readonly sendFrame: (frame: Frame) => void;
	private readonly canTagAutomatic: boolean;
	private readonly removeSelf: () => void;

	constructor(channel: number, sendFrame: (frame: Frame) => void, canTagAutomatic: boolean, removeSelf: () => void) {
		this.channel = channel;
		this.sendFrame = sendFrame;
		this.canTagAutomatic = canTagAutomatic;
		this.removeSelf = removeSelf;
	}

	onData(listener: (bytes: Uint8Array) => void): Disposable {
		const subscription = this.data.add(listener);
		if (!this.hasDataListener) {
			this.hasDataListener = true;
			const queued = this.queued;
			this.queued = [];
			this.queuedBytes = 0;
			for (const bytes of queued) {
				callListener(listener, [bytes]);
			}
		}
		return subscription;
	}

	consumed(byteCount: number): void {
		if (!Number.isSafeInteger(byteCount) || byteCount < 0) {
			throw new RangeError('consumed() needs a whole number of bytes, zero or more');
		}
		let left = byteCount;
		while (left > 0) {
			const part = Math.min(left, maxCredit);
			this.sendFrame({ channel: this.channel, kind: FrameKind.Credit, payload: u32(part) });
			left -= part;
		}
	}

	send(bytes: Uint8Array): void {
		this.sendFrame({ channel: this.channel, kind: FrameKind.Data, payload: bytes });
	}

	reply(bytes: Uint8Array): void {
		this.sendFrame({ channel: this.channel, kind: this.canTagAutomatic ? FrameKind.AutomaticInput : FrameKind.Data, payload: bytes });
	}

	resize(cols: number, rows: number): void {
		const payload = new Uint8Array(4);
		const view = new DataView(payload.buffer);
		view.setUint16(0, cols, true);
		view.setUint16(2, rows, true);
		this.sendFrame({ channel: this.channel, kind: FrameKind.Resize, payload });
	}

	focus(gained: boolean): void {
		this.sendFrame({ channel: this.channel, kind: FrameKind.Focus, payload: new Uint8Array([gained ? 1 : 0]) });
	}

	onSizeControl(listener: (cols: number, rows: number, leads: boolean) => void): Disposable {
		return this.size.add(listener);
	}

	onClose(listener: (reason: string) => void): Disposable {
		if (this.closeReason !== undefined) {
			listener(this.closeReason);
			return { dispose: () => { } };
		}
		return this.closeEvents.add(listener);
	}

	detach(): void {
		if (this.closeReason === undefined) {
			this.sendFrame({ channel: this.channel, kind: FrameKind.Close, payload: new Uint8Array(0) });
			this.finish('detached');
		}
	}

	/** Called by the connection for each frame of this channel. */
	receive(frame: Frame): void {
		if (frame.kind === FrameKind.Data) {
			if (this.hasDataListener) {
				this.data.emit(frame.payload);
			} else {
				if (this.queuedBytes + frame.payload.length > maxQueuedBytes) {
					console.warn('hc stream ' + this.channel + ' has no listener and its queue is full: output dropped');
				} else {
					this.queued.push(frame.payload);
					this.queuedBytes += frame.payload.length;
				}
			}
		} else if (frame.kind === FrameKind.SizeControl && frame.payload.length >= 5) {
			const view = new DataView(frame.payload.buffer, frame.payload.byteOffset, frame.payload.length);
			this.size.emit(view.getUint16(0, true), view.getUint16(2, true), (view.getUint8(4) & 1) !== 0);
		} else if (frame.kind === FrameKind.Close) {
			this.finish(closeReasonOf(frame.payload));
		}
	}

	finish(reason: string): void {
		if (this.closeReason === undefined) {
			this.closeReason = reason;
			this.removeSelf();
			this.closeEvents.emit(reason);
		}
	}
}

/** The reason in a CLOSE payload (`{"reason":"exited",...}`); an empty payload is a plain close. */
function closeReasonOf(payload: Uint8Array): string {
	if (payload.length === 0) {
		return 'closed';
	}
	try {
		const parsed = JSON.parse(textDecoder.decode(payload)) as { reason?: unknown };
		return typeof parsed.reason === 'string' ? parsed.reason : 'closed';
	} catch {
		return 'closed';
	}
}

/** The framed connection to herdr-core. */
export class HcConnection {
	private readonly reader = new FrameReader();
	private readonly pending = new Map<number, Pending>();
	private readonly streams = new Map<number, Stream>();
	/** Frames of a channel that no stream owns yet (they arrived before the attach reply was handled). */
	private readonly unowned = new Map<number, Frame[]>();
	/** The start of a JSON line that a frame did not finish, by channel. */
	private readonly partialLines = new Map<number, string>();
	/** The streaming text decoder of each JSON channel: a frame can end inside a character. */
	private readonly decoders = new Map<number, InstanceType<typeof TextDecoder>>();
	private readonly events = newListeners<[string, unknown]>();
	private readonly closeEvents = newListeners<[]>();
	private features = new Set<string>();
	private eventChannel: number | undefined;
	private nextId = 1;
	private framed = false;
	private plainBuffer: Uint8Array = new Uint8Array(0);
	private closed = false;

	private readonly transport: HcTransport;

	private constructor(transport: HcTransport) {
		this.transport = transport;
		transport.onData(bytes => this.receive(bytes));
		transport.onClose(() => this.fail(new Error('The connection to hc is closed')));
	}

	/** Spawns `hc connect` and completes the handshake. */
	static open(hcPath: string): Promise<HcConnection> {
		const child = spawn(hcPath, ['connect'], { cwd: homedir(), stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
		const dataListeners: ((bytes: Uint8Array) => void)[] = [];
		const closeListeners: (() => void)[] = [];
		let ended = false;
		const end = () => {
			if (!ended) {
				ended = true;
				for (const listener of closeListeners) {
					listener();
				}
			}
		};
		child.stdout.on('data', (chunk: Buffer) => {
			// Copy: a Buffer chunk can share a pooled memory block that the next read overwrites.
			const bytes = new Uint8Array(chunk);
			for (const listener of dataListeners) {
				listener(bytes);
			}
		});
		child.stdin.on('error', end);
		child.on('error', end);
		child.on('close', end);
		const transport: HcTransport = {
			write: bytes => { child.stdin.write(bytes); },
			onData: listener => { dataListeners.push(listener); },
			onClose: listener => { closeListeners.push(listener); },
			close: () => { child.stdin.end(); child.kill(); },
		};
		return HcConnection.fromTransport(transport);
	}

	/** Completes the handshake over any transport: sends `hello`, switches to frames, subscribes to events. */
	static async fromTransport(transport: HcTransport): Promise<HcConnection> {
		const connection = new HcConnection(transport);
		try {
			await connection.handshake();
		} catch (error) {
			connection.close();
			throw error;
		}
		return connection;
	}

	private async handshake(): Promise<void> {
		const hello = await this.callPlain<{ features?: string[] }>('hello', { framed: true, generation: protocolGeneration });
		this.features = new Set(hello.features ?? []);
		const subscription = await this.call<{ channel: number | null }>('events.subscribe', {});
		this.eventChannel = subscription.channel ?? undefined;
	}

	/** Calls a method and returns its result. Rejects when the core answers with an error or the connection closes. */
	call<T>(method: string, params: object = {}): Promise<T> {
		return this.request<T>(method, params, undefined);
	}

	/** Listens to the core's notifications (`event`, `heartbeat`, `missed`). */
	onEvent(listener: (method: string, params: unknown) => void): Disposable {
		return this.events.add(listener);
	}

	/** Listens for the end of the connection. */
	onClose(listener: () => void): Disposable {
		return this.closeEvents.add(listener);
	}

	/** Attaches to a terminal (`t7`, or its name) at a size and returns its stream. */
	async attach(address: string, cols: number, rows: number): Promise<HcStream> {
		const params: Record<string, unknown> = { terminal: address, cols, rows };
		if (this.features.has('size_control')) {
			params.size_control = true;
		}
		let stream: Stream | undefined;
		await this.request<{ channel: number; automatic_input?: boolean }>('terminal.attach', params, result => {
			const attached = result as { channel: number; automatic_input?: boolean };
			const channel = attached.channel;
			const canTag = this.features.has('automatic_input') && attached.automatic_input === true;
			stream = new Stream(channel, frame => this.sendFrame(frame), canTag, () => { this.streams.delete(channel); });
			this.streams.set(channel, stream);
			for (const frame of this.unowned.get(channel) ?? []) {
				stream.receive(frame);
			}
			this.unowned.delete(channel);
		});
		if (stream === undefined) {
			throw new Error('terminal.attach returned no channel');
		}
		return stream;
	}

	/** Closes the connection. Pending calls reject and streams end. */
	close(): void {
		this.fail(new Error('The connection to hc is closed'));
		this.transport.close();
	}

	private request<T>(method: string, params: object, onResult: ((result: unknown) => void) | undefined): Promise<T> {
		if (this.closed) {
			return Promise.reject(new Error('The connection to hc is closed'));
		}
		const id = this.nextId++;
		const promise = new Promise<T>((resolve, reject) => {
			this.pending.set(id, { resolve: resolve as (result: unknown) => void, reject, onResult });
		});
		const text = JSON.stringify({ jsonrpc: '2.0', id, method, params });
		if (this.framed) {
			this.sendFrame({ channel: 0, kind: FrameKind.Data, payload: textEncoder.encode(text) });
		} else {
			this.transport.write(textEncoder.encode(text + '\n'));
		}
		return promise;
	}

	private callPlain<T>(method: string, params: object): Promise<T> {
		return this.request<T>(method, params, undefined);
	}

	private sendFrame(frame: Frame): void {
		if (!this.closed) {
			this.transport.write(encodeFrame(frame));
		}
	}

	private receive(bytes: Uint8Array): void {
		if (this.closed) {
			return;
		}
		try {
			if (this.framed) {
				this.handleFrames(this.reader.push(bytes));
				return;
			}
			this.plainBuffer = concat(this.plainBuffer, bytes);
			let newline = this.plainBuffer.indexOf(10);
			while (newline >= 0 && !this.framed) {
				const line = textDecoder.decode(this.plainBuffer.subarray(0, newline));
				this.plainBuffer = this.plainBuffer.subarray(newline + 1);
				if (line.trim() !== '') {
					const message = JSON.parse(line) as RpcMessage;
					if (message.id !== undefined && message.result !== undefined && (message.result as { framed?: boolean }).framed === true) {
						this.framed = true;
					}
					this.handleMessage(message);
				}
				newline = this.plainBuffer.indexOf(10);
			}
			if (this.framed) {
				const rest = this.plainBuffer;
				this.plainBuffer = new Uint8Array(0);
				this.handleFrames(this.reader.push(rest));
			}
		} catch (error) {
			this.fail(error instanceof Error ? error : new Error(String(error)));
			this.transport.close();
		}
	}

	private handleFrames(frames: Frame[]): void {
		for (const frame of frames) {
			if (frame.channel === 0 || frame.channel === this.eventChannel) {
				if (frame.kind === FrameKind.Data) {
					this.handleJsonFrame(frame);
				}
				continue;
			}
			const stream = this.streams.get(frame.channel);
			if (stream !== undefined) {
				stream.receive(frame);
			} else {
				const waiting = this.unowned.get(frame.channel) ?? [];
				waiting.push(frame);
				this.unowned.set(frame.channel, waiting);
			}
		}
	}

	/**
	 * Handles a frame of JSON-RPC text. The core writes one message per line, and one frame can hold several lines
	 * (a burst of events), or only part of one. A last line without a newline is kept until it is whole. Text is decoded
	 * as a stream per channel, so a character that a frame cuts in two is joined again. A message is parsed first and
	 * handled after, so a listener's exception is never taken for a parse error and the message is not delivered twice.
	 */
	private handleJsonFrame(frame: Frame): void {
		let decoder = this.decoders.get(frame.channel);
		if (decoder === undefined) {
			decoder = new TextDecoder();
			this.decoders.set(frame.channel, decoder);
		}
		const text = (this.partialLines.get(frame.channel) ?? '') + decoder.decode(frame.payload, { stream: true });
		const lines = text.split('\n');
		const rest = lines.pop() ?? '';
		const messages: RpcMessage[] = [];
		for (const line of lines) {
			if (line.trim() !== '') {
				messages.push(JSON.parse(line) as RpcMessage);
			}
		}
		// A message may come without its newline. Only a text that ends like a message is tried, so a long line that
		// grows over many frames is not parsed again at every frame.
		let kept = rest;
		if (rest.trimEnd().endsWith('}')) {
			try {
				messages.push(JSON.parse(rest) as RpcMessage);
				kept = '';
			} catch (error) {
				if (!(error instanceof SyntaxError)) {
					throw error;
				}
			}
		}
		if (kept.trim() === '') {
			this.partialLines.delete(frame.channel);
		} else if (kept.length > maxPartialLine) {
			throw new Error('A message of hc is longer than 8 MiB');
		} else {
			this.partialLines.set(frame.channel, kept);
		}
		for (const message of messages) {
			this.handleMessage(message);
		}
	}

	private handleMessage(message: RpcMessage): void {
		if (message.id !== undefined) {
			const pending = this.pending.get(message.id);
			if (pending === undefined) {
				return;
			}
			this.pending.delete(message.id);
			if (message.error !== undefined) {
				pending.reject(new Error(message.error.message ?? 'The core returned an error'));
			} else {
				pending.onResult?.(message.result);
				pending.resolve(message.result);
			}
		} else if (message.method !== undefined) {
			this.events.emit(message.method, message.params);
		}
	}

	/** Ends the connection: rejects pending calls, ends streams, tells listeners once. */
	private fail(error: Error): void {
		if (this.closed) {
			return;
		}
		this.closed = true;
		this.partialLines.clear();
		this.decoders.clear();
		const pending = [...this.pending.values()];
		this.pending.clear();
		for (const call of pending) {
			call.reject(error);
		}
		for (const stream of [...this.streams.values()]) {
			stream.finish('connection closed');
		}
		this.streams.clear();
		this.closeEvents.emit();
	}
}
