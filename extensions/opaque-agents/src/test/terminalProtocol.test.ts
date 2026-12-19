/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeFrame, FrameReader, FrameType, parseControl, parseHello, parseResize, parseStartRequest, type Frame } from '../terminalServer/protocol.ts';

const key = 'ab'.repeat(32);

function collect(reader: FrameReader, chunks: readonly Buffer[]): Frame[] {
	const frames: Frame[] = [];
	for (const chunk of chunks) {
		frames.push(...reader.push(chunk));
	}
	return frames;
}

function describeFrames(frames: readonly Frame[]): [number, string][] {
	return frames.map(frame => [frame.type, frame.payload.toString('utf8')]);
}

test('a frame is a type byte, a little-endian length and the payload', () => {
	assert.deepStrictEqual([...encodeFrame(FrameType.Input, 'hi')], [2, 2, 0, 0, 0, 104, 105]);
});

test('frames round trip, text and bytes', () => {
	const bytes = encodeFrame(FrameType.Output, new Uint8Array([0xe2, 0x82, 0xac]));
	const frames = collect(new FrameReader(), [encodeFrame(FrameType.Screen, 'abc'), bytes]);
	assert.deepStrictEqual(describeFrames(frames), [[FrameType.Screen, 'abc'], [FrameType.Output, '\u20ac']]);
});

test('a frame split over three chunks arrives whole', () => {
	const whole = encodeFrame(FrameType.Output, 'hello world');
	const frames = collect(new FrameReader(), [whole.subarray(0, 3), whole.subarray(3, 8), whole.subarray(8)]);
	assert.deepStrictEqual(describeFrames(frames), [[FrameType.Output, 'hello world']]);
});

test('two frames in one chunk both arrive', () => {
	const both = Buffer.concat([encodeFrame(FrameType.Input, 'a'), encodeFrame(FrameType.Resize, '{}')]);
	assert.deepStrictEqual(describeFrames(collect(new FrameReader(), [both])), [[FrameType.Input, 'a'], [FrameType.Resize, '{}']]);
});

function lengthHeader(length: number): Buffer {
	const bytes = Buffer.alloc(5);
	bytes[0] = FrameType.Input;
	bytes.writeUInt32LE(length, 1);
	return bytes;
}

test('the first frame may not pass 1 MiB, later frames may be 16 MiB', () => {
	assert.throws(() => new FrameReader().push(lengthHeader(1024 * 1024 + 1)), /too long/u);
	const reader = new FrameReader();
	reader.push(encodeFrame(FrameType.Hello, ''));
	assert.deepStrictEqual(reader.push(lengthHeader(16 * 1024 * 1024)), []);
});

test('a later frame over 16 MiB throws', () => {
	const reader = new FrameReader();
	reader.push(encodeFrame(FrameType.Hello, ''));
	assert.throws(() => reader.push(lengthHeader(16 * 1024 * 1024 + 1)), /too long/u);
});

function hello(fields: Record<string, string | number | object>): Buffer {
	return Buffer.from(JSON.stringify({ key, name: 'a', cols: 80, rows: 24, history: 0, ...fields }));
}

test('parses a good Hello, with and without create', () => {
	const create = { cwd: 'C:\\', env: { A: 'b' } };
	assert.deepStrictEqual([parseHello(hello({})), parseHello(hello({ create }))], [
		{ key, name: 'a', cols: 80, rows: 24, history: 0 },
		{ key, name: 'a', cols: 80, rows: 24, history: 0, create },
	]);
});

