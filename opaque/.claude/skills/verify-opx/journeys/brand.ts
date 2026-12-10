// Journey: the OPX mark in the title bar, the faint mark of an empty window, and the start page from its command.
import type { Page } from 'playwright-core';
import { check, connect, dismissFirstRun, runJourney, shot } from '../scripts/opx.ts';

/** Runs a command from the command palette by its title. */
async function runCommand(page: Page, title: string): Promise<void> {
	await page.keyboard.press('F1');
	await page.locator('.quick-input-widget').waitFor({ state: 'visible' });
	await page.keyboard.type(title, { delay: 40 });
	await page.locator('.quick-input-list .monaco-list-row', { hasText: title }).first().waitFor();
	await page.keyboard.press('Enter');
}

// Phase 1: close the folder; the window reloads as an empty window.
{
	const { browser, page } = await connect();
	await dismissFirstRun(page);
	// Close Folder (Ctrl+K F); the palette lists it only under another name in some builds.
	await page.keyboard.press('Control+k');
	await page.keyboard.press('f');
	await browser.close();
	await new Promise(done => setTimeout(done, 4000));
}

// Phase 2: the reloaded empty window.
await runJourney('brand', async (page, result) => {
	await dismissFirstRun(page);
	const appIcon = await page.locator('.titlebar-left .window-appicon').evaluate(icon => {
		const style = getComputedStyle(icon);
		return { mask: style.maskImage, image: style.backgroundImage };
	});
	result.seen.appIcon = appIcon;
	check(appIcon.mask.includes('svg') && appIcon.image === 'none', 'the title bar draws the mono OPX mark as a mask');

	const letterpress = page.locator('.editor-group-watermark .letterpress');
	await letterpress.waitFor();
	result.seen.letterpress = await letterpress.evaluate(mark => getComputedStyle(mark).backgroundImage.slice(0, 80));
	check(await page.locator('.opaque-start').count() === 0, 'an empty window shows no start page by itself');
	result.steps.push('closed the folder: the empty window shows the faint mark and no start page');
	await shot(page, 'brand-1-empty-window');

	await runCommand(page, 'Show Start Page');
	await page.locator('.tab', { hasText: 'Start' }).waitFor();
	result.steps.push('ran "Show Start Page": the start page opens as a tab');
	await shot(page, 'brand-2-start-page');
});
