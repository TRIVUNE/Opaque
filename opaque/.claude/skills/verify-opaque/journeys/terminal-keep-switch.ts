// Journey: the switch for kept terminals (task 3b step 4). Off: a new terminal is VS Code's own and the server keeps no shell.
// The status bar says so after Opaque opens again. On again: the next terminal is kept, the list shows it with its folder and
// memory, and its stop button ends it. It starts its own Opaque runs on one profile and uses the session opxtrial only.
import { type Page } from 'playwright-core';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { check } from '../scripts/opaque.ts';
import { control, session, wait, waitForRow } from '../scripts/keptTerminals.ts';

const base = join(tmpdir(), 'opaque-keep-switch');
const settingsFile = join(base, 'u', 'User', 'settings.json');

function writeSettings(keepAlive: boolean): void {
	writeFileSync(settingsFile, JSON.stringify({
		'workbench.startupEditor': 'none', 'update.mode': 'none', 'workbench.welcomePage.experimentalOnboarding': false,
		'terminal.integrated.gpuAcceleration': 'off', 'terminal.integrated.cwd': homedir(), 'security.workspace.trust.enabled': false,
		'opaque.terminals.keepAlive': keepAlive,
	}));
}

async function statusText(page: Page): Promise<string> {
	const item = page.locator('.statusbar-item').filter({ hasText: 'Kept:' }).first();
	await item.waitFor({ timeout: 20000 });
	return (await item.innerText()).trim();
}

async function keptCount(): Promise<number> {
	return (await control('list'))?.terminals?.length ?? 0;
}

async function openPowerShell(page: Page): Promise<void> {
	await page.keyboard.press('Control+Alt+Shift+Digit1');
	check(await waitForRow(page, /^PS /), 'a PowerShell prompt shows');
	await wait(1500);
}

rmSync(base, { recursive: true, force: true });
mkdirSync(join(base, 'u', 'User'), { recursive: true });
mkdirSync(join(base, 'w'), { recursive: true });
writeSettings(false);
writeFileSync(join(base, 'u', 'User', 'keybindings.json'), JSON.stringify([
	{ key: 'ctrl+alt+shift+1', command: 'workbench.action.terminal.newWithProfile', args: { profileName: 'PowerShell' } },
	{ key: 'ctrl+alt+shift+2', command: 'opaque.terminals.toggleKeepAlive' },
	{ key: 'ctrl+alt+shift+3', command: 'opaque.terminals.showKept' },
]));

const seen: Record<string, unknown> = {};
let failure: string | undefined;
try {
	await control('quit');
	await session(base, async page => {
		seen.statusOff = await statusText(page);
		check(/Kept: Off/.test(seen.statusOff as string), `the status bar says off (seen "${seen.statusOff}")`);
		await openPowerShell(page);
		seen.keptWhileOff = await keptCount();
		check(seen.keptWhileOff === 0, 'with the switch off the server keeps no shell');
	});
	seen.keptAfterClose = await keptCount();
	check(seen.keptAfterClose === 0, 'no shell is left after Opaque closes');

	await session(base, async page => {
		seen.statusOffAfterReopen = await statusText(page);
		check(/Kept: Off/.test(seen.statusOffAfterReopen as string), 'the status bar still says off after Opaque opens again');
		await page.keyboard.press('Control+Alt+Shift+Digit2');
		await wait(1500);
		seen.statusOn = await statusText(page);
		check(/Kept: \d/.test(seen.statusOn as string), `the status bar says on (seen "${seen.statusOn}")`);
		await openPowerShell(page);
		seen.keptWhileOn = await keptCount();
		check(seen.keptWhileOn === 1, `with the switch on the new shell is kept (seen ${seen.keptWhileOn})`);
		seen.statusOneKept = await statusText(page);
		check(/Kept: 1/.test(seen.statusOneKept as string), `the status bar counts it (seen "${seen.statusOneKept}")`);

		await page.keyboard.press('Control+Alt+Shift+Digit3');
		const row = page.locator('.quick-input-list .monaco-list-row').first();
		await row.waitFor({ timeout: 20000 });
		seen.listRow = (await row.innerText()).replace(/\s+/g, ' ').trim();
		await page.screenshot({ path: join(base, 'terminal-keep-switch-list.png') });
		check(/MB|KB|GB/.test(seen.listRow as string), `the list shows the shell with its memory (seen "${seen.listRow}")`);
		await row.hover();
		await row.locator('.action-label.codicon-trash').click();
		for (let tries = 0; tries < 50 && await keptCount() > 0; tries++) {
			await wait(200);
		}
		seen.keptAfterStop = await keptCount();
		check(seen.keptAfterStop === 0, 'the stop button ends the shell');
		await page.keyboard.press('Escape');
	});
} catch (error) {
	failure = error instanceof Error ? error.message : String(error);
}
await control('quit');
console.log(JSON.stringify({ journey: 'terminal-keep-switch', passed: !failure, failure, seen }, null, '\t'));
process.exit(failure ? 1 : 0);
