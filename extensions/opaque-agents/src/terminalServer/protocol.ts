/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The wire format between the terminal server and its viewers. A frame is [type u8][length u32 little-endian][payload].
// Everything that comes from a connection is checked here, once; the rest of the server trusts the types.

/** The kind of a frame. The numbers match the native viewer (proto-attach.c). A constant object, not an enum: Node runs the tests with type stripping, which has no enums. */
export const FrameType = {
	Hello: 1,
	Input: 2,
	Resize: 3,
	Screen: 4,
	Output: 5,
	Exit: 6,
	Control: 7,
	ControlReply: 8,
} as const;
export type FrameType = typeof FrameType[keyof typeof FrameType];

/** One whole frame. */
export interface Frame {
	readonly type: number;
	readonly payload: Buffer;
}

/** The longest first frame of a connection, which comes before the key is checked. */
export const maxFirstFrameBytes = 1024 * 1024;
/** The longest frame after the first. */
export const maxFrameBytes = 16 * 1024 * 1024;
const headerBytes = 5;
const maxSize = 1000;

/**
 * Makes one frame.
 * @param type The kind of frame.
 * @param payload Text (written as UTF-8) or bytes.
 */
export function encodeFrame(type: FrameType, payload: string | Uint8Array): Buffer {
	const body = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : Buffer.from(payload);
	const header = Buffer.alloc(headerBytes);
	header[0] = type;
	header.writeUInt32LE(body.length, 1);
	return Buffer.concat([header, body]);
}

/** Cuts a byte stream into whole frames. */
export class FrameReader {
	private buffered: Buffer = Buffer.alloc(0);
	private isFirstFrame = true;

	/**
	 * Adds a chunk and returns the frames it completes.
	 * @param chunk The next bytes of the connection.
	 * @throws When a frame announces a length over the limit: the caller must close the connection.
	 */
	push(chunk: Uint8Array): Frame[] {
		this.buffered = Buffer.concat([this.buffered, chunk]);
		const frames: Frame[] = [];
		while (this.buffered.length >= headerBytes) {
			const length = this.buffered.readUInt32LE(1);
			const limit = this.isFirstFrame ? maxFirstFrameBytes : maxFrameBytes;
			if (length > limit) {
				throw new Error(`Frame too long: ${length} bytes, the limit is ${limit}.`);
			}
			if (this.buffered.length < headerBytes + length) {
				break;
			}
			frames.push({ type: this.buffered[0], payload: this.buffered.subarray(headerBytes, headerBytes + length) });
			this.buffered = this.buffered.subarray(headerBytes + length);
			this.isFirstFrame = false;
		}
		return frames;
	}
}

/** Where and with which environment to start a shell that does not exist yet. What to start is in `env.OPAQUE_TERMINAL_START` (see `parseStartRequest`). */
export interface CreateRequest {
	readonly cwd: string;
	readonly env: Readonly<Record<string, string>>;
}

/** What shell to start: the content of the environment variable OPAQUE_TERMINAL_START, which the native attach program passes on unread. */
export interface StartRequest {
	readonly executable: string;
	readonly args?: readonly string[] | string;
	readonly scriptsFolder?: string;
}

/** The first frame of a viewer connection: which terminal to show, and at which size. */
export interface Hello {
	readonly key: string;
	readonly name: string;
	readonly cols: number;
	readonly rows: number;
	/** Lines of scrollback sent with the screen on attach. */
	readonly history: number;
	readonly create?: CreateRequest;
}

/** The payload of a Resize frame. */
export interface Size {
	readonly cols: number;
	readonly rows: number;
}

/** A request on a control connection. */
export type ControlRequest =
	| { readonly key: string; readonly op: 'list'; readonly details?: boolean }
	| { readonly key: string; readonly op: 'kill'; readonly name: string }
	| { readonly key: string; readonly op: 'screen'; readonly name: string }
	| { readonly key: string; readonly op: 'quit' };

/** The payload of an Exit frame. */
export type ExitNotice =
	| { readonly reason: 'exited'; readonly code: number }
	| { readonly reason: 'taken' }
	| { readonly reason: 'missing' };

/** The reply to `list`. */
export interface ListReply {
	readonly terminals: readonly { readonly name: string; readonly pid: number; readonly cols: number; readonly rows: number; readonly viewer: boolean; readonly cwd?: string; readonly memoryBytes?: number | null }[];
}

/** The reply to `screen`. */
export interface ScreenReply {
	readonly lines: readonly string[];
	readonly cols: number;
	readonly rows: number;
}

/** A plain JSON object, as read from the wire and not yet checked. */
interface JsonObject {
	readonly [field: string]: JsonValue;
}
type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject;

