import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Bridge, ensureTerminal, type BridgeConnection, type ExtensionMessage } from '../bridge.ts';
import type { Faces } from '../faces.ts';
import type { HcStream } from '../hc/connection.ts';

/** A stream that records what the relay does to it and lets the test push output. */
function fakeStream() {
	const log: string[] = [];
	let dataListener: ((bytes: Uint8Array) => void) | undefined;
	let closeListener: ((reason: string) => void) | undefined;
	const stream = {
		channel: 1,
		onData: (listener: (bytes: Uint8Array) => void) => { dataListener = listener; return { dispose() { } }; },
		onClose: (listener: (reason: string) => void) => { closeListener = listener; return { dispose() { } }; },
		onSizeControl: () => ({ dispose() { } }),
		consumed: (count: number) => log.push('consumed ' + count),
		send: (bytes: Uint8Array) => log.push('send ' + Array.from(bytes).join(',')),
		reply: (bytes: Uint8Array) => log.push('reply ' + Array.from(bytes).join(',')),
		resize: (cols: number, rows: number) => log.push(`resize ${cols}x${rows}`),
		focus: () => { },
		detach: () => log.push('detach'),
	} satisfies HcStream;
	return { stream, log, output: (bytes: Uint8Array) => dataListener?.(bytes), close: (reason: string) => closeListener?.(reason) };
}

const allowed = new Map([['p1', 't1'], ['p2', 't9']]);

function setup() {
	const fake = fakeStream();
	const calls: string[] = [];
	const connection: BridgeConnection = {
		call: async <T>(method: string) => { calls.push(method); return { ok: true } as T; },
		onEvent: () => ({ dispose() { } }),
		attach: async (address, cols, rows) => { calls.push(`attach ${address} ${cols}x${rows}`); return fake.stream; },
	};
	const posted: ExtensionMessage[] = [];
	const bridge = new Bridge(connection, message => posted.push(message), allowed);
	return { bridge, fake, calls, posted };
}

const tick = () => new Promise(resolve => setImmediate(resolve));

describe('Bridge', () => {
	test('relays output as its own buffer and gives credit only when the webview confirms', async () => {
		const { bridge, fake, posted } = setup();
		bridge.handle({ type: 'attach', paneId: 'p1', address: 't1', cols: 80, rows: 24 });
		await tick();
		const backing = new Uint8Array([9, 1, 2, 9]);
		fake.output(backing.subarray(1, 3));
		const message = posted[0];
		assert.equal(message.type, 'output');
		assert.deepEqual(Array.from(new Uint8Array((message as { bytes: ArrayBuffer }).bytes)), [1, 2]);
		assert.deepEqual(fake.log, []);
		bridge.handle({ type: 'consumed', paneId: 'p1', count: 2 });
		assert.deepEqual(fake.log, ['consumed 2']);
	});

	test('sends input, replies and sizes to the stream', async () => {
		const { bridge, fake, calls } = setup();
		bridge.handle({ type: 'attach', paneId: 'p1', address: 't1', cols: 80, rows: 24 });
		await tick();
		bridge.handle({ type: 'input', paneId: 'p1', bytes: new Uint8Array([104, 105]).buffer });
		bridge.handle({ type: 'reply', paneId: 'p1', bytes: new Uint8Array([27]) });
		bridge.handle({ type: 'resize', paneId: 'p1', cols: 100, rows: 30 });
		assert.deepEqual(calls, ['attach t1 80x24']);
		assert.deepEqual(fake.log, ['send 104,105', 'reply 27', 'resize 100x30']);
	});

	test('tells the webview when a stream closes or the attach fails', async () => {
		const { bridge, fake, posted } = setup();
		bridge.handle({ type: 'attach', paneId: 'p1', address: 't1', cols: 80, rows: 24 });
		await tick();
		fake.close('exited');
		assert.deepEqual(posted, [{ type: 'closed', paneId: 'p1', reason: 'exited' }]);
		const failing = new Bridge({ call: async () => ({}) as never, onEvent: () => ({ dispose() { } }), attach: async () => { throw new Error('no terminal t9'); } }, message => posted.push(message), allowed);
		failing.handle({ type: 'attach', paneId: 'p2', address: 't9', cols: 1, rows: 1 });
		await tick();
		assert.deepEqual(posted[1], { type: 'closed', paneId: 'p2', reason: 'no terminal t9' });
	});

	test('detaches on dispose', async () => {
		const { bridge, fake } = setup();
		bridge.handle({ type: 'attach', paneId: 'p1', address: 't1', cols: 80, rows: 24 });
		await tick();
		bridge.dispose();
		assert.deepEqual(fake.log, ['detach']);
	});
});

