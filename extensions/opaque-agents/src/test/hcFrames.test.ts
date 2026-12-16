/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeFrame, FrameKind, FrameReader, type Frame } from '../hc/frames.ts';

function plain(frame: Frame) {
	return { channel: frame.channel, kind: frame.kind, payload: Array.from(frame.payload) };
}

test('round-trips every kind', () => {
	const kinds = [
		FrameKind.Data, FrameKind.Credit, FrameKind.Close, FrameKind.Resize,
		FrameKind.Focus, FrameKind.Facts, FrameKind.AutomaticInput, FrameKind.SizeControl,
	];
	const frames = kinds.map((kind, index): Frame => ({ channel: 0x01020304 + index, kind, payload: new Uint8Array([index, 255, 0]) }));
	const reader = new FrameReader();
	const read = frames.flatMap(frame => reader.push(encodeFrame(frame)));
	assert.deepStrictEqual(read.map(plain), frames.map(plain));
});

test('encodes little-endian header', () => {
	const bytes = encodeFrame({ channel: 1, kind: FrameKind.Resize, payload: new Uint8Array([9, 8]) });
	assert.deepStrictEqual(Array.from(bytes), [1, 0, 0, 0, 3, 2, 0, 0, 0, 9, 8]);
});

test('reads a frame split over three chunks', () => {
	const bytes = encodeFrame({ channel: 7, kind: FrameKind.Data, payload: new Uint8Array([1, 2, 3, 4, 5]) });
	const reader = new FrameReader();
	const results = [
		reader.push(bytes.subarray(0, 4)),
		reader.push(bytes.subarray(4, 11)),
		reader.push(bytes.subarray(11)),
	];
	assert.deepStrictEqual(results.map(frames => frames.map(plain)), [
		[], [], [{ channel: 7, kind: FrameKind.Data, payload: [1, 2, 3, 4, 5] }],
	]);
});

test('reads two frames from one chunk', () => {
	const first = encodeFrame({ channel: 1, kind: FrameKind.Data, payload: new Uint8Array([1]) });
	const second = encodeFrame({ channel: 2, kind: FrameKind.Close, payload: new Uint8Array(0) });
	const both = new Uint8Array(first.length + second.length);
	both.set(first, 0);
	both.set(second, first.length);
	assert.deepStrictEqual(new FrameReader().push(both).map(plain), [
		{ channel: 1, kind: FrameKind.Data, payload: [1] },
		{ channel: 2, kind: FrameKind.Close, payload: [] },
	]);
});

test('reads a large payload pushed in small chunks', () => {
	const payload = new Uint8Array(2 * 1024 * 1024).map((_, index) => index % 251);
	const bytes = encodeFrame({ channel: 3, kind: FrameKind.Data, payload });
	const reader = new FrameReader();
	let frames: Frame[] = [];
	for (let offset = 0; offset < bytes.length; offset += 1024) {
		frames = frames.concat(reader.push(bytes.subarray(offset, offset + 1024)));
	}
	assert.equal(frames.length, 1);
	assert.deepStrictEqual(frames[0].payload, payload);
});

test('rejects a length over 16 MiB', () => {
	const header = new Uint8Array(9);
	new DataView(header.buffer).setUint32(5, 16 * 1024 * 1024 + 1, true);
	assert.throws(() => new FrameReader().push(header), /16 MiB/);
	assert.throws(() => encodeFrame({ channel: 0, kind: FrameKind.Data, payload: new Uint8Array(16 * 1024 * 1024 + 1) }), /16 MiB/);
});
