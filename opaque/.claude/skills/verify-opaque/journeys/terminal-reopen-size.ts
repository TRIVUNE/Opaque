// Journey: a kept PowerShell after Opaque is closed and opened again (bug B28). The first line typed into it must sit right
// after the prompt. This journey starts its own two runs of Opaque on one profile, so it needs no start.ps1 run. It uses its own
// terminal server: it sets OPAQUE_TERMINAL_SESSION=opxtrial and stops that server before and after. Set B28_LOG to a file to get the resize log
// of the pty host (when the build has the temporary logging) and B28_BASE to the profile folder (default: a folder under TEMP).
import { chromium, type Page } from 'playwright-core';
import { spawn } from 'node:child_process';
import { connect } from 'node:net';
import { mkdirSync, writeFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { check } from '../scripts/opaque.ts';
import { encodeFrame, FrameReader, FrameType } from '../../../../../extensions/opaque-agents/src/terminalServer/protocol.ts';

const repo = resolve(import.meta.dirname, '..', '..', '..', '..', '..');
const base = process.env.B28_BASE ?? join(tmpdir(), 'opaque-b28');
const port = 9575;
/** The test session's server.json, as the terminal server writes it (terminalServerPlace in aliveTerminal.ts). */
const serverFile = join(process.env.LOCALAPPDATA ?? '', 'Opaque', 'terminals', 'opxtrial', 'server.json');
const wait = (ms: number) => new Promise(resolveWait => setTimeout(resolveWait, ms));

const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(CLAUDE|VSCODE_|HC_|ELECTRON_RUN_AS_NODE)/.test(key))) as Record<string, string>;
Object.assign(env, { NODE_ENV: 'development', VSCODE_DEV: '1', VSCODE_CLI: '1', OPAQUE_TERMINAL_SESSION: 'opxtrial' });

