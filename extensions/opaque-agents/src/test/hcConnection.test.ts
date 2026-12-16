/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HcConnection, type HcTransport } from '../hc/connection.ts';
import { encodeFrame, FrameKind, FrameReader, type Frame } from '../hc/frames.ts';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/** A stand-in for `hc connect`: records what the client wrote and lets the test answer. */
class FakeCore implements HcTransport {
	private dataListener: (bytes: Uint8Array) => void = () => { };
	private closeListener: () => void = () => { };
	private framed = false;
	private reader = new FrameReader();
	private pendingText = '';
	closed = false;
	/** JSON messages the client sent, plain or on channel 0. */
	requests: { id: number; method: string; params: Record<string, unknown> }[] = [];
	/** Non-JSON frames the client sent (channel above 0). */
	frames: Frame[] = [];

	write(bytes: Uint8Array): void {
		if (!this.framed) {
			this.pendingText += textDecoder.decode(bytes);
			const lines = this.pendingText.split('\n');
			this.pendingText = lines.pop() ?? '';
			for (const line of lines) {
				this.requests.push(JSON.parse(line));
			}
			return;
		}
		for (const frame of this.reader.push(bytes)) {
			if (frame.channel === 0 && frame.kind === FrameKind.Data) {
				this.requests.push(JSON.parse(textDecoder.decode(frame.payload)));
			} else {
				this.frames.push(frame);
			}
		}
	}
	onData(listener: (bytes: Uint8Array) => void): void { this.dataListener = listener; }
	onClose(listener: () => void): void { this.closeListener = listener; }
	close(): void {
		this.closed = true;
		this.closeListener();
	}

	/** Sends the plain-mode hello reply, optionally with bytes that already belong to frames. */
	replyHello(features: string[], trailing: Uint8Array = new Uint8Array(0)): void {
		const hello = this.requests.find(request => request.method === 'hello');
		assert.ok(hello, 'hello was sent');
		const line = textEncoder.encode(JSON.stringify({ jsonrpc: '2.0', id: hello.id, result: { framed: true, features } }) + '\n');
		this.framed = true;
		this.dataListener(concat(line, trailing));
	}
	reply(id: number, result: unknown): void {
		this.sendFrame({ channel: 0, kind: FrameKind.Data, payload: textEncoder.encode(JSON.stringify({ jsonrpc: '2.0', id, result })) });
	}
	notify(channel: number, method: string, params: unknown): void {
		this.sendFrame({ channel, kind: FrameKind.Data, payload: textEncoder.encode(JSON.stringify({ jsonrpc: '2.0', method, params })) });
	}
	sendFrame(frame: Frame): void {
		this.dataListener(encodeFrame(frame));
	}
	lastRequest(method: string) {
		const found = this.requests.filter(request => request.method === method).at(-1);
		assert.ok(found, `${method} was sent`);
		return found;
	}
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
	const joined = new Uint8Array(a.length + b.length);
	joined.set(a, 0);
	joined.set(b, a.length);
	return joined;
}

/** Opens a connection on a fake core and completes hello and the one events.subscribe. */
async function connect(features: string[] = []) {
	const core = new FakeCore();
	const opening = HcConnection.fromTransport(core);
	core.replyHello(features);
	await new Promise(resolve => setImmediate(resolve));
	core.reply(core.lastRequest('events.subscribe').id, { seq: 1, terminals: [], channel: 9 });
	const connection = await opening;
	return { core, connection };
}

test('matches replies to calls by id', async () => {
	const { core, connection } = await connect();
	const first = connection.call<string>('terminal.list', { all: false });
	const second = connection.call<string>('terminal.list', { all: true });
	const [firstRequest, secondRequest] = core.requests.filter(request => request.method === 'terminal.list');
	core.reply(secondRequest.id, 'second');
	core.reply(firstRequest.id, 'first');
	assert.deepStrictEqual([await first, await second], ['first', 'second']);
});

test('rejects a call the core answers with an error', async () => {
	const { core, connection } = await connect();
	const call = connection.call('terminal.kill', { terminal: 'x' });
	const request = core.lastRequest('terminal.kill');
	core.sendFrame({ channel: 0, kind: FrameKind.Data, payload: textEncoder.encode(JSON.stringify({ jsonrpc: '2.0', id: request.id, error: { code: -32000, message: 'no terminal x', data: { kind: 'not_found' } } })) });
	await assert.rejects(call, /no terminal x/);
});

