import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { openTools, type ToolsDependencies } from '../tools.ts';

function setup(terminal: object, url: string | undefined = 'http://page') {
	const log: string[] = [];
	const dependencies: ToolsDependencies = {
		connection: {
			call: async <T>(method: string, params?: object): Promise<T> => {
				log.push(`${method} ${JSON.stringify(params ?? {})}`);
				return terminal as T;
			},
		},
		addProject: async folder => { log.push(`add ${folder}`); },
		nextUrl: async again => { log.push(`url ${again}`); return url; },
	};
	return { dependencies, log };
}

describe('openTools', () => {
	test('reads the folder from hc and opens the tools view', async () => {
		const { dependencies, log } = setup({ cwd: 'C:/work/folder' });
		const page = await openTools(dependencies, 't1', false);
		assert.deepEqual(page, { url: 'http://page', name: JSON.stringify({ opx: 'tools', folder: 'C:/work/folder' }) });
		assert.deepEqual(log, ['terminal.get {"terminal":"t1"}', 'url false', 'add C:/work/folder']);
	});

	test('takes the folder the shell is in now, and asks for a new sign-in when told', async () => {
		const { dependencies, log } = setup({ cwd: 'C:/work', foreground: { cwd: 'C:/work/sub' } });
		await openTools(dependencies, 't1', true);
		assert.deepEqual(log.slice(1), ['url true', 'add C:/work/sub']);
	});

	test('refuses when the pane has no folder', async () => {
		const { dependencies, log } = setup({ cwd: '' });
		await assert.rejects(openTools(dependencies, 't1', false), /The pane has no folder\./u);
		assert.deepEqual(log.slice(1), []);
	});

	test('fails when the page did not start', async () => {
		const { dependencies, log } = setup({ cwd: 'C:/work' });
		dependencies.nextUrl = async () => undefined;
		await assert.rejects(openTools(dependencies, 't1', false), /The tools did not start\./u);
		assert.deepEqual(log.slice(1), []);
	});
});
