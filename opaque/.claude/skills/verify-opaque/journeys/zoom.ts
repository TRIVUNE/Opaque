// Journey: the graph pane's zoom (UI6a): the corner card's buttons and percent, Ctrl+wheel around the pointer, the
// keys = - 0 (0 fits), a code box at real size while zoomed, and the Show Code button that switches to the text.
import type { Page } from 'playwright';
import { check, dismissFirstRun, openFile, runJourney, shot, toggleGraph } from '../scripts/opaque.ts';

const LABEL = 'const sum = a + b;';

/** The zoom percent the card shows. */
async function percent(page: Page): Promise<string> {
	return (await page.locator('.opaque-graph-editor .zoom-percent').innerText()).trim();
}

/** The on-screen box of the box with this label. */
async function boxRect(page: Page, label: string): Promise<{ x: number; y: number; width: number; height: number }> {
	const rect = await page.locator('.opaque-graph-editor g.box', { hasText: label }).first().locator('.box-rect').boundingBox();
	check(rect !== null, `the box ${label} is drawn`);
	return rect;
}

await runJourney('zoom', async (page, result) => {
	await dismissFirstRun(page);
	await openFile(page, 'demo.ts');
	await page.locator('.monaco-editor .view-line').nth(1).click();
	await toggleGraph(page, 'graph');
	result.steps.push('opened the graph of mix() in demo.ts');

	// The card sits in the pane's bottom-right corner.
	const card = await page.locator('.opaque-graph-editor .zoom-controls').boundingBox();
	const pane = await page.locator('.opaque-graph-editor').boundingBox();
	check(card !== null && pane !== null, 'the zoom card and the pane are shown');
	result.seen.card = { card, pane };
	check(pane.x + pane.width - (card.x + card.width) < 40 && pane.y + pane.height - (card.y + card.height) < 40, 'the zoom card sits in the bottom-right corner');
	check(await percent(page) === '100 %', `the zoom starts at 100 % (seen ${await percent(page)})`);

	// Zoom In twice: 121 %, and a box is 1.21 times as wide.
	const before = await boxRect(page, LABEL);
	await page.getByRole('button', { name: 'Zoom In' }).click();
	await page.getByRole('button', { name: 'Zoom In' }).click();
	const zoomedIn = await boxRect(page, LABEL);
	result.seen.zoomIn = { percent: await percent(page), ratio: zoomedIn.width / before.width };
	await shot(page, 'zoom-1-in');
	check(await percent(page) === '121 %', `two Zoom In clicks give 121 % (seen ${await percent(page)})`);
	check(Math.abs(zoomedIn.width / before.width - 1.21) < 0.02, `boxes grow with the zoom (ratio ${zoomedIn.width / before.width})`);
	result.steps.push('clicked Zoom In twice');

	// A click on the percent returns to 100 %.
	await page.locator('.opaque-graph-editor .zoom-percent').click();
	check(await percent(page) === '100 %', 'a click on the percent returns to 100 %');

	// Ctrl+wheel over a box zooms around the pointer: the point under it stays under it. That needs room to scroll,
	// and the demo graph fits the pane, so drag another box far to the right first (as the pan journey does). The pane
	// then has room across but not down: a drawing smaller than the pane keeps its edge instead (a known limit).
	const far = await page.locator('.opaque-graph-editor g.box', { hasText: 'return sum;' }).first().locator('text.label').first().boundingBox();
	check(far !== null, 'the box return sum; is drawn');
	await page.mouse.move(far.x + 10, far.y + 5);
	await page.mouse.down();
	await page.mouse.move(far.x + 1600, far.y + 5, { steps: 20 });
	await page.mouse.up();
	const target = await boxRect(page, LABEL);
	const pointer = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
	await page.mouse.move(pointer.x, pointer.y);
	await page.keyboard.down('Control');
	await page.mouse.wheel(0, -100);
	await page.keyboard.up('Control');
	await page.waitForTimeout(300);
	const zoomed = await boxRect(page, LABEL);
	const centre = { x: zoomed.x + zoomed.width / 2, y: zoomed.y + zoomed.height / 2 };
	const room = await page.locator('.opaque-graph-editor').first().evaluate(root => ({ left: root.scrollLeft, top: root.scrollTop, width: root.scrollWidth - root.clientWidth, height: root.scrollHeight - root.clientHeight }));
	result.seen.wheel = { percent: await percent(page), pointer, centre, room };
	await shot(page, 'zoom-2-wheel');
	check(await percent(page) === '110 %', `one Ctrl+wheel notch zooms in 10 % (seen ${await percent(page)})`);
	check(room.left > 0, `the zoom scrolled to keep the pointer's point (scrollLeft ${room.left})`);
	check(Math.abs(centre.x - pointer.x) < 3, `the box under the pointer stays under it across (pointer x ${pointer.x}, box centre x ${centre.x})`);
	result.steps.push('dragged return sum; far right, then zoomed in with Ctrl+wheel over const sum = a + b;');
	await page.locator('.opaque-graph-editor .zoom-percent').click();

	// Keys with the pane focused: = zooms in, - zooms out, 0 fits (never above 100 %).
	await page.locator('.opaque-graph-editor').focus();
	await page.keyboard.press('=');
	check(await percent(page) === '110 %', `= zooms in (seen ${await percent(page)})`);
	await page.keyboard.press('-');
	check(await percent(page) === '100 %', `- zooms out (seen ${await percent(page)})`);
	await page.keyboard.press('0');
	const fitted = await page.locator('.opaque-graph-editor').first().evaluate(root => ({ overflow: root.scrollWidth - root.clientWidth, left: root.scrollLeft }));
	result.seen.fit = { percent: await percent(page), ...fitted };
	check(await percent(page) !== '100 %' && fitted.overflow <= 1 && fitted.left === 0, `0 fits the widened graph in the pane (seen ${JSON.stringify(result.seen.fit)})`);
	result.steps.push('pressed = - 0');

	// At 200 % a double-click on empty canvas opens a code box at real size where it was pressed.
	for (let step = 0; step < 20; step++) {
		await page.keyboard.press('=');
	}
	check(await percent(page) === '200 %', `= stops at 200 % (seen ${await percent(page)})`);
	const root = (await page.locator('.opaque-graph-editor').boundingBox())!;
	const press = { x: root.x + root.width - 200, y: root.y + 160 };
	await page.mouse.dblclick(press.x, press.y);
	const codeBox = page.locator('.new-box');
	await codeBox.waitFor();
	const codeRect = (await codeBox.boundingBox())!;
	result.seen.codeBox = { press, codeRect };
	await shot(page, 'zoom-3-code-box');
	check(Math.abs(codeRect.x - press.x) < 30 && Math.abs(codeRect.y - press.y) < 30, 'the code box opens where it was pressed at 200 %');
	await page.keyboard.press('Escape');
	await codeBox.waitFor({ state: 'detached' });
	result.steps.push('opened and closed a code box at 200 %');

	// Show Code switches to the text.
	await page.getByRole('button', { name: 'Show Code' }).click();
	await page.locator('.opaque-graph-editor').waitFor({ state: 'detached' });
	result.steps.push('Show Code switched to the text');
});