test('rejects every bad Hello', () => {
	const bad: Buffer[] = [
		Buffer.from('not json'),
		Buffer.from('[]'),
		hello({ key: 5 }),
		Buffer.from(JSON.stringify({ name: 'a', cols: 80, rows: 24, history: 0 })),
		hello({ name: '' }),
		hello({ cols: 0 }),
		hello({ cols: 1001 }),
		hello({ rows: 0 }),
		hello({ rows: 1.5 }),
		hello({ cols: '80' }),
		hello({ history: -1 }),
		hello({ create: 'yes' }),
		hello({ create: { cwd: 'C:\\', env: { A: 1 } } }),
		hello({ create: { cwd: 5, env: {} } }),
	];
	for (const payload of bad) {
		assert.throws(() => parseHello(payload), /Hello|JSON/u, payload.toString());
	}
});

test('parses a full and a minimal start request from the environment', () => {
	const full = { executable: 'powershell.exe', args: ['-NoLogo'], scriptsFolder: 'C:\\scripts' };
	assert.deepStrictEqual([
		parseStartRequest({ OPAQUE_TERMINAL_START: JSON.stringify(full) }),
		parseStartRequest({ OPAQUE_TERMINAL_START: JSON.stringify({ executable: 'cmd.exe', args: '/k' }) }),
		parseStartRequest({ OPAQUE_TERMINAL_START: JSON.stringify({ executable: 'cmd.exe' }) }),
	], [full, { executable: 'cmd.exe', args: '/k' }, { executable: 'cmd.exe' }]);
});

test('rejects a start request that is missing, not JSON or has a wrong type', () => {
	const bad: Record<string, string>[] = [
		{},
		{ OPAQUE_TERMINAL_START: 'not json' },
		{ OPAQUE_TERMINAL_START: JSON.stringify({ executable: 'x', args: 5 }) },
		{ OPAQUE_TERMINAL_START: JSON.stringify({ executable: 'x', args: [1] }) },
		{ OPAQUE_TERMINAL_START: JSON.stringify({ args: [] }) },
		{ OPAQUE_TERMINAL_START: JSON.stringify({ executable: 'x', scriptsFolder: 3 }) },
	];
	for (const env of bad) {
		assert.throws(() => parseStartRequest(env), /Start request|JSON/u, JSON.stringify(env));
	}
});

test('parses every control request', () => {
	const request = (fields: object): Buffer => Buffer.from(JSON.stringify({ key, ...fields }));
	assert.deepStrictEqual([
		parseControl(request({ op: 'list' })),
		parseControl(request({ op: 'list', details: true })),
		parseControl(request({ op: 'list', details: false })),
		parseControl(request({ op: 'kill', name: 'a' })),
		parseControl(request({ op: 'screen', name: 'a' })),
		parseControl(request({ op: 'quit' })),
	], [
		{ key, op: 'list' },
		{ key, op: 'list', details: true },
		{ key, op: 'list', details: false },
		{ key, op: 'kill', name: 'a' },
		{ key, op: 'screen', name: 'a' },
		{ key, op: 'quit' },
	]);
});

test('rejects every bad control request', () => {
	const bad = [
		Buffer.from('nope'),
		Buffer.from(JSON.stringify({ op: 'list' })),
		Buffer.from(JSON.stringify({ key, op: 'explode' })),
		Buffer.from(JSON.stringify({ key, op: 'kill' })),
		Buffer.from(JSON.stringify({ key, op: 'screen', name: 4 })),
		Buffer.from(JSON.stringify({ key: 1, op: 'list' })),
		Buffer.from(JSON.stringify({ key, op: 'list', details: 'yes' })),
		Buffer.from('null'),
	];
	for (const payload of bad) {
		assert.throws(() => parseControl(payload), /Control|JSON/u, payload.toString());
	}
});

test('parses a Resize and rejects a bad one', () => {
	assert.deepStrictEqual(parseResize(Buffer.from('{"cols":98,"rows":31}')), { cols: 98, rows: 31 });
	for (const bad of ['{"cols":0,"rows":5}', '{"cols":5}', '{"cols":5,"rows":1001}', 'x']) {
		assert.throws(() => parseResize(Buffer.from(bad)), /Resize/u, bad);
	}
});
