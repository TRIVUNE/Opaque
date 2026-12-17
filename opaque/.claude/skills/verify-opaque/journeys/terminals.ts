// Journey: four PowerShell terminals in a 2 by 2 grid, from the opaque-terminal extension (Step 4.b): a full-window
// terminal, split right, split down, then split down in the first. Needs extensions/opaque-terminal/dist (pnpm run build-fast).
import type { Page } from 'playwright';
import { runJourney, dismissFirstRun, runCommand, shot, check } from '../scripts/opaque.ts';

const terminalSelector = '.part.editor .terminal-wrapper .xterm';

/** Runs a command and waits until one more terminal is shown and has settled. */
async function addTerminal(page: Page, title: string): Promise<void> {
	const before = await page.locator(terminalSelector).count();
	await runCommand(page, title);
	for (let tries = 0; tries < 100 && await page.locator(terminalSelector).count() === before; tries++) {
		await page.waitForTimeout(100);
	}
	await page.waitForTimeout(1500);
}

await runJourney('terminals', async (page, result) => {
	await dismissFirstRun(page);
	await addTerminal(page, 'Toggle Full-Window Terminal');
	await addTerminal(page, 'Split Terminal Right');
	await addTerminal(page, 'Split Terminal Down');
	await page.locator(terminalSelector).first().click();
	await page.waitForTimeout(500);
	await addTerminal(page, 'Split Terminal Down');
	const count = await page.locator(terminalSelector).count();
	result.seen.terminals = count;
	result.seen.shot = await shot(page, 'terminals');
	check(count === 4, `four PowerShell terminals in a grid (seen ${count})`);
	result.steps.push('Toggle Full-Window Terminal, Split Terminal Right, Split Terminal Down, then Split Terminal Down in the first');
});
