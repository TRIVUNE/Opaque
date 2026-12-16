import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { FaceSwitch, type FaceFindResult, type FaceSwitchEffects } from '../../view/faceSwitch.ts';

const first = '11111111-1111-1111-1111-111111111111';
const stop = `type ${JSON.stringify('\x03')}`;
const resume = `type ${JSON.stringify(`claude --resume ${first}\r`)}`;
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

/** A clock whose waits only finish when the test advances it. */
function fakeClock() {
	let now = 0;
	let waiting: { readonly until: number; readonly resolve: () => void } | undefined;
	return {
		wait: (ms: number): Promise<void> => new Promise<void>(resolve => { waiting = { until: now + ms, resolve }; }),
		advance: async (ms: number): Promise<void> => {
			now += ms;
			const current = waiting;
			if (current !== undefined && current.until <= now) {
				waiting = undefined;
				current.resolve();
				await tick();
			}
		},
	};
}

function setup() {
	const log: string[] = [];
	const faces: string[] = [];
	const clock = fakeClock();
	const answers: FaceFindResult[] = [];
	let findError: string | undefined;
	let openError: string | undefined;
	let removeError: string | undefined;
	const effects: FaceSwitchEffects = {
		find: async () => {
			log.push('find');
			if (findError !== undefined) {
				throw new Error(findError);
			}
			return answers.shift() ?? { session: null, busy: false, saved: true, atPrompt: true };
		},
		open: async (_paneId, session, again) => {
			log.push(`open ${session} ${again}`);
			if (openError !== undefined) {
				throw new Error(openError);
			}
			const count = log.filter(entry => entry.startsWith('open ')).length;
			return { url: `url${count}`, name: `name${count}` };
		},
		typeText: text => { log.push(`type ${JSON.stringify(text)}`); },
		showChat: (url, name) => { log.push(`show ${url} ${name}`); },
		removeChat: () => {
			log.push('remove');
			if (removeError !== undefined) {
				throw new Error(removeError);
			}
		},
		notice: words => { log.push(`notice ${words}`); },
		wait: clock.wait,
		changed: face => { faces.push(face.kind); },
	};
	const switcher = new FaceSwitch('p1', effects);
	return {
		switcher,
		log,
		faces,
		answers,
		clock,
		breakFind: (words: string | undefined) => { findError = words; },
		breakOpen: (words: string | undefined) => { openError = words; },
		breakRemove: (words: string | undefined) => { removeError = words; },
	};
}

type Setup = ReturnType<typeof setup>;

async function openChat(context: Setup): Promise<void> {
	context.answers.push({ session: first, busy: false, saved: true, atPrompt: false }, { session: first, busy: false, saved: true, atPrompt: false }, { session: null, busy: false, saved: true, atPrompt: false });
	const pending = context.switcher.toChat();
	await tick();
	await context.clock.advance(100);
	await context.clock.advance(100);
	await pending;
}