test('subscribes to events once, after hello', async () => {
	const { core } = await connect();
	assert.deepStrictEqual(core.requests.map(request => request.method), ['hello', 'events.subscribe']);
	assert.deepStrictEqual(core.requests[0].params, { framed: true, generation: 1 });
});

test('delivers events in order', async () => {
	const { core, connection } = await connect();
	const seen: unknown[] = [];
	connection.onEvent((method, params) => seen.push([method, params]));
	core.notify(9, 'event', { seq: 2, type: 'created' });
	core.notify(9, 'event', { seq: 3, type: 'title' });
	core.notify(9, 'heartbeat', { seq: 3 });
	assert.deepStrictEqual(seen, [
		['event', { seq: 2, type: 'created' }],
		['event', { seq: 3, type: 'title' }],
		['heartbeat', { seq: 3 }],
	]);
});

test('feeds bytes that follow the hello reply in the same chunk to the frame reader', async () => {
	const core = new FakeCore();
	const opening = HcConnection.fromTransport(core);
	// A frame header that claims 17 MiB: only the frame reader rejects it, so a failure proves it saw the bytes.
	const bad = new Uint8Array(9);
	new DataView(bad.buffer).setUint32(5, 17 * 1024 * 1024, true);
	core.replyHello([], bad);
	await assert.rejects(opening, /closed/);
	assert.equal(core.closed, true);
});

test('a throwing listener does not close the connection', async () => {
	const { core, connection } = await connect();
	const originalError = console.error;
	console.error = () => { };
	try {
		connection.onEvent(() => { throw new Error('listener bug'); });
		core.notify(9, 'event', { seq: 2 });
		const call = connection.call<string>('terminal.list');
		core.reply(core.lastRequest('terminal.list').id, 'still works');
		assert.equal(await call, 'still works');
		assert.equal(core.closed, false);
	} finally {
		console.error = originalError;
	}
});

async function attached(features: string[], reply: { automatic_input: boolean; size_control: boolean }) {
	const { core, connection } = await connect(features);
	const attaching = connection.attach('probe', 100, 30);
	const request = core.lastRequest('terminal.attach');
	core.reply(request.id, { channel: 5, terminal: {}, resize_notifications: false, ...reply });
	const stream = await attaching;
	return { core, connection, stream, request };
}

test('attach asks size_control only when hello.features has it', async () => {
	const withIt = await attached(['size_control'], { automatic_input: false, size_control: true });
	assert.deepStrictEqual(withIt.request.params, { terminal: 'probe', cols: 100, rows: 30, size_control: true });
	const without = await attached([], { automatic_input: false, size_control: false });
	assert.deepStrictEqual(without.request.params, { terminal: 'probe', cols: 100, rows: 30 });
});

test('delivers stream bytes to the stream and ignores other channels', async () => {
	const { core, stream } = await attached([], { automatic_input: false, size_control: false });
	const got: number[][] = [];
	stream.onData(bytes => got.push(Array.from(bytes)));
	core.sendFrame({ channel: 5, kind: FrameKind.Data, payload: new Uint8Array([1, 2]) });
	core.sendFrame({ channel: 6, kind: FrameKind.Data, payload: new Uint8Array([9]) });
	core.sendFrame({ channel: 5, kind: FrameKind.Data, payload: new Uint8Array([3]) });
	assert.deepStrictEqual(got, [[1, 2], [3]]);
	assert.equal(stream.channel, 5);
});

test('keeps stream bytes that arrive right behind the attach reply', async () => {
	const { core, connection } = await connect();
	const attaching = connection.attach('probe', 80, 24);
	const request = core.lastRequest('terminal.attach');
	const replyBytes = encodeFrame({ channel: 0, kind: FrameKind.Data, payload: textEncoder.encode(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: { channel: 5, terminal: {}, resize_notifications: false, automatic_input: false, size_control: false } })) });
	const dataBytes = encodeFrame({ channel: 5, kind: FrameKind.Data, payload: new Uint8Array([7]) });
	const received: number[][] = [];
	// The reply and the first paint reach the client in one chunk.
	(core as unknown as { dataListener(bytes: Uint8Array): void }).dataListener(concat(replyBytes, dataBytes));
	const stream = await attaching;
	stream.onData(bytes => received.push(Array.from(bytes)));
	await new Promise(resolve => setImmediate(resolve));
	assert.deepStrictEqual(received, [[7]]);
});

