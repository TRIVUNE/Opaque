// Shared steps for the journeys of kept terminals: they start their own runs of Opaque on one profile and use the
// terminal server of the test session opxtrial (OPAQUE_TERMINAL_SESSION), never the user's own.
import { chromium, type Page } from 'playwright-core';
import { spawn } from 'node:child_process';
import { connect } from 'node:net';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { check } from './opaque.ts';
import { encodeFrame, FrameReader, FrameType } from '../../../../../extensions/opaque-agents/src/terminalServer/protocol.ts';

export const repo = resolve(import.meta.dirname, '..', '..', '..', '..', '..');
const port = 9575;
/** The test session's state folder, as the terminal server uses it (terminalServerPlace in aliveTerminal.ts). */
export const stateDir = join(process.env.LOCALAPPDATA ?? '', 'Opaque', 'terminals', 'opxtrial');
const serverFile = join(stateDir, 'server.json');
export const wait = (ms: number) => new Promise(resolveWait => setTimeout(resolveWait, ms));

const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(CLAUDE|VSCODE_|HC_|ELECTRON_RUN_AS_NODE)/.test(key))) as Record<string, string>;
Object.assign(env, { NODE_ENV: 'development', VSCODE_DEV: '1', VSCODE_CLI: '1', OPAQUE_TERMINAL_SESSION: 'opxtrial' });

/** Sends one control request to the test session's server. Undefined: no server runs. */
export async function control(op: 'list' | 'quit'): Promise<{ terminals?: { cols: number; rows: number }[] } | undefined> {
	if (!existsSync(serverFile)) {
		return undefined;
	}
	const { pipe, key } = JSON.parse(readFileSync(serverFile, 'utf8')) as { pipe: string; key: string };
	return new Promise(resolveReply => {
		const socket = connect(pipe);
		const reader = new FrameReader();
		socket.on('error', () => resolveReply(undefined));
		socket.on('data', chunk => {
			const reply = reader.push(chunk).find(frame => frame.type === FrameType.ControlReply);
			if (reply) {
				socket.end();
				resolveReply(JSON.parse(reply.payload.toString('utf8')));
			}
		});
		socket.write(encodeFrame(FrameType.Control, JSON.stringify({ key, op })));
	});
}

/**
 * Starts Opaque on the profile in `base`, runs the steps, then closes it with Alt+F4 as a user does.
 * @param base The folder of the profile: `u` user data, `e` extensions, `s` shared data, `w` the second workspace folder.
 * @param steps What to do in the window.
 */
export async function session(base: string, steps: (page: Page) => Promise<void>): Promise<void> {
	const child = spawn(join(repo, '.build', 'electron', 'Opaque.exe'), [repo, join(base, 'w'), '--disable-workspace-trust', '--disable-extension=vscode.vscode-api-tests',
		`--user-data-dir=${join(base, 'u')}`, `--extensions-dir=${join(base, 'e')}`, `--shared-data-dir=${join(base, 's')}`, `--remote-debugging-port=${port}`], { cwd: repo, env, stdio: 'ignore' });
	let browser;
	try {
		for (let tries = 0; tries < 200 && !browser; tries++) {
			await wait(300);
			browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => undefined);
		}
		check(!!browser, 'Opaque answers on the debug port');
		let page: Page | undefined;
		for (let tries = 0; tries < 200 && !page; tries++) {
			page = browser.contexts().flatMap(context => context.pages()).find(candidate => candidate.url().includes('workbench'));
			await wait(200);
		}
		check(!!page, 'the workbench page exists');
		await page.waitForFunction(() => performance.getEntriesByName('code/didStartWorkbench').length > 0, null, { timeout: 90000 });
		await wait(6000);
		await steps(page);
		await page.keyboard.press('Alt+F4').catch(() => { });
	} finally {
		await browser?.close().catch(() => { });
		for (let waited = 0; child.exitCode === null && waited < 15000; waited += 200) {
			await wait(200);
		}
		if (child.exitCode === null) {
			child.kill();
		}
	}
}

/** The text of every visible row of the visible terminals. */
export function readRows(page: Page): Promise<string[]> {
	return page.evaluate(() => [...document.querySelectorAll('.terminal-group')].filter(group => (group as HTMLElement).offsetParent)
		.flatMap(group => [...group.querySelectorAll('.xterm-rows > div')].map(row => (row.textContent ?? '').replace(/\u00a0/g, ' ').trimEnd())));
}

/** Waits until a visible row matches, up to 20 seconds. */
export async function waitForRow(page: Page, pattern: RegExp): Promise<boolean> {
	for (let tries = 0; tries < 100; tries++) {
		if ((await readRows(page)).some(row => pattern.test(row))) {
			return true;
		}
		await wait(200);
	}
	return false;
}
