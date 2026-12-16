import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Faces, type FacesDependencies } from '../faces.ts';

const first = '11111111-1111-1111-1111-111111111111';
const second = '22222222-2222-2222-2222-222222222222';

interface SetupOptions {
	readonly pid?: unknown;
	readonly status?: string;
	readonly sessions?: Readonly<Record<string, string>>;
	/** `null` makes the next url undefined, so the chat cannot start. */
	readonly url?: string | null;
	/** Whether Claude Code has written the conversation down. */
	readonly saved?: boolean;
	/** The foreground program's name, and the terminal's own pid. */
	readonly program?: string;
	readonly root?: number;
}

function setup(options: SetupOptions = {}) {
	const log: string[] = [];
	const calls: Array<[string, object | undefined]> = [];
	const state = { pid: 'pid' in options ? options.pid : 101 };
	const sessions = options.sessions ?? { '101': first, '102': second };
	const dependencies: FacesDependencies = {
		connection: {
			call: async <T>(method: string, params?: object): Promise<T> => {
				calls.push([method, params]);
				const pid = state.pid;
				return { pid: options.root, foreground: typeof pid === 'number' ? { pid, name: options.program } : null } as T;
			},
		},
		folder: '/cfg',
		readFile: async (file: string): Promise<string | undefined> => {
			const match = /(\d+)\.json$/u.exec(file);
			log.push(`read ${match?.[1] ?? 'none'}`);
			const id = match === null ? undefined : sessions[match[1] ?? ''];
			if (id === undefined || match === null) {
				return undefined;
			}
			return JSON.stringify({ pid: Number(match[1]), sessionId: id, cwd: `C:/work/${id}`, status: options.status ?? '' });
		},
		children: async (pid: number) => { log.push(`children ${pid}`); return []; },
		exists: async () => options.saved ?? true,
		addProject: async (folder: string) => { log.push(`add ${folder}`); },
		nextUrl: async (again: boolean) => {
			log.push(`url ${again}`);
			return options.url === null ? undefined : options.url ?? 'http://chat';
		},
	};
	return { faces: new Faces(dependencies), log, calls, state };
}

describe('Faces.find', () => {
	test('lists no child processes under Claude or under a PowerShell at its prompt, but does under a wrapper', async () => {
		const cases = [{ program: 'claude.exe', root: 1 }, { program: 'powershell.exe', root: 101 }, { program: 'cmd.exe', root: 1 }, { program: 'powershell.exe', root: 1 }];
		const listed: boolean[] = [];
		for (const options of cases) {
			const { faces, log } = setup({ ...options, sessions: {} });
			await faces.find('p1', 't1');
			listed.push(log.includes('children 101'));
		}
		assert.deepEqual(listed, [false, false, true, true]);
	});

	test('reads the foreground pid of the terminal and answers without the folder', async () => {
		const { faces, calls, log } = setup();
		assert.deepEqual(await faces.find('p1', 't1'), { session: first, busy: false, saved: true, atPrompt: false });
		assert.deepEqual(calls, [['terminal.get', { terminal: 't1' }]]);
		assert.deepEqual(log, ['read 101']);
	});

	test('finds no session without a positive integer pid', async () => {
		for (const pid of [0, -2, 1.5, '101', null, undefined]) {
			const { faces, log } = setup({ pid });
			assert.deepEqual(await faces.find('p1', 't1'), { session: null, busy: false, saved: false, atPrompt: false });
			assert.deepEqual(log, []);
		}
	});

	test('says when Claude Code has not saved the conversation yet', async () => {
		const { faces } = setup({ saved: false });
		assert.deepEqual(await faces.find('p1', 't1'), { session: first, busy: false, saved: false, atPrompt: false });
	});

	test('reports busy only for a busy session file', async () => {
		const busy = setup({ status: 'busy' });
		assert.deepEqual(await busy.faces.find('p1', 't1'), { session: first, busy: true, saved: true, atPrompt: false });
		const idle = setup({ status: 'working' });
		assert.deepEqual(await idle.faces.find('p1', 't1'), { session: first, busy: false, saved: true, atPrompt: false });
	});
});