describe('FaceSwitch toChat', () => {
	test('says there is no session and leaves the terminal face usable', async () => {
		const context = setup();
		await context.switcher.toChat();
		assert.deepEqual(context.log, ['find', 'notice No Claude session in this terminal. Start claude first.']);
		assert.equal(context.switcher.face.kind, 'terminal');
	});

	test('refuses to switch while Claude is busy', async () => {
		const context = setup();
		context.answers.push({ session: first, busy: true, saved: true, atPrompt: false });
		await context.switcher.toChat();
		assert.deepEqual(context.log, ['find', 'notice Claude is working. Switch when it is done.']);
		assert.deepEqual(context.faces, ['ending', 'failed', 'terminal']);
	});

	test('does not stop Claude before it has a saved conversation', async () => {
		const context = setup();
		context.answers.push({ session: first, busy: false, saved: false, atPrompt: false });
		await context.switcher.toChat();
		assert.deepEqual(context.log, ['find', 'notice Send Claude a message first, then switch.']);
		assert.equal(context.switcher.face.kind, 'terminal');
	});

	test('stops Claude, waits for it to go, then shows the chat', async () => {
		const context = setup();
		context.answers.push({ session: first, busy: false, saved: true, atPrompt: false }, { session: first, busy: false, saved: true, atPrompt: false }, { session: null, busy: false, saved: true, atPrompt: false });
		const pending = context.switcher.toChat();
		await tick();
		assert.deepEqual(context.log, ['find', stop]);
		await context.clock.advance(100);
		assert.deepEqual(context.log, ['find', stop, stop, 'find']);
		await context.clock.advance(100);
		await pending;
		assert.deepEqual(context.log, ['find', stop, stop, 'find', 'find', `open ${first} false`, 'show url1 name1']);
		assert.equal(context.switcher.face.kind, 'chat');
		assert.deepEqual(context.faces, ['ending', 'opening', 'chat']);
	});

	test('gives up after eight seconds of polls that still see Claude', async () => {
		const context = setup();
		context.answers.push({ session: first, busy: false, saved: true, atPrompt: false }, ...Array.from({ length: 80 }, () => ({ session: first, busy: false, saved: true, atPrompt: false })));
		const pending = context.switcher.toChat();
		await tick();
		await context.clock.advance(100);
		for (let index = 0; index < 80; index++) {
			await context.clock.advance(100);
		}
		await pending;
		assert.equal(context.log.filter(entry => entry === 'find').length, 81);
		assert.equal(context.log.at(-1), 'notice Claude did not stop. Close it in the terminal, then switch.');
		assert.equal(context.switcher.face.kind, 'terminal');
		assert.ok(!context.log.some(entry => entry.startsWith('open ')));
	});

	test('shows a failure as a notice and can be tried again', async () => {
		const context = setup();
		context.breakFind('no connection');
		await context.switcher.toChat();
		assert.deepEqual(context.log, ['find', 'notice no connection']);
		assert.equal(context.switcher.face.kind, 'terminal');
		context.breakFind(undefined);
		await context.switcher.toChat();
		assert.deepEqual(context.log.slice(2), ['find', 'notice No Claude session in this terminal. Start claude first.']);
	});

	test('dismisses back to the terminal when opening fails', async () => {
		const context = setup();
		context.answers.push({ session: first, busy: false, saved: true, atPrompt: false }, { session: first, busy: false, saved: true, atPrompt: false }, { session: null, busy: false, saved: true, atPrompt: false });
		context.breakOpen('the chat did not start');
		const pending = context.switcher.toChat();
		await tick();
		await context.clock.advance(100);
		await context.clock.advance(100);
		await pending;
		assert.equal(context.log.at(-1), 'notice the chat did not start');
		assert.equal(context.switcher.face.kind, 'terminal');
	});

	test('a second click while moving does nothing', async () => {
		const context = setup();
		context.answers.push({ session: first, busy: false, saved: true, atPrompt: false }, { session: first, busy: false, saved: true, atPrompt: false }, { session: null, busy: false, saved: true, atPrompt: false });
		const pending = context.switcher.toChat();
		await context.switcher.toChat();
		await tick();
		assert.equal(context.log.filter(entry => entry === 'find').length, 1);
		await context.clock.advance(100);
		await context.clock.advance(100);
		await pending;
		assert.equal(context.log.filter(entry => entry === 'find').length, 3);
	});

	test('a disposed switcher does nothing after a wait', async () => {
		const context = setup();
		context.answers.push({ session: first, busy: false, saved: true, atPrompt: false });
		const pending = context.switcher.toChat();
		await tick();
		context.switcher.dispose();
		await context.clock.advance(100);
		await context.clock.advance(100);
		await pending;
		assert.ok(!context.log.some(entry => entry.startsWith('open ')));
		assert.ok(!context.log.some(entry => entry.startsWith('show ')));
	});
});