describe('Bridge validation', () => {
	test('ignores bad messages without throwing, and still works for a good one', async () => {
		const { bridge, fake, calls } = setup();
		const warn = console.warn;
		console.warn = () => { };
		try {
			const bad = [
				null, 'text', { type: 'nope' }, { type: 5 },
				{ type: 'attach', paneId: 'other', address: 't1', cols: 80, rows: 24 },
				{ type: 'attach', paneId: 'p1', address: 't77', cols: 80, rows: 24 },
				{ type: 'attach', paneId: 'p1', address: 't1', cols: 0, rows: 24 },
				{ type: 'attach', paneId: 'p1', address: 't1', cols: 80, rows: 1001 },
				{ type: 'input', paneId: 'p1', bytes: new Uint8Array(1) },
				{ type: 'call', id: 1, method: 'terminal.send', params: {} },
			];
			for (const message of bad) {
				assert.doesNotThrow(() => bridge.handle(message as never));
			}
			await tick();
			assert.deepEqual(calls, []);
			bridge.handle({ type: 'attach', paneId: 'p1', address: 't1', cols: 80, rows: 24 });
			await tick();
			const badAttached = [
				{ type: 'consumed', paneId: 'p1', count: -1 },
				{ type: 'consumed', paneId: 'p1', count: 1.5 },
				{ type: 'consumed', paneId: 'p1', count: 'x' },
				{ type: 'input', paneId: 'p1', bytes: new Uint8Array(2 * 1024 * 1024) },
				{ type: 'input', paneId: 'p1', bytes: 'text' },
				{ type: 'resize', paneId: 'p1', cols: -3, rows: 5 },
				{ type: 'input', paneId: 'p2', bytes: new Uint8Array(1) },
			];
			for (const message of badAttached) {
				assert.doesNotThrow(() => bridge.handle(message as never));
			}
			assert.deepEqual(fake.log, []);
			bridge.handle({ type: 'consumed', paneId: 'p1', count: 3 });
			assert.deepEqual(fake.log, ['consumed 3']);
		} finally {
			console.warn = warn;
		}
	});

	test('lets the allowed methods through', async () => {
		const { bridge, calls, posted } = setup();
		bridge.handle({ type: 'call', id: 4, method: 'terminal.list' });
		await tick();
		assert.deepEqual(calls, ['terminal.list']);
		assert.deepEqual(posted, [{ type: 'result', id: 4, value: { ok: true } }]);
	});

	test('a second attach of the same pane detaches the first and drops its listeners', async () => {
		const first = fakeStream();
		const second = fakeStream();
		const streams = [first, second];
		const connection: BridgeConnection = {
			call: async <T>() => ({}) as T,
			onEvent: () => ({ dispose() { } }),
			attach: async () => streams.shift()!.stream,
		};
		const posted: ExtensionMessage[] = [];
		const bridge = new Bridge(connection, message => posted.push(message), allowed);
		bridge.handle({ type: 'attach', paneId: 'p1', address: 't1', cols: 80, rows: 24 });
		await tick();
		bridge.handle({ type: 'attach', paneId: 'p1', address: 't1', cols: 80, rows: 24 });
		await tick();
		assert.deepEqual(first.log, ['detach']);
		bridge.handle({ type: 'input', paneId: 'p1', bytes: new Uint8Array([65]) });
		assert.deepEqual(second.log, ['send 65']);
	});

	test('an attach that finishes after a newer one is detached and ignored', async () => {
		const first = fakeStream();
		const second = fakeStream();
		const releases: Array<() => void> = [];
		const streams = [first, second];
		const connection: BridgeConnection = {
			call: async <T>() => ({}) as T,
			onEvent: () => ({ dispose() { } }),
			attach: () => { const fake = streams.shift()!; return new Promise(resolve => { releases.push(() => resolve(fake.stream)); }); },
		};
		const bridge = new Bridge(connection, () => { }, allowed);
		bridge.handle({ type: 'attach', paneId: 'p1', address: 't1', cols: 80, rows: 24 });
		bridge.handle({ type: 'attach', paneId: 'p1', address: 't1', cols: 90, rows: 24 });
		releases[1]();
		await tick();
		releases[0]();
		await tick();
		assert.deepEqual(first.log, ['detach']);
		bridge.handle({ type: 'input', paneId: 'p1', bytes: new Uint8Array([66]) });
		assert.deepEqual(second.log, ['send 66']);
	});
});

