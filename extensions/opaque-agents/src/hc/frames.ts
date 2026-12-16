/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/** Frame kinds of herdr-core's framed mode. */
export const FrameKind = {
	Data: 0,
	Credit: 1,
	Close: 2,
	Resize: 3,
	Focus: 4,
	Facts: 5,
	AutomaticInput: 6,
	SizeControl: 7,
} as const;
// A const object, not an enum: node's TypeScript stripping used by the tests cannot run enums.
export type FrameKind = typeof FrameKind[keyof typeof FrameKind];

/** One frame: `[channel u32 LE][kind u8][len u32 LE][payload]`. */
export interface Frame {
	channel: number;
	kind: FrameKind;
	payload: Uint8Array;
}

const headerSize = 9;
const maxPayload = 16 * 1024 * 1024;

/** Encodes a frame to bytes. */
export function encodeFrame(frame: Frame): Uint8Array {
	if (frame.payload.length > maxPayload) {
		throw new Error('Frame payload is over 16 MiB');
	}
	const bytes = new Uint8Array(headerSize + frame.payload.length);
	const view = new DataView(bytes.buffer);
	view.setUint32(0, frame.channel, true);
	view.setUint8(4, frame.kind);
	view.setUint32(5, frame.payload.length, true);
	bytes.set(frame.payload, headerSize);
	return bytes;
}

/**
 * Reads frames from a byte stream. Chunks are queued, not joined: bytes are copied once,
 * into the header or the payload that needs them.
 */
export class FrameReader {
	private chunks: Uint8Array[] = [];
	private offset = 0;
	private buffered = 0;

	/** Adds a chunk and returns every frame it completes. Throws on a payload over 16 MiB. */
	push(chunk: Uint8Array): Frame[] {
		if (chunk.length > 0) {
			this.chunks.push(chunk);
			this.buffered += chunk.length;
		}
		const frames: Frame[] = [];
		while (this.buffered >= headerSize) {
			const header = this.peek(headerSize);
			const view = new DataView(header.buffer, header.byteOffset, headerSize);
			const length = view.getUint32(5, true);
			if (length > maxPayload) {
				throw new Error('Frame payload is over 16 MiB');
			}
			if (this.buffered < headerSize + length) {
				break;
			}
			const channel = view.getUint32(0, true);
			const kind = view.getUint8(4) as FrameKind;
			this.skip(headerSize);
			frames.push({ channel, kind, payload: this.take(length) });
		}
		return frames;
	}

	/** Copies the first `count` buffered bytes without consuming them. */
	private peek(count: number): Uint8Array {
		const first = this.chunks[0];
		if (first.length - this.offset >= count) {
			return first.subarray(this.offset, this.offset + count);
		}
		const out = new Uint8Array(count);
		this.copyInto(out, count);
		return out;
	}

	private skip(count: number): void {
		this.consume(count, undefined);
	}

	private take(count: number): Uint8Array {
		const out = new Uint8Array(count);
		this.consume(count, out);
		return out;
	}

	private copyInto(out: Uint8Array, count: number): void {
		let written = 0;
		let offset = this.offset;
		for (let i = 0; written < count; i++) {
			const part = this.chunks[i].subarray(offset, offset + count - written);
			out.set(part, written);
			written += part.length;
			offset = 0;
		}
	}

	private consume(count: number, out: Uint8Array | undefined): void {
		let remaining = count;
		let written = 0;
		while (remaining > 0) {
			const chunk = this.chunks[0];
			const part = chunk.subarray(this.offset, this.offset + remaining);
			out?.set(part, written);
			written += part.length;
			remaining -= part.length;
			this.buffered -= part.length;
			this.offset += part.length;
			if (this.offset === chunk.length) {
				this.chunks.shift();
				this.offset = 0;
			}
		}
	}
}