/** Sends one control request to the test session's server. Undefined: no server runs. */
async function control(op: 'list' | 'quit'): Promise<{ terminals?: { cols: number; rows: number }[] } | undefined> {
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

/** The sizes (columns by rows) the server has for its live terminals. */
async function serverSizes(): Promise<string> {
	const reply = await control('list');
	return (reply?.terminals ?? []).map(terminal => `${terminal.cols}x${terminal.rows}`).join(' ');
}

/** Starts Opaque on the profile, runs the steps, then closes it with Alt+F4 as a user does. */
async function session(steps: (page: Page) => Promise<void>): Promise<void> {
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
function readRows(page: Page): Promise<string[]> {
	return page.evaluate(() => [...document.querySelectorAll('.terminal-group')].filter(group => (group as HTMLElement).offsetParent)
		.flatMap(group => [...group.querySelectorAll('.xterm-rows > div')].map(row => (row.textContent ?? '').replace(/\u00a0/g, ' ').trimEnd())));
}

/** The place of the cursor in the visible terminal: its row and its column in the row. */
function readCursor(page: Page): Promise<{ row: number; column: number; text: string } | undefined> {
	return page.evaluate(() => {
		const cursor = [...document.querySelectorAll('.terminal-group .xterm-rows .xterm-cursor')].find(element => (element as HTMLElement).offsetParent);
		const row = cursor?.parentElement;
		if (!cursor || !row) {
			return undefined;
		}
		const rows = [...row.parentElement!.children];
		const before = [...row.childNodes].slice(0, [...row.childNodes].indexOf(cursor)).reduce((sum, node) => sum + (node.textContent ?? '').length, 0);
		return { row: rows.indexOf(row), column: before, text: (row.textContent ?? '').replace(/\u00a0/g, ' ').trimEnd() };
	});
}

// A profile left by an earlier run restores its terminals, and our server starts them again: start from an empty one.
// Only the default folder is emptied; a folder given in B28_BASE is the caller's.
if (!process.env.B28_BASE) {
	rmSync(base, { recursive: true, force: true });
}
mkdirSync(join(base, 'u', 'User'), { recursive: true });
mkdirSync(join(base, 'w'), { recursive: true });
writeFileSync(join(base, 'u', 'User', 'settings.json'), JSON.stringify({
	'workbench.startupEditor': 'none', 'update.mode': 'none', 'workbench.welcomePage.experimentalOnboarding': false,
	'terminal.integrated.gpuAcceleration': 'off', 'terminal.integrated.cwd': homedir(), // a short prompt, as the user has 'security.workspace.trust.enabled': false,
}));
writeFileSync(join(base, 'u', 'User', 'keybindings.json'), JSON.stringify([
	{ key: 'ctrl+alt+shift+1', command: 'workbench.action.terminal.newWithProfile', args: { profileName: 'PowerShell' } },
	{ key: 'ctrl+alt+shift+2', command: 'opaque.mode.multiplexer' },
	{ key: 'ctrl+alt+shift+3', command: 'workbench.action.togglePanel' },
	{ key: 'ctrl+alt+shift+4', command: 'workbench.action.increaseViewSize' },
]));

/** B28_VARIANT: what changes in the first session before it closes: window, panel, multiplexer, or hidden (panel hidden, shown again after the reopen). */
const variant = process.env.B28_VARIANT ?? '';
async function changeBeforeClose(page: Page): Promise<void> {
	if (variant === 'window') {
		await page.evaluate(() => window.resizeTo(1000, 700));
	} else if (variant === 'panel') {
		for (let count = 0; count < 4; count++) {
			await page.keyboard.press('Control+Alt+Shift+Digit4');
		}
	} else if (variant === 'multiplexer') {
		await page.keyboard.press('Control+Alt+Shift+Digit2');
	} else if (variant === 'hidden') {
		await page.keyboard.press('Control+Alt+Shift+Digit3');
	}
	await wait(2500);
}
await control('quit');
if (process.env.B28_LOG && existsSync(process.env.B28_LOG)) {
	rmSync(process.env.B28_LOG);
}

const seen: Record<string, unknown> = {};
let failure: string | undefined;
try {
	await session(async page => {
		await page.keyboard.press('Control+Alt+Shift+Digit1');
		await page.locator('.terminal-group .xterm-rows').first().waitFor({ timeout: 30000 });
		for (let tries = 0; tries < 100 && !(await readRows(page)).some(row => /^PS .*> ?$/.test(row)); tries++) {
			await wait(200);
		}
		await wait(1500);
		await page.keyboard.type('1..40 | % { "line $_" }\r');
		await wait(1500);
		await page.keyboard.type('echo first\r');
		await wait(2000);
		await changeBeforeClose(page);
		seen.serverSizesFirstRun = await serverSizes();
	});

	const sizes: string[] = [];
	const started = Date.now();
	let lastSizes = '';
	const timer = setInterval(() => {
		serverSizes().then(now => {
			if (now !== lastSizes) {
				lastSizes = now;
				sizes.push(`${Date.now() - started}ms ${now}`);
			}
		}, () => { });
	}, 150);
	try {
		await session(async page => {
			clearInterval(timer);
			if (variant === 'hidden') {
				await wait(Number(process.env.B28_SETTLE ?? 4000));
				await page.keyboard.press('Control+Alt+Shift+Digit3');
			}
			for (let tries = 0; tries < 100 && !(await readRows(page)).some(row => /echo first/.test(row)); tries++) {
				await wait(200);
			}
			await wait(Number(process.env.B28_SETTLE ?? 4000));
			await page.locator('.terminal-group .xterm-screen').first().click();
			await page.keyboard.type('echo typed');
			await wait(1500);
			const rows = await readRows(page);
			const cursor = await readCursor(page);
			seen.rows = rows.filter(Boolean).slice(-8);
			seen.cursor = cursor;
			seen.serverSizesSecondRun = await serverSizes();
			await page.screenshot({ path: join(base, 'terminal-reopen-size.png') });
			const typedRows = rows.filter(row => row.includes('echo typed'));
			check(typedRows.length === 1, `the typed text is on one row (seen ${JSON.stringify(seen.rows)})`);
			check(/^PS [^>]*> echo typed$/.test(typedRows[0]), `the typed text sits right after the prompt (seen "${typedRows[0]}")`);
			check(rows.filter(Boolean).at(-1) === typedRows[0], `the typed row is the last row (seen ${JSON.stringify(seen.rows)})`);
		});
	} finally {
		clearInterval(timer);
		seen.serverSizeSequence = sizes;
	}
} catch (error) {
	failure = error instanceof Error ? error.message : String(error);
}
if (process.env.B28_LOG && existsSync(process.env.B28_LOG)) {
	seen.ptyLog = readFileSync(process.env.B28_LOG, 'utf8').trim().split('\n');
}
await control('quit');
console.log(JSON.stringify({ journey: 'terminal-reopen-size', passed: !failure, failure, seen }, null, '\t'));
process.exit(failure ? 1 : 0);