describe('Faces.open', () => {
	test('adds the remembered folder, then opens the chat with a name for the page', async () => {
		const { faces, log } = setup();
		await faces.find('p1', 't1');
		const opened = await faces.open('p1', first, false);
		assert.deepEqual(log, ['read 101', 'url false', `add C:/work/${first}`]);
		assert.equal(opened.url, 'http://chat');
		const name: unknown = JSON.parse(opened.name);
		assert.deepEqual(name, { opx: 'chat', folder: `C:/work/${first}`, session: first });
	});

	test('passes again to the next url', async () => {
		const { faces, log } = setup();
		await faces.find('p1', 't1');
		await faces.open('p1', first, true);
		assert.deepEqual(log, ['read 101', 'url true', `add C:/work/${first}`]);
	});

	test('refuses a session the pane did not remember', async () => {
		const { faces, log } = setup();
		await assert.rejects(faces.open('p1', first, false));
		await faces.find('p1', 't1');
		await assert.rejects(faces.open('p1', second, false));
		assert.deepEqual(log, ['read 101']);
	});

	test('keeps the last session of a pane after Claude quits', async () => {
		const { faces, state, log } = setup({ sessions: { '101': first, '102': second } });
		await faces.find('p1', 't1');
		state.pid = 102;
		await faces.find('p2', 't2');
		state.pid = null;
		assert.deepEqual(await faces.find('p1', 't1'), { session: null, busy: false, saved: false, atPrompt: false });
		const opened = await faces.open('p1', first, false);
		const name: unknown = JSON.parse(opened.name);
		assert.deepEqual(name, { opx: 'chat', folder: `C:/work/${first}`, session: first });
		await assert.rejects(faces.open('p1', second, false));
		assert.ok(log.includes(`add C:/work/${first}`));
	});

	test('fails when the chat did not start', async () => {
		const { faces } = setup({ url: null });
		await faces.find('p1', 't1');
		await assert.rejects(faces.open('p1', first, false), /The chat did not start\./u);
	});
});

function setupTools() {
	const log: string[] = [];
	const dependencies: FacesDependencies = {
		connection: {
			call: async <T>(method: string, params?: object): Promise<T> => {
				log.push(`${method} ${JSON.stringify(params ?? {})}`);
				return { cwd: 'C:/work/folder' } as T;
			},
		},
		folder: '/cfg',
		readFile: async () => undefined,
		children: async () => [],
		exists: async () => true,
		addProject: async (folder: string) => { log.push(`add ${folder}`); },
		nextUrl: async (again: boolean) => { log.push(`url ${again}`); return 'http://page'; },
	};
	return { faces: new Faces(dependencies), log };
}

describe('Faces.tools', () => {
	test('reads the folder from hc and opens the tools view', async () => {
		const { faces, log } = setupTools();
		const result = await faces.tools('t1');
		assert.deepEqual(result, { url: 'http://page', name: JSON.stringify({ opx: 'tools', folder: 'C:/work/folder' }), folder: 'C:/work/folder' });
		assert.deepEqual(log, ['terminal.get {"terminal":"t1"}', 'url false', 'add C:/work/folder']);
	});

	test('takes the folder the shell is in now, not the one it started in', async () => {
		const faces = new Faces({
			connection: { call: async <T>(): Promise<T> => ({ cwd: 'C:/work', foreground: { cwd: 'C:/work/sub' } }) as T },
			folder: '/cfg',
			readFile: async () => undefined,
			children: async () => [],
			exists: async () => true,
			addProject: async () => undefined,
			nextUrl: async () => 'http://page',
		});
		assert.equal((await faces.tools('t1')).folder, 'C:/work/sub');
	});

	test('refuses when the pane has no folder', async () => {
		const log: string[] = [];
		const faces = new Faces({
			connection: { call: async <T>(): Promise<T> => ({ cwd: '' }) as T },
			folder: '/cfg',
			readFile: async () => undefined,
			children: async () => [],
			exists: async () => true,
			addProject: async (folder: string) => { log.push(`add ${folder}`); },
			nextUrl: async () => 'http://page',
		});
		await assert.rejects(faces.tools('t1'), /The pane has no folder\./u);
		assert.deepEqual(log, []);
	});

	test('fails when the page did not start', async () => {
		const log: string[] = [];
		const faces = new Faces({
			connection: { call: async <T>(): Promise<T> => ({ cwd: 'C:/work' }) as T },
			folder: '/cfg',
			readFile: async () => undefined,
			children: async () => [],
			exists: async () => true,
			addProject: async (folder: string) => { log.push(`add ${folder}`); },
			nextUrl: async () => undefined,
		});
		await assert.rejects(faces.tools('t1'), /The tools did not start\./u);
		assert.deepEqual(log, []);
	});
});
