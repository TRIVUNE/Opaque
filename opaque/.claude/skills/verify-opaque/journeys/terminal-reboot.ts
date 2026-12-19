// Journey: kept terminals after a PC restart (task 3b step 3). A PowerShell and a Git Bash each move to a folder of
// their own with `cd`, Opaque closes, and the terminal server of the test session is stopped with its shells, as a restart
// does. When Opaque opens again, each terminal must show its old screen and a new shell in the folder it moved to.
// It starts its own two runs of Opaque on one profile (needs no start.ps1 run) and uses the session opxtrial only.
import { type Page } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { check } from '../scripts/opaque.ts';
import { control, readRows, session, stateDir, wait, waitForRow } from '../scripts/keptTerminals.ts';

const base = join(tmpdir(), 'opaque-reboot');
/** The folders the shells move to. The `;` and the space test how the shell reports its folder (escaped as \x3b). */
const folders = { powershell: join(base, 'w', 'kept;pwsh'), bash: join(base, 'w', 'kept bash') };
const savedFile = join(stateDir, 'terminals.json');

/** The Git Bash form of a Windows path: C:\a\b is /c/a/b. */
function bashPath(windowsPath: string): string {
	return windowsPath.replace(/^([A-Za-z]):/, (_, drive: string) => `/${drive.toLowerCase()}`).replace(/\\/g, '/');
}

/** Opens a terminal with the given keys, waits for its prompt, moves it to a folder and prints a marker. */
async function openAndMove(page: Page, keys: string, prompt: RegExp, cd: string, marker: string): Promise<void> {
	await page.keyboard.press(keys);
	// Only the visible terminal counts: with two, the first one in the page is hidden.
	check(await waitForRow(page, prompt), `the prompt for ${marker} shows`);
	await wait(1500);
	await page.keyboard.type(`${cd}\r`);
	await wait(1000);
	await page.keyboard.type(`echo ${marker}\r`);
	check(await waitForRow(page, new RegExp(`^${marker}$`)), `${marker} is printed`);
}

/**
 * Checks the visible terminal after the restart: a new shell in the saved folder, and above it the old screen with a
 * restore notice. On Windows VS Code puts the saved screen in the scrollback and starts the shell on an empty view
 * (ptyService.ts, postRestoreMessage), so the old screen is read after scrolling to the top.
 */
async function checkRevived(page: Page, seen: Record<string, unknown>): Promise<void> {
	// Long rows wrap in a narrow terminal, so match only the start of a prompt, and let the shell compare its own folder.
	const hasPrompt = await waitForRow(page, /MINGW64|^PS |> ?$/);
	if (!hasPrompt) {
		seen.noPromptRows = (await readRows(page)).filter(Boolean).slice(-10);
		await page.screenshot({ path: join(base, 'terminal-reboot-no-prompt.png') });
	}
	check(hasPrompt, 'a prompt shows');
	await wait(3000);
	const isBash = (await readRows(page)).some(row => row.includes('MINGW64'));
	const kind = isBash ? 'bash' : 'powershell';
	await page.locator('.terminal-group .xterm-screen').filter({ visible: true }).first().click();
	// Git Bash's $PWD can be a mount such as /tmp; pwd -W gives the Windows folder (with / for \\).
	await page.keyboard.type(isBash
		? `[ "$(pwd -W)" = "${folders.bash.replace(/\\/g, '/')}" ] && echo cwd-ok || echo cwd-wrong\r`
		: `if ($PWD.Path -eq '${folders.powershell}') { 'cwd-ok' } else { 'cwd-wrong' }\r`);
	check(await waitForRow(page, /^cwd-(ok|wrong)$/), `the ${kind} shell answers`);
	const after = (await readRows(page)).filter(Boolean);
	const here = after.findLast(row => /^cwd-(ok|wrong)$/.test(row)) ?? '';
	// The old screen can be taller than the view when long rows wrap: read it page by page from the top.
	await page.keyboard.press('Control+Alt+Shift+Digit7');
	await wait(1000);
	await page.screenshot({ path: join(base, `terminal-reboot-${kind}.png`) });
	const top: string[] = [];
	for (let pageCount = 0; pageCount < 6; pageCount++) {
		top.push(...(await readRows(page)).filter(Boolean));
		await page.keyboard.press('Control+Alt+Shift+Digit9');
		await wait(300);
	}
	await page.keyboard.press('Control+Alt+Shift+Digit8');
	seen[kind] = { here, lastRows: after.slice(-4), topRows: top.slice(0, 12) };
	check(here === 'cwd-ok', `the ${kind} shell starts in ${folders[kind]} (the shell says ${here})`);
	check(top.some(row => row === `marker-${kind}`), `the old ${kind} screen is shown above`);
	check(top.some(row => row.includes('History restored')), `the ${kind} terminal shows "History restored"`);
}

rmSync(base, { recursive: true, force: true });
mkdirSync(join(base, 'u', 'User'), { recursive: true });
mkdirSync(folders.powershell, { recursive: true });
mkdirSync(folders.bash, { recursive: true });
writeFileSync(join(base, 'u', 'User', 'settings.json'), JSON.stringify({
	'workbench.startupEditor': 'none', 'update.mode': 'none', 'workbench.welcomePage.experimentalOnboarding': false,
	'terminal.integrated.gpuAcceleration': 'off', 'terminal.integrated.cwd': homedir(), 'security.workspace.trust.enabled': false,
}));
writeFileSync(join(base, 'u', 'User', 'keybindings.json'), JSON.stringify([
	{ key: 'ctrl+alt+shift+1', command: 'workbench.action.terminal.newWithProfile', args: { profileName: 'PowerShell' } },
	{ key: 'ctrl+alt+shift+5', command: 'workbench.action.terminal.newWithProfile', args: { profileName: 'Git Bash' } },
	{ key: 'ctrl+alt+shift+6', command: 'workbench.action.terminal.focusNext' },
	{ key: 'ctrl+alt+shift+7', command: 'workbench.action.terminal.scrollToTop' },
	{ key: 'ctrl+alt+shift+8', command: 'workbench.action.terminal.scrollToBottom' },
	{ key: 'ctrl+alt+shift+9', command: 'workbench.action.terminal.scrollDownPage' },
]));

const seen: Record<string, unknown> = {};
let failure: string | undefined;
try {
	await control('quit');
	await session(base, async page => {
		await openAndMove(page, 'Control+Alt+Shift+Digit1', /^PS .*> ?$/, `cd '${folders.powershell}'`, 'marker-powershell');
		await openAndMove(page, 'Control+Alt+Shift+Digit5', /\$ ?$/, `cd "${bashPath(folders.bash)}"`, 'marker-bash');
		await wait(2500); // the server saves folders 1 second after a change
	});
	// The restart: the server and its shells end. Only what is on disk is left.
	await control('quit');
	await wait(1500);
	seen.saved = existsSync(savedFile) ? JSON.parse(readFileSync(savedFile, 'utf8')) : 'missing';
	await session(base, async page => {
		await checkRevived(page, seen);
		await page.keyboard.press('Control+Alt+Shift+Digit6');
		await wait(1500);
		await checkRevived(page, seen);
		check(seen.bash !== undefined && seen.powershell !== undefined, 'both terminals came back');
	});
	check(seen.saved !== 'missing', 'terminals.json is kept when the server ends');
} catch (error) {
	failure = error instanceof Error ? error.message : String(error);
}
await control('quit');
console.log(JSON.stringify({ journey: 'terminal-reboot', passed: !failure, failure, seen }, null, '\t'));
process.exit(failure ? 1 : 0);
