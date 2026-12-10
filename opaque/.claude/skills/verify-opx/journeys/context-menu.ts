// Journey: right-click empty canvas and add a code box there; check that the line goes after the box above the
// click, that the box stays where the user clicked, and that the box menus offer the right items and Delete works.
import type { Page } from 'playwright';
import { check, dismissFirstRun, openFile, readBoxes, readWorkspaceFile, runJourney, shot, toggleGraph } from '../scripts/opx.ts';

// The box nearest the click among those whose bottom edge is just above it (const sum = a + b; ends at the same height).
const ABOVE = 'a * 0.5;';
const CODE = 'b * 7;';

/** The screen rectangle of the box whose label holds the text. */
async function boxBounds(page: Page, text: string): Promise<{ x: number; y: number; width: number; height: number }> {
	const bounds = await page.locator('.opaque-graph-editor g.box', { hasText: text }).locator('rect').first().boundingBox();
	check(bounds !== null, `the box "${text}" is drawn`);
	return bounds;
}

/** Right-clicks at a screen point and returns the labels of the menu that opens. */
async function menuAt(page: Page, x: number, y: number): Promise<string[]> {
	await page.mouse.click(x, y, { button: 'right' });
	const items = page.locator('.context-view .monaco-menu .action-item:not(.disabled) .action-label:visible');
	await items.first().waitFor();
	return (await items.allTextContents()).map(label => label.trim()).filter(label => label.length > 0);
}

/** From the graph: toggles to the text, saves demo.ts with Ctrl+S, toggles back, and returns it once the disk holds the expected text, or after 5 seconds. */
async function saveDemo(page: Page, expected: string): Promise<string> {
	await toggleGraph(page, 'text');
	await page.keyboard.press('Control+s');
	for (let tries = 0; tries < 50 && readWorkspaceFile('demo.ts') !== expected; tries++) {
		await page.waitForTimeout(100);
	}
	await toggleGraph(page, 'graph');
	return readWorkspaceFile('demo.ts');
}

/** Clicks the item of the open menu with this label. */
async function choose(page: Page, label: string): Promise<void> {
	await page.locator('.context-view .monaco-menu .action-label:visible', { hasText: label }).first().click();
}

await runJourney('context-menu', async (page, result) => {
	await dismissFirstRun(page);
	await openFile(page, 'demo.ts');
	await page.locator('.monaco-editor .view-line').nth(1).click();
	await toggleGraph(page, 'graph');
	const before = readWorkspaceFile('demo.ts');
	const boxesBefore = (await readBoxes(page)).length;
	result.steps.push('opened the graph of mix() in demo.ts');

	// A point on empty canvas just under the box ABOVE and to its right, clear of every cord.
	const above = await boxBounds(page, ABOVE);
	const point = { x: Math.round(above.x + above.width + 60), y: Math.round(above.y + above.height + 12) };
	const canvasMenu = await menuAt(page, point.x, point.y);
	result.seen.canvasMenu = canvasMenu;
	await shot(page, 'context-menu-1-canvas');
	check(JSON.stringify(canvasMenu) === JSON.stringify(['Add Code Box Here']), 'empty canvas offers only Add Code Box Here');

	await choose(page, 'Add Code Box Here');
	await page.locator('.new-box .monaco-editor.focused').waitFor();
	for (const character of CODE) {
		await page.keyboard.press(character === ' ' ? 'Space' : character);
	}
	await page.keyboard.press('Control+Enter');
	await page.locator('.new-box').waitFor({ state: 'detached' });
	await page.locator('.opaque-graph-editor g.box', { hasText: CODE }).first().waitFor({ timeout: 5000 });
	const added = await boxBounds(page, CODE);
	result.seen.clicked = point;
	result.seen.added = added;
	result.steps.push(`chose Add Code Box Here and typed "${CODE}"`);
	await shot(page, 'context-menu-2-added');
	check(Math.abs(added.x - point.x) <= 2 && Math.abs(added.y - point.y) <= 2, 'the new box is drawn where the user clicked');

	const expected = before.replace(`${ABOVE}\n`, `${ABOVE}\n\t${CODE}\n`);
	const saved = await saveDemo(page, expected);
	result.seen.saved = saved;
	check(saved === expected, 'the line is written after the box above the click');

	const reopened = await boxBounds(page, CODE);
	result.steps.push('saved from the text view and opened the graph again');
	check(Math.abs(reopened.x - point.x) <= 2 && Math.abs(reopened.y - point.y) <= 2, 'the new box keeps its place after the graph is opened again');

	const boxMenu = await menuAt(page, reopened.x + reopened.width / 2, reopened.y + reopened.height / 2);
	result.seen.boxMenu = boxMenu;
	await shot(page, 'context-menu-3-box');
	check(JSON.stringify(boxMenu) === JSON.stringify(['Edit Code', 'Open', 'Set Ports', 'Delete']), 'a box offers Edit Code, Open, Set Ports and Delete');
	await choose(page, 'Delete');
	await page.locator('.opaque-graph-editor g.box', { hasText: CODE }).waitFor({ state: 'detached' });
	result.steps.push('chose Delete on the new box');
	check((await readBoxes(page)).length === boxesBefore, 'Delete removes the box');
	check(await saveDemo(page, before) === before, 'Delete removes the line');

	const parameters = await page.locator('.opaque-graph-editor g.box[data-id="0"] rect').first().boundingBox();
	check(parameters !== null, 'the parameters box is drawn');
	const parametersMenu = await menuAt(page, parameters.x + parameters.width / 2, parameters.y + parameters.height / 2);
	result.seen.parametersMenu = parametersMenu;
	await shot(page, 'context-menu-4-parameters');
	check(JSON.stringify(parametersMenu) === JSON.stringify(['Edit Code']), 'the parameters box offers only Edit Code');
	await page.keyboard.press('Escape');

	// The next journey expects demo.ts in the text editor.
	await toggleGraph(page, 'text');
});