function parseJsonObject(payload: Uint8Array, what: string): JsonObject {
	let value: JsonValue;
	try {
		value = JSON.parse(Buffer.from(payload).toString('utf8')) as JsonValue;
	} catch {
		throw new Error(`${what}: the payload is not JSON.`);
	}
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		throw new Error(`${what}: the payload is not an object.`);
	}
	return value;
}

function readString(object: JsonObject, field: string, what: string, isEmptyAllowed = true): string {
	const value = object[field];
	if (typeof value !== 'string' || !isEmptyAllowed && value.length === 0) {
		throw new Error(`${what}: "${field}" must be ${isEmptyAllowed ? 'a string' : 'a non-empty string'}.`);
	}
	return value;
}

function readInteger(object: JsonObject, field: string, what: string, min: number, max: number): number {
	const value = object[field];
	if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
		throw new Error(`${what}: "${field}" must be an integer from ${min} to ${max}.`);
	}
	return value;
}

function readOptionalBoolean(object: JsonObject, field: string, what: string): boolean | undefined {
	const value = object[field];
	if (value !== undefined && typeof value !== 'boolean') {
		throw new Error(`${what}: "${field}" must be true or false.`);
	}
	return value;
}

function readStringList(value: JsonValue, field: string, what: string): string[] {
	if (!Array.isArray(value) || !value.every(item => typeof item === 'string')) {
		throw new Error(`${what}: "${field}" must be a list of strings.`);
	}
	return value as string[];
}

function parseCreate(value: JsonValue, what: string): CreateRequest {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		throw new Error(`${what}: "create" must be an object.`);
	}
	const cwd = readString(value, 'cwd', what);
	const env = value.env;
	if (typeof env !== 'object' || env === null || Array.isArray(env) || !Object.values(env).every(item => typeof item === 'string')) {
		throw new Error(`${what}: "env" must be an object of strings.`);
	}
	return { cwd, env: env as Record<string, string> };
}

/**
 * Reads what shell to start from the environment of a create request.
 * @param env The environment of the create request.
 * @throws When OPAQUE_TERMINAL_START is missing, is not JSON, or has a field of the wrong type.
 */
export function parseStartRequest(env: Readonly<Record<string, string>>): StartRequest {
	const what = 'Start request';
	const text = env.OPAQUE_TERMINAL_START;
	if (text === undefined) {
		throw new Error(`${what}: OPAQUE_TERMINAL_START is missing.`);
	}
	const object = parseJsonObject(Buffer.from(text, 'utf8'), what);
	const executable = readString(object, 'executable', what, false);
	const args = object.args === undefined ? undefined : typeof object.args === 'string' ? object.args : readStringList(object.args, 'args', what);
	const scriptsFolder = object.scriptsFolder === undefined ? undefined : readString(object, 'scriptsFolder', what);
	return {
		executable,
		...args === undefined ? {} : { args },
		...scriptsFolder === undefined ? {} : { scriptsFolder },
	};
}

/**
 * Checks the first frame of a viewer connection.
 * @param payload The payload of a Hello frame.
 * @throws When any field is missing or has the wrong type or range.
 */
export function parseHello(payload: Uint8Array): Hello {
	const what = 'Hello';
	const object = parseJsonObject(payload, what);
	const key = readString(object, 'key', what);
	const name = readString(object, 'name', what, false);
	const cols = readInteger(object, 'cols', what, 1, maxSize);
	const rows = readInteger(object, 'rows', what, 1, maxSize);
	const history = readInteger(object, 'history', what, 0, Number.MAX_SAFE_INTEGER);
	const create = object.create === undefined ? undefined : parseCreate(object.create, what);
	return { key, name, cols, rows, history, ...create === undefined ? {} : { create } };
}

/**
 * Checks a request on a control connection.
 * @param payload The payload of a Control frame.
 * @throws When the key or the operation is missing or unknown.
 */
export function parseControl(payload: Uint8Array): ControlRequest {
	const what = 'Control';
	const object = parseJsonObject(payload, what);
	const key = readString(object, 'key', what);
	switch (object.op) {
		case 'list': {
			const details = readOptionalBoolean(object, 'details', what);
			return { key, op: 'list', ...details === undefined ? {} : { details } };
		}
		case 'quit':
			return { key, op: 'quit' };
		case 'kill':
		case 'screen':
			return { key, op: object.op, name: readString(object, 'name', what, false) };
		default:
			throw new Error(`${what}: unknown operation.`);
	}
}

/**
 * Checks the payload of a Resize frame.
 * @param payload The payload of a Resize frame.
 * @throws When cols or rows is not an integer from 1 to 1000.
 */
export function parseResize(payload: Uint8Array): Size {
	const what = 'Resize';
	const object = parseJsonObject(payload, what);
	return { cols: readInteger(object, 'cols', what, 1, maxSize), rows: readInteger(object, 'rows', what, 1, maxSize) };
}
