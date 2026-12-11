// Journey: the dot grid and the hint bar (after Max's clue bar). A function graph shows dots that thin out when zoomed out;
// the hint bar names the box, port or cord under the pointer. The workspace graph (read-only) has no grid, and its hint bar
// shows a file's purpose (its top comment). Writes src/main.ts and src/README.md into the scratch workspace.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { check, dismissFirstRun, openFile, readRun, runCommand, runJourney, shot, toggleGraph } from '../scripts/opx.ts';

/** The pane's grid: whether its background has dots, and the dot spacing the pane set. */
async function readGrid(page: Page): Promise<{ dots: boolean; spacing: string }> {
	return page.locator('.opaque-graph-editor').evaluate(root => ({
		dots: getComputedStyle(root).backgroundImage.includes('radial-gradient'),
		spacing: (root as HTMLElement).style.getPropertyValue('--opx-grid-spacing'),
	}));
}

/** The hint bar's text, or '' while it is hidden. */
async function readHint(page: Page): Promise<string> {
	const bar = page.locator('.opaque-graph-editor .hint-bar');
	return await bar.isVisible() ? (await bar.textContent()) ?? '' : '';
}

await runJourney('grid-hint', async (page, result) => {
	const workspace = readRun().workspace;
	mkdirSync(join(workspace, 'src'), { recursive: true });
	writeFileSync(join(workspace, 'src', 'main.ts'), '/** Starts the app. */\nexport const start = 1;\n');
	writeFileSync(join(workspace, 'src', 'README.md'), '# src\n\nSource of the app.\n');
	await dismissFirstRun(page);

	await openFile(page, 'demo.ts');
	await page.locator('.monaco-editor .view-line').nth(1).click();
	await toggleGraph(page, 'graph');
	const grid = await readGrid(page);
	result.seen.grid = grid;
	result.seen.gridShot = await shot(page, 'grid-hint-1-grid');
	check(grid.dots && grid.spacing === '15px', `a function graph shows dots 15 px apart (seen ${JSON.stringify(grid)})`);
	result.steps.push('toggled demo.ts to the graph: dot grid at 15 px');

	await page.locator('.opaque-graph-editor').focus();
	for (let step = 0; step < 8; step++) {
		await page.keyboard.press('-');
	}
	const zoomedOut = await readGrid(page);
	result.seen.zoomedOut = zoomedOut;
	result.seen.zoomedOutShot = await shot(page, 'grid-hint-2-zoomed-out');
	check(parseFloat(zoomedOut.spacing) >= 10, `zoomed out, dots stay at least 10 px apart (seen ${zoomedOut.spacing})`);
	await page.keyboard.press('0');
	result.steps.push('zoomed out with - eight times: the dots thinned out; 0 reset the zoom');

	check(await readHint(page) === '', 'the hint bar is hidden before the pointer is on anything');
	await page.locator('.opaque-graph-editor g.box text.label').nth(1).hover();
	const boxHint = await readHint(page);
	result.seen.boxHint = boxHint;
	result.seen.boxHintShot = await shot(page, 'grid-hint-3-box');
	check(boxHint.length > 0, `hovering a box shows its label in the hint bar (seen "${boxHint}")`);

	await page.locator('.opaque-graph-editor circle.inlet[data-name]').first().hover({ force: true });
	const portHint = await readHint(page);
	result.seen.portHint = portHint;
	check(portHint.includes('goes into'), `hovering an inlet names its variable (seen "${portHint}")`);
	result.steps.push('hovered a box and an inlet: the hint bar named them');

	await runCommand(page, 'Show Workspace Graph');
	await page.locator('.opaque-graph-editor g.group').first().waitFor();
	const workspaceGrid = await readGrid(page);
	result.seen.workspaceGrid = workspaceGrid;
	check(!workspaceGrid.dots, 'the read-only workspace graph shows no grid');

	await page.locator('.opaque-graph-editor text.label', { hasText: /^main\.ts$/ }).first().hover();
	const fileHint = await readHint(page);
	result.seen.fileHint = fileHint;
	result.seen.fileHintShot = await shot(page, 'grid-hint-4-file-purpose');
	check(fileHint.includes('main.ts') && fileHint.includes('Starts the app.'), `hovering main.ts shows its purpose (seen "${fileHint}")`);

	await page.locator('.opaque-graph-editor text.label', { hasText: /^src$/ }).first().hover();
	const folderHint = await readHint(page);
	result.seen.folderHint = folderHint;
	check(folderHint.includes('Source of the app.'), `hovering the src folder shows its README's first line (seen "${folderHint}")`);
	result.steps.push('Show Workspace Graph: no grid; hovering a file and a folder showed their purposes');
});