describe('ensureTerminal', () => {
	test('reuses a terminal with the name and runs one when there is none', async () => {
		const calls: Array<[string, object | undefined]> = [];
		const connection = (names: string[]): BridgeConnection => ({
			call: async <T>(method: string, params?: object) => {
				calls.push([method, params]);
				return (method === 'terminal.list' ? { terminals: names.map((name, index) => ({ address: 't' + index, name })) } : { address: 't9' }) as T;
			},
			onEvent: () => ({ dispose() { } }),
			attach: async () => { throw new Error('unused'); },
		});
		assert.equal(await ensureTerminal(connection(['other', 'opx-agents-1']), 'opx-agents-1'), 't1');
		assert.equal(calls.length, 1);
		assert.equal(await ensureTerminal(connection(['other']), 'opx-agents-1', 'C:/work'), 't9');
		assert.deepEqual(calls[2], ['terminal.run', { name: 'opx-agents-1', no_parent: true, outlive_parent: true, cwd: 'C:/work' }]);
	});
});

describe('Bridge new terminals', () => {
	test('runs the shell itself, allows the address it got, and refuses a pane id that is taken', async () => {
		const fake = fakeStream();
		const calls: Array<[string, object | undefined]> = [];
		const connection: BridgeConnection = {
			call: async <T>(method: string, params?: object) => { calls.push([method, params]); return { address: 't42' } as T; },
			onEvent: () => ({ dispose() { } }),
			attach: async (address) => { calls.push(['attach ' + address, undefined]); return fake.stream; },
		};
		const posted: ExtensionMessage[] = [];
		const bridge = new Bridge(connection, message => posted.push(message), new Map([['p1', 't1']]));
		bridge.handle({ type: 'attach', paneId: 'p9', address: 't42', cols: 80, rows: 24 });
		await tick();
		assert.deepEqual(calls, []);
		bridge.handle({ type: 'newTerminal', id: 5, paneId: 'p9', cwd: 'C:/work' });
		await tick();
		assert.deepEqual(calls, [['terminal.run', { no_parent: true, outlive_parent: true, cwd: 'C:/work' }]]);
		assert.deepEqual(posted, [{ type: 'result', id: 5, value: { address: 't42' } }]);
		bridge.handle({ type: 'attach', paneId: 'p9', address: 't42', cols: 80, rows: 24 });
		await tick();
		assert.equal(calls[1][0], 'attach t42');
		const warn = console.warn;
		console.warn = () => { };
		try {
			bridge.handle({ type: 'newTerminal', id: 6, paneId: 'p1' });
			bridge.handle({ type: 'newTerminal', id: 7, paneId: 'p9' });
			await tick();
		} finally {
			console.warn = warn;
		}
		assert.equal(calls.length, 2);
		// A refused request still gets an answer, so the view never waits for it.
		assert.deepEqual(posted.slice(1).map(message => (message as { id?: number }).id), [6, 7]);
		assert.deepEqual(posted.slice(1).map(message => typeof (message as { error?: string }).error), ['string', 'string']);
	});
});

describe('Bridge detach', () => {
	test('detach ends the stream, refuses later input and cancels an attach on its way', async () => {
		const { bridge, fake } = setup();
		bridge.handle({ type: 'attach', paneId: 'p1', address: 't1', cols: 80, rows: 24 });
		await tick();
		bridge.handle({ type: 'detach', paneId: 'p1' });
		assert.deepEqual(fake.log, ['detach']);
		bridge.handle({ type: 'input', paneId: 'p1', bytes: new Uint8Array([65]) });
		assert.deepEqual(fake.log, ['detach']);
		const release: Array<() => void> = [];
		const late = fakeStream();
		const bridge2 = new Bridge({ call: async <T>() => ({}) as T, onEvent: () => ({ dispose() { } }), attach: () => new Promise(resolve => { release.push(() => resolve(late.stream)); }) }, () => { }, allowed);
		bridge2.handle({ type: 'attach', paneId: 'p1', address: 't1', cols: 80, rows: 24 });
		bridge2.handle({ type: 'detach', paneId: 'p1' });
		release[0]();
		await tick();
		assert.deepEqual(late.log, ['detach']);
	});
});

test('a new terminal without a folder starts in the default folder of the extension', async () => {
	const calls: Array<[string, object | undefined]> = [];
	const connection: BridgeConnection = {
		call: async <T>(method: string, params?: object) => { calls.push([method, params]); return { address: 't42' } as T; },
		onEvent: () => ({ dispose() { } }),
		attach: async () => { throw new Error('unused'); },
	};
	const bridge = new Bridge(connection, () => { }, new Map(), 'C:/project');
	bridge.handle({ type: 'newTerminal', id: 1, paneId: 'p1' });
	bridge.handle({ type: 'newTerminal', id: 2, paneId: 'p2', cwd: '' });
	bridge.handle({ type: 'newTerminal', id: 3, paneId: 'p3', cwd: 'C:/work' });
	await new Promise(resolve => setTimeout(resolve, 20));
	assert.deepEqual(calls.map(([, params]) => (params as { cwd?: string }).cwd), ['C:/project', 'C:/project', 'C:/work']);
});

