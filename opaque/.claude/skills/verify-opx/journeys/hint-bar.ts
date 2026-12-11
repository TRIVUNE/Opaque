// Journey: the hint bar (after Max's clue bar) names the box, port or cord under the pointer. In the workspace graph it
// also shows a file's purpose (its top comment) and a folder's (its README). Writes src/main.ts and src/README.md.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { check, dismissFirstRun, openFile, readRun, runCommand, runJourney, shot, toggleGraph } from '../scripts/opx.ts';

/** The hint bar's text, or '' while it is hidden. */
async function readHint(page: Page): Promise<string> {
	const bar = page.locator('.opaque-graph-editor .hint-bar');
	return await bar.isVisible() ? (await bar.textContent()) ?? '' : '';
}

await runJourney('hint-bar', async (page, result) => {
	const workspace = readRun().workspace;
	mkdirSync(join(workspace, 'src'), { recursive: true });
	writeFileSync(join(workspace, 'src', 'main.ts'), '/** Starts the app. */\nexport const start = 1;\n');
	writeFileSync(join(workspace, 'src', 'README.md'), '# src\n\nSource of the app.\n');
	await dismissFirstRun(page);

	await openFile(page, 'demo.ts');
	await page.locator('.monaco-editor .view-line').nth(1).click();
	await toggleGraph(page, 'graph');
	check(await readHint(page) === '', 'the hint bar is hidden before the pointer is on anything');
	await page.locator('.opaque-graph-editor g.box text.label').nth(1).hover();
	const boxHint = await readHint(page);
	result.seen.boxHint = boxHint;
	result.seen.boxHintShot = await shot(page, 'hint-bar-1-box');
	check(boxHint.length > 0, `hovering a box shows its label in the hint bar (seen "${boxHint}")`);

	// Move onto the inlet's centre and record what is there: the port's name text overlaps the top of the circle.
	const inlet = await page.locator('.opaque-graph-editor circle.inlet[data-name]').first().boundingBox();
	check(inlet !== null, 'the graph has an inlet');
	const centre = { x: inlet.x + inlet.width / 2, y: inlet.y + inlet.height * 0.75 };
	await page.mouse.move(centre.x, centre.y);
	result.seen.underPointer = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.outerHTML.slice(0, 120), centre);
	const portHint = await readHint(page);
	result.seen.portHint = portHint;
	check(portHint.includes('goes into'), `hovering an inlet names its variable (seen "${portHint}")`);
	result.steps.push('hovered a box and an inlet: the hint bar named them');

	await runCommand(page, 'Show Workspace Graph');
	await page.locator('.opaque-graph-editor g.group').first().waitFor();
	await page.locator('.opaque-graph-editor text.label', { hasText: /^main\.ts$/ }).first().hover({ force: true });
	const fileHint = await readHint(page);
	result.seen.fileHint = fileHint;
	result.seen.fileHintShot = await shot(page, 'hint-bar-2-file-purpose');
	check(fileHint.includes('main.ts') && fileHint.includes('Starts the app.'), `hovering main.ts shows its purpose (seen "${fileHint}")`);

	await page.locator('.opaque-graph-editor text.label', { hasText: /^src$/ }).first().hover({ force: true });
	const folderHint = await readHint(page);
	result.seen.folderHint = folderHint;
	check(folderHint.includes('Source of the app.'), `hovering the src folder shows its README's first line (seen "${folderHint}")`);
	result.steps.push('Show Workspace Graph: hovering a file and a folder showed their purposes');
});