describe('FaceSwitch toTerminal', () => {
	test('does nothing unless the chat is showing', async () => {
		const context = setup();
		await context.switcher.toTerminal();
		assert.deepEqual(context.log, []);
		assert.equal(context.switcher.face.kind, 'terminal');
	});

	test('removes the chat and resumes the session in the terminal', async () => {
		const context = setup();
		await openChat(context);
		const before = context.log.length;
		await context.switcher.toTerminal();
		assert.deepEqual(context.log.slice(before), ['find', 'remove', resume]);
		assert.deepEqual(context.faces.slice(-2), ['returning', 'terminal']);
	});

	test('waits for the shell before it types, while Claude is still closing', async () => {
		const context = setup();
		await openChat(context);
		context.answers.push({ session: null, busy: false, saved: false, atPrompt: false });
		const before = context.log.length;
		const pending = context.switcher.toTerminal();
		await tick();
		assert.deepEqual(context.log.slice(before), ['find']);
		await context.clock.advance(100);
		await pending;
		assert.deepEqual(context.log.slice(before), ['find', 'find', 'remove', resume]);
	});

	test('keeps the chat while it reports working, and leaves when it stops', async () => {
		const context = setup();
		await openChat(context);
		context.switcher.frameMessage({ type: 'opx:chat', working: true });
		const before = context.log.length;
		await context.switcher.toTerminal();
		assert.deepEqual(context.log.slice(before), ['notice The chat is working. Switch when it is done.']);
		assert.equal(context.switcher.face.kind, 'chat');
		context.switcher.frameMessage({ type: 'opx:chat', working: false });
		await context.switcher.toTerminal();
		assert.deepEqual(context.log.slice(before + 1), ['find', 'remove', resume]);
		assert.equal(context.switcher.face.kind, 'terminal');
	});

	test('dismisses back to the chat when returning fails', async () => {
		const context = setup();
		await openChat(context);
		context.breakRemove('the frame is stuck');
		const before = context.log.length;
		await context.switcher.toTerminal();
		assert.deepEqual(context.log.slice(before), ['find', 'remove', 'notice the frame is stuck']);
		assert.equal(context.switcher.face.kind, 'chat');
		context.breakRemove(undefined);
		await context.switcher.toTerminal();
		assert.equal(context.switcher.face.kind, 'terminal');
	});
});

describe('FaceSwitch frame messages', () => {
	test('ignores messages that are not from the chat', async () => {
		const context = setup();
		await context.switcher.frameMessage({ type: 'opx:other' });
		await context.switcher.frameMessage({ type: 'opx:chat', working: 'yes' });
		await context.switcher.frameMessage('opx:sign-in');
		assert.deepEqual(context.log, []);
	});

	test('opens the chat again on sign-in, at most three times', async () => {
		const context = setup();
		await openChat(context);
		const before = context.log.length;
		await context.switcher.frameMessage({ type: 'opx:sign-in' });
		await context.switcher.frameMessage({ type: 'opx:sign-in' });
		await context.switcher.frameMessage({ type: 'opx:sign-in' });
		await context.switcher.frameMessage({ type: 'opx:sign-in' });
		assert.deepEqual(context.log.slice(before), [
			`open ${first} true`, 'show url2 name2',
			`open ${first} true`, 'show url3 name3',
			`open ${first} true`, 'show url4 name4',
		]);
		assert.equal(context.switcher.face.kind, 'chat');
	});

	test('a sign-in failure is shown and the chat stays usable', async () => {
		const context = setup();
		await openChat(context);
		const before = context.log.length;
		context.breakOpen('no sign-in');
		await context.switcher.frameMessage({ type: 'opx:sign-in' });
		assert.deepEqual(context.log.slice(before), [`open ${first} true`, 'notice no sign-in']);
		assert.equal(context.switcher.face.kind, 'chat');
	});
});