test('credit is returned as bytes are consumed', async () => {
	const { core, stream } = await attached([], { automatic_input: false, size_control: false });
	stream.consumed(1000);
	stream.consumed(24);
	const credits = core.frames.filter(frame => frame.kind === FrameKind.Credit);
	assert.deepStrictEqual(credits.map(frame => [frame.channel, Array.from(frame.payload)]), [
		[5, [0xe8, 0x03, 0, 0]],
		[5, [24, 0, 0, 0]],
	]);
});

test('consumed ignores zero, rejects bad counts and splits huge ones', async () => {
	const { core, stream } = await attached([], { automatic_input: false, size_control: false });
	stream.consumed(0);
	assert.throws(() => stream.consumed(-1), RangeError);
	assert.throws(() => stream.consumed(1.5), RangeError);
	assert.throws(() => stream.consumed(Number.NaN), RangeError);
	assert.equal(core.frames.length, 0);
	stream.consumed(0xffffffff + 5);
	assert.deepStrictEqual(core.frames.map(frame => Array.from(frame.payload)), [[255, 255, 255, 255], [5, 0, 0, 0]]);
});

test('sends input, resize and focus on the stream channel', async () => {
	const { core, stream } = await attached([], { automatic_input: false, size_control: false });
	stream.send(new Uint8Array([97]));
	stream.resize(0x0102, 0x0304);
	stream.focus(true);
	stream.focus(false);
	assert.deepStrictEqual(core.frames.map(frame => [frame.channel, frame.kind, Array.from(frame.payload)]), [
		[5, FrameKind.Data, [97]],
		[5, FrameKind.Resize, [2, 1, 4, 3]],
		[5, FrameKind.Focus, [1]],
		[5, FrameKind.Focus, [0]],
	]);
});

test('sends AUTOMATIC_INPUT only when hello.features has automatic_input', async () => {
	const both = await attached(['automatic_input'], { automatic_input: true, size_control: false });
	both.stream.reply(new Uint8Array([1]));
	assert.deepStrictEqual(both.core.frames.map(frame => frame.kind), [FrameKind.AutomaticInput]);

	const helloOnly = await attached(['automatic_input'], { automatic_input: false, size_control: false });
	helloOnly.stream.reply(new Uint8Array([1]));
	assert.deepStrictEqual(helloOnly.core.frames.map(frame => frame.kind), [FrameKind.Data]);

	const neither = await attached([], { automatic_input: true, size_control: false });
	neither.stream.reply(new Uint8Array([1]));
	assert.deepStrictEqual(neither.core.frames.map(frame => frame.kind), [FrameKind.Data]);
});

test('reports size control notices in stream order', async () => {
	const { core, stream } = await attached(['size_control'], { automatic_input: false, size_control: true });
	const seen: unknown[] = [];
	stream.onData(bytes => seen.push(['data', Array.from(bytes)]));
	stream.onSizeControl((cols, rows, leads) => seen.push(['size', cols, rows, leads]));
	core.sendFrame({ channel: 5, kind: FrameKind.SizeControl, payload: new Uint8Array([100, 0, 30, 0, 1]) });
	core.sendFrame({ channel: 5, kind: FrameKind.Data, payload: new Uint8Array([1]) });
	assert.deepStrictEqual(seen, [['size', 100, 30, true], ['data', [1]]]);
});

test('a CLOSE frame ends the stream with its reason', async () => {
	const { core, stream } = await attached([], { automatic_input: false, size_control: false });
	const reasons: string[] = [];
	stream.onClose(reason => reasons.push(reason));
	core.sendFrame({ channel: 5, kind: FrameKind.Close, payload: textEncoder.encode('{"reason":"exited","exit_code":0,"signal":null}') });
	assert.deepStrictEqual(reasons, ['exited']);
});

