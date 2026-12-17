// Journey: drag a box in the graph, check that it moved and that its cord followed, that the place is kept after
// the graph is closed and opened again, that Escape during a drag puts the box back, and that Tidy forgets the place.
import type { Page } from 'playwright';
import { check, dismissFirstRun, openFile, runJourney, shot, toggleGraph } from '../scripts/opaque.ts';

const LABEL = 'const sum = a + b;';

/** The screen box of the rectangle of the box whose label is LABEL. */
async function boxRect(page: Page): Promise<{ x: number; y: number }> {
	const rect = page.locator('.opaque-graph-editor g.box', { hasText: LABEL }).locator('rect').first();
	const bounds = await rect.boundingBox();
	check(bounds !== null, `the box "${LABEL}" is drawn`);
	return { x: bounds.x, y: bounds.y };
}

/** The path data of the first cord that ends on the box whose label is LABEL. */
async function cordInto(page: Page): Promise<string> {
	return page.evaluate(label => {
		const box = [...document.querySelectorAll('.opaque-graph-editor g.box')].find(element => element.textContent?.includes(label));
		const id = box?.getAttribute('data-id');
		return document.querySelector(`.opaque-graph-editor path.cord[data-to="${id}"]`)?.getAttribute('d') ?? '';
	}, LABEL);
}

/** Presses on the middle of the box's label, moves by dx, dy in steps, and leaves the button down. */
async function grabAndMove(page: Page, dx: number, dy: number): Promise<void> {
	const label = page.locator('.opaque-graph-editor g.box', { hasText: LABEL }).locator('text.label').first();
	const bounds = await label.boundingBox();
	check(bounds !== null, 'the label of the box is drawn');
	const x = bounds.x + bounds.width / 2;
	const y = bounds.y + bounds.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x + dx, y + dy, { steps: 10 });
}

await runJourney('drag-box', async (page, result) => {
	await dismissFirstRun(page);
	await openFile(page, 'demo.ts');
	await page.locator('.monaco-editor .view-line').nth(1).click();
	await toggleGraph(page, 'graph');
	result.steps.push('opened the graph of mix() in demo.ts');

	const before = await boxRect(page);
	const cordBefore = await cordInto(page);
	await grabAndMove(page, 180, 90);
	await page.mouse.up();
	const after = await boxRect(page);
	const cordAfter = await cordInto(page);
	result.seen.moved = { before, after };
	result.steps.push('dragged the box 180 px right and 90 px down');
	await shot(page, 'drag-box-1-moved');
	check(Math.abs(after.x - before.x - 180) <= 2 && Math.abs(after.y - before.y - 90) <= 2, 'the box followed the pointer 1:1');
	check(cordAfter !== cordBefore, 'the cord into the box followed it');

	await toggleGraph(page, 'text');
	await toggleGraph(page, 'graph');
	const reopened = await boxRect(page);
	result.seen.reopened = reopened;
	result.steps.push('toggled to the text and back to the graph');
	check(Math.abs(reopened.x - after.x) <= 2 && Math.abs(reopened.y - after.y) <= 2, 'the box keeps its place after the graph is opened again');

	await grabAndMove(page, -120, 60);
	await page.keyboard.press('Escape');
	await page.mouse.up();
	const escaped = await boxRect(page);
	result.seen.escaped = escaped;
	result.steps.push('dragged the box again and pressed Escape before letting go');
	await shot(page, 'drag-box-2-escaped');
	check(Math.abs(escaped.x - after.x) <= 2 && Math.abs(escaped.y - after.y) <= 2, 'Escape puts the box back where it was');

	await page.locator('.opaque-graph-editor button.tidy').click();
	const tidied = await boxRect(page);
	result.seen.tidied = tidied;
	result.steps.push('pressed the Tidy button');
	await shot(page, 'drag-box-3-tidied');
	check(Math.abs(tidied.x - before.x) <= 2 && Math.abs(tidied.y - before.y) <= 2, 'Tidy puts the box back in its automatic place');

	// The next journey expects demo.ts in the text editor.
	await toggleGraph(page, 'text');
});
