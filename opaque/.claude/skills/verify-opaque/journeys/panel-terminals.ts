// Journey: the terminal panes of the panel on VS Code's grid (multiplexer task 2). With the keys only: split right, split
// down, focus left, split down gives a 2 by 2 grid; Ctrl+Shift+Enter zooms one pane and back. Run it after each merge of a
// VS Code release: the panes replace VS Code's own split view in terminalGroup.ts.
import type { Page } from 'playwright';
import { runJourney, dismissFirstRun, runCommand, shot, check } from '../scripts/opaque.ts';

const paneSelector = '.pane-body.integrated-terminal .terminal-split-pane';

/** One visible pane, in percent of the group it is in. */
interface PaneBox {
	left: number;
	top: number;
	width: number;
	height: number;
}

/** The visible panes of the active group, sorted by place: top to bottom, then left to right. */
async function readPanes(page: Page): Promise<PaneBox[]> {
	return page.evaluate(selector => {
		const panes = [...document.querySelectorAll<HTMLElement>(selector)].filter(pane => pane.offsetParent);
		const group = panes[0]?.closest('.terminal-group')?.getBoundingClientRect();
		if (!group) {
			return [];
		}
		const percent = (part: number, whole: number) => Math.round(100 * part / whole);
		return panes.map(pane => {
			const box = pane.getBoundingClientRect();
			return {
				left: percent(box.left - group.left, group.width),
				top: percent(box.top - group.top, group.height),
				width: percent(box.width, group.width),
				height: percent(box.height, group.height),
			};
		}).sort((a, b) => a.top - b.top || a.left - b.left);
	}, paneSelector);
}

/** Waits until the number of visible panes is the expected one, then a moment more for the shells to settle. */
async function waitForPanes(page: Page, expectedPanes: number): Promise<void> {
	for (let tries = 0; tries < 100 && (await readPanes(page)).length !== expectedPanes; tries++) {
		await page.waitForTimeout(100);
	}
	await page.waitForTimeout(800);
}

/** Presses a key in the focused terminal and waits until the number of panes is the expected one. */
async function pressFor(page: Page, key: string, expectedPanes: number): Promise<void> {
	await page.keyboard.press(key);
	await waitForPanes(page, expectedPanes);
}

/** Whether a pane fills about one quarter of the group at the given place. */
function isQuarter(pane: PaneBox | undefined, left: number, top: number): boolean {
	return !!pane && Math.abs(pane.left - left) <= 3 && Math.abs(pane.top - top) <= 3 && Math.abs(pane.width - 50) <= 3 && Math.abs(pane.height - 50) <= 3;
}

await runJourney('panel-terminals', async (page, result) => {
	await dismissFirstRun(page);
	await runCommand(page, 'Terminal: Create New Terminal');
	await waitForPanes(page, 1);
	await pressFor(page, 'Control+Shift+KeyD', 2);
	await pressFor(page, 'Control+Shift+KeyE', 3);
	await pressFor(page, 'Control+Alt+ArrowLeft', 3);
	await pressFor(page, 'Control+Shift+KeyE', 4);
	const grid = await readPanes(page);
	result.seen.grid = grid;
	result.seen.gridShot = await shot(page, 'panel-terminals-grid');
	check(grid.length === 4, `four panes (seen ${grid.length})`);
	check(isQuarter(grid[0], 0, 0) && isQuarter(grid[1], 50, 0) && isQuarter(grid[2], 0, 50) && isQuarter(grid[3], 50, 50), `a 2 by 2 grid (seen ${JSON.stringify(grid)})`);

	await pressFor(page, 'Control+Shift+Enter', 1);
	const zoomed = await readPanes(page);
	result.seen.zoomShot = await shot(page, 'panel-terminals-zoom');
	check(zoomed.length === 1 && zoomed[0].width >= 97 && zoomed[0].height >= 97, `the zoom shows one pane (seen ${JSON.stringify(zoomed)})`);
	await pressFor(page, 'Control+Shift+Enter', 4);
	const back = await readPanes(page);
	check(JSON.stringify(back) === JSON.stringify(grid), `leaving the zoom gives the same grid (seen ${JSON.stringify(back)})`);
	result.steps.push('New terminal in the panel; Ctrl+Shift+D, Ctrl+Shift+E, Ctrl+Alt+Left, Ctrl+Shift+E; Ctrl+Shift+Enter twice');
});