test('a closed connection rejects pending calls and closes streams', async () => {
	const { core, connection, stream } = await attached([], { automatic_input: false, size_control: false });
	const reasons: string[] = [];
	stream.onClose(reason => reasons.push(reason));
	const pending = connection.call('terminal.list');
	core.close();
	await assert.rejects(pending, /closed/);
	assert.deepStrictEqual(reasons, ['connection closed']);
	await assert.rejects(connection.call('terminal.list'), /closed/);
});

test('a bad frame length closes the connection', async () => {
	const { core, connection } = await connect();
	const pending = connection.call('terminal.list');
	const bad = new Uint8Array(9);
	new DataView(bad.buffer).setUint32(5, 17 * 1024 * 1024, true);
	(core as unknown as { dataListener(bytes: Uint8Array): void }).dataListener(bad);
	await assert.rejects(pending, /16 MiB/);
	assert.equal(core.closed, true);
});

test('hello rejected: open fails', async () => {
	const core = new FakeCore();
	const opening = HcConnection.fromTransport(core);
	const hello = core.lastRequest('hello');
	(core as unknown as { dataListener(bytes: Uint8Array): void }).dataListener(textEncoder.encode(JSON.stringify({ jsonrpc: '2.0', id: hello.id, error: { code: -32000, message: 'unsupported_generation' } }) + '\n'));
	await assert.rejects(opening, /unsupported_generation/);
	assert.equal(core.closed, true);
});

test('several event lines in one frame, and a line split across frames, are all delivered', async () => {
	const { core, connection } = await connect();
	const seen: unknown[] = [];
	connection.onEvent((method, params) => seen.push([method, params]));
	const line = (seq: number) => JSON.stringify({ jsonrpc: '2.0', method: 'event', params: { seq } }) + '\n';
	core.sendFrame({ channel: 9, kind: FrameKind.Data, payload: textEncoder.encode(line(1) + line(2)) });
	const third = textEncoder.encode(line(3));
	core.sendFrame({ channel: 9, kind: FrameKind.Data, payload: third.subarray(0, 20) });
	core.sendFrame({ channel: 9, kind: FrameKind.Data, payload: third.subarray(20) });
	assert.deepStrictEqual(seen, [['event', { seq: 1 }], ['event', { seq: 2 }], ['event', { seq: 3 }]]);
	assert.equal(core.closed, false);
});

test('a character split across two frames is decoded whole', async () => {
	const { core, connection } = await connect();
	const seen: unknown[] = [];
	connection.onEvent((_method, params) => seen.push(params));
	const bytes = textEncoder.encode(JSON.stringify({ jsonrpc: '2.0', method: 'event', params: { title: 'café \u{1F642}' } }) + '\n');
	// Cut inside the two-byte e-acute, then inside the four-byte emoji.
	const cutA = bytes.indexOf(0xc3) + 1;
	const cutB = bytes.indexOf(0xf0) + 2;
	core.sendFrame({ channel: 9, kind: FrameKind.Data, payload: bytes.subarray(0, cutA) });
	core.sendFrame({ channel: 9, kind: FrameKind.Data, payload: bytes.subarray(cutA, cutB) });
	core.sendFrame({ channel: 9, kind: FrameKind.Data, payload: bytes.subarray(cutB) });
	assert.deepStrictEqual(seen, [{ title: 'café \u{1F642}' }]);
	assert.equal(core.closed, false);
});

test('a listener that throws a SyntaxError gets its message once', async () => {
	const { core, connection } = await connect();
	const originalError = console.error;
	console.error = () => { };
	try {
		let count = 0;
		connection.onEvent(() => { count++; throw new SyntaxError('listener bug'); });
		// No newline: the line is tried when it ends the frame.
		core.notify(9, 'event', { seq: 1 });
		core.notify(9, 'event', { seq: 2 });
		assert.equal(count, 2);
		assert.equal(core.closed, false);
	} finally {
		console.error = originalError;
	}
});

test('a line that never ends closes the connection above 8 MiB', async () => {
	const { core, connection } = await connect();
	let closedCount = 0;
	connection.onClose(() => closedCount++);
	const chunk = new Uint8Array(1024 * 1024).fill(0x61);
	for (let index = 0; index < 9 && !core.closed; index++) {
		core.sendFrame({ channel: 9, kind: FrameKind.Data, payload: chunk });
	}
	assert.equal(core.closed, true);
	assert.equal(closedCount, 1);
});
