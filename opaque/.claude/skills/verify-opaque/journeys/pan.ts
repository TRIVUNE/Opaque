// Journey: the graph's look (2.75px corners, as plugdata, grey cords, accent only on the selection), and panning the empty
// canvas: it scrolls 1:1, keeps gliding after a flick, and a press that does not move still clears the selection.
import type { Page } from 'playwright';
import { check, dismissFirstRun, openFile, runJourney, shot, toggleGraph } from '../scripts/opaque.ts';

const LABEL = 'const sum = a + b;';

/** A point on the empty canvas: inside the graph pane, on no box, port or cord, and left of the first box. */
async function emptyPoint(page: Page): Promise<{ x: number; y: number }> {
	const point = await page.evaluate(() => {
		const root = document.querySelector('.opaque-graph-editor')!.getBoundingClientRect();
		for (let y = root.bottom - 30; y > root.top + 60; y -= 20) {
			for (let x = root.left + 30; x < root.right - 30; x += 20) {
				const target = document.elementFromPoint(x, y);
				if (target?.closest('.opaque-graph-editor svg') && !target.closest('g.box, [data-from], [data-side], .new-box')) {
					return { x, y };
				}
			}
		}
		return undefined;
	});
	check(point !== undefined, 'the graph has empty canvas to press on');
	return point;
}

/** The scroll offsets of the graph pane. */
async function scrollOf(page: Page): Promise<{ left: number; top: number }> {
	return page.locator('.opaque-graph-editor').first().evaluate(root => ({ left: root.scrollLeft, top: root.scrollTop }));
}

await runJourney('pan', async (page, result) => {
	await dismissFirstRun(page);
	await openFile(page, 'demo.ts');
	await page.locator('.monaco-editor .view-line').nth(1).click();
	await toggleGraph(page, 'graph');
	result.steps.push('opened the graph of mix() in demo.ts');

	const box = page.locator('.opaque-graph-editor g.box', { hasText: LABEL }).first();
	await box.locator('text.label').first().click();
	const look = await page.evaluate(label => {
		const style = (element: Element | null | undefined) => element ? getComputedStyle(element) : undefined;
		const boxes = [...document.querySelectorAll('.opaque-graph-editor g.box')];
		const selected = boxes.find(element => element.textContent?.includes(label));
		const other = boxes.find(element => element !== selected && !element.querySelector('.box-rect.control, .box-rect.function'));
		const blue = getComputedStyle(document.querySelector('.monaco-workbench')!).getPropertyValue('--vscode-charts-blue').trim();
		return {
			radius: style(selected?.querySelector('.box-rect'))?.rx,
			selectedStroke: style(selected?.querySelector('.box-rect'))?.stroke,
			otherStroke: style(other?.querySelector('.box-rect'))?.stroke,
			cordStroke: style(document.querySelector('.opaque-graph-editor path.cord'))?.stroke,
			blue,
		};
	}, LABEL);
	result.seen.look = look;
	await shot(page, 'pan-1-look');
	check(look.radius === '2.75px', `boxes have 2.75px corners (seen ${look.radius})`);
	check(look.otherStroke !== look.selectedStroke, 'only the selected box takes the accent');
	check(!!look.cordStroke && look.cordStroke !== look.selectedStroke, 'cords are not drawn in the accent');

	// The small graph fits the pane: drag the box far to the right so there is something to pan.
	const label = await box.locator('text.label').first().boundingBox();
	check(label !== null, 'the label of the box is drawn');
	await page.mouse.move(label.x + 10, label.y + 5);
	await page.mouse.down();
	await page.mouse.move(label.x + 1600, label.y + 5, { steps: 20 });
	await page.mouse.up();
	const overflow = await page.locator('.opaque-graph-editor').first().evaluate(root => root.scrollWidth - root.clientWidth);
	result.seen.overflow = overflow;
	check(overflow > 300, `the graph is wider than the pane after the drag (overflow ${overflow}px)`);

	const start = await emptyPoint(page);
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	const before = await scrollOf(page);
	await page.mouse.move(start.x - 150, start.y, { steps: 10 });
	const during = await scrollOf(page);
	result.seen.panDuring = { before, during };
	check(Math.abs(during.left - before.left - 150) <= 2, `the canvas scrolls 1:1 with the pointer (scrolled ${during.left - before.left}px for 150px)`);
	await page.mouse.move(start.x - 250, start.y, { steps: 2 });
	await page.mouse.up();
	const released = await scrollOf(page);
	await page.waitForTimeout(400);
	const glided = await scrollOf(page);
	result.seen.panGlide = { released, glided };
	await shot(page, 'pan-2-panned');
	check(glided.left > released.left + 5, `a flick keeps the canvas gliding after release (${released.left} then ${glided.left})`);

	const selectedBefore = await page.locator('.opaque-graph-editor g.box.selected').count();
	const still = await emptyPoint(page);
	await page.mouse.click(still.x, still.y);
	const selectedAfter = await page.locator('.opaque-graph-editor g.box.selected').count();
	result.seen.selection = { selectedBefore, selectedAfter };
	check(selectedAfter === 0, 'a press on the canvas that does not move clears the selection');

	await page.locator('.opaque-graph-editor button.tidy').click();
	result.steps.push('pressed Tidy to put the box back');
	// The next journey expects demo.ts in the text editor.
	await toggleGraph(page, 'text');
});
