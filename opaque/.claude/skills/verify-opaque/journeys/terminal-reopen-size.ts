// Journey: a kept PowerShell after Opaque is closed and opened again (bug B28). The first line typed into it must sit right
// after the prompt. This journey starts its own two runs of Opaque on one profile, so it needs no start.ps1 run. It uses its own
// terminal server: it sets OPAQUE_TERMINAL_SESSION=opxtrial and stops that server before and after. Set B28_LOG to a file to get the resize log
// of the pty host (when the build has the temporary logging) and B28_BASE to the profile folder (default: a folder under TEMP).
import { type Page } from 'playwright-core';
import { mkdirSync, writeFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { check } from '../scripts/opaque.ts';
import { control, readRows, session as runSession, wait } from '../scripts/keptTerminals.ts';

const base = process.env.B28_BASE ?? join(tmpdir(), 'opaque-b28');
const session = (steps: (page: Page) => Promise<void>) => runSession(base, steps);

/** The sizes (columns by rows) the server has for its live terminals. */
async function serverSizes(): Promise<string> {
	const reply = await control('list');
	return (reply?.terminals ?? []).map(terminal => `${terminal.cols}x${terminal.rows}`).join(' ');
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