describe('Bridge face messages', () => {
	const session = '11111111-1111-1111-1111-111111111111';

	function faces(): { readonly fake: Pick<Faces, 'find' | 'open' | 'tools'>; readonly log: string[] } {
		const log: string[] = [];
		const fake: Pick<Faces, 'find' | 'open' | 'tools'> = {
			tools: async address => { log.push(`tools ${address}`); return { url: 'http://tools', name: 'tools', folder: 'C:/work' }; },
			find: async (paneId, address) => { log.push(`find ${paneId} ${address}`); return { session, busy: false, saved: true, atPrompt: false }; },
			open: async (paneId, id, again) => { log.push(`open ${paneId} ${id} ${again}`); return { url: 'http://chat', name: 'chat' }; },
		};
		return { fake, log };
	}

	function bridgeWith(fake: Pick<Faces, 'find' | 'open' | 'tools'>, openBrowser?: () => void) {
		const posted: ExtensionMessage[] = [];
		const connection: BridgeConnection = {
			call: async <T>() => ({}) as T,
			onEvent: () => ({ dispose() { } }),
			attach: async () => { throw new Error('unused'); },
		};
		return { bridge: new Bridge(connection, message => posted.push(message), allowed, undefined, fake, openBrowser), posted };
	}

	test('answers find and open with the address the extension allowed', async () => {
		const { fake, log } = faces();
		const { bridge, posted } = bridgeWith(fake);
		bridge.handle({ type: 'faceFind', id: 1, paneId: 'p1' });
		bridge.handle({ type: 'faceOpen', id: 2, paneId: 'p1', session, again: true });
		await tick();
		assert.deepEqual(log, [`find p1 t1`, `open p1 ${session} true`]);
		assert.deepEqual(posted, [
			{ type: 'result', id: 1, value: { session, busy: false, saved: true, atPrompt: false } },
			{ type: 'result', id: 2, value: { url: 'http://chat', name: 'chat' } },
		]);
	});

	test('refuses bad pane ids, sessions and flags with an answer', async () => {
		const { fake, log } = faces();
		const { bridge, posted } = bridgeWith(fake);
		const warn = console.warn;
		console.warn = () => { };
		try {
			bridge.handle({ type: 'faceFind', id: 1, paneId: 'other' });
			bridge.handle({ type: 'faceOpen', id: 2, paneId: 'p1', session: 'not-a-uuid', again: false });
			bridge.handle({ type: 'faceOpen', id: 3, paneId: 'p1', session, again: 'yes' as never });
			await tick();
		} finally {
			console.warn = warn;
		}
		assert.deepEqual(log, []);
		assert.deepEqual(posted.map(message => message.type), ['result', 'result', 'result']);
		assert.deepEqual(posted.map(message => (message as { id: number }).id), [1, 2, 3]);
		assert.deepEqual(posted.map(message => typeof (message as { error?: string }).error), ['string', 'string', 'string']);
	});

	test('refuses both face messages when no face switcher was given', async () => {
		const posted: ExtensionMessage[] = [];
		const bridge = new Bridge({ call: async <T>() => ({}) as T, onEvent: () => ({ dispose() { } }), attach: async () => { throw new Error('unused'); } }, message => posted.push(message), allowed);
		const warn = console.warn;
		console.warn = () => { };
		try {
			bridge.handle({ type: 'faceFind', id: 1, paneId: 'p1' });
			bridge.handle({ type: 'faceOpen', id: 2, paneId: 'p1', session, again: false });
			await tick();
		} finally {
			console.warn = warn;
		}
		assert.deepEqual(posted.map(message => (message as { error?: string }).error), ['The request was refused', 'The request was refused']);
	});

	test('opens the tools of the allowed terminal, and the browser when asked', async () => {
		const { fake, log } = faces();
		const { bridge, posted } = bridgeWith(fake, () => { log.push('browser'); });
		const warn = console.warn;
		console.warn = () => { };
		try {
			bridge.handle({ type: 'toolsOpen', id: 1, paneId: 'p1' });
			bridge.handle({ type: 'toolsOpen', id: 2, paneId: 'other' });
			bridge.handle({ type: 'openBrowser' });
			await tick();
		} finally {
			console.warn = warn;
		}
		assert.deepEqual(log, ['tools t1', 'browser']);
		assert.deepEqual(posted, [
			{ type: 'result', id: 2, error: 'The request was refused' },
			{ type: 'result', id: 1, value: { url: 'http://tools', name: 'tools', folder: 'C:/work' } },
		]);
	});
});
