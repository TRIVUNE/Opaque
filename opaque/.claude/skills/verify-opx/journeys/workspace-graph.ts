// Journey: workspace graph (SY1c): "Show Workspace Graph" draws a folder as group boxes (folders) and boxes (files), with
// a cord for each import. A double-click on a folder opens its files; a double-click on a file opens it as text.
// Writes a three-file TypeScript sample into the scratch workspace (src/main.ts imports src/util/math.ts and format.ts).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runJourney, readRun, dismissFirstRun, runCommand, shot, check } from '../scripts/opx.ts';

await runJourney('workspace-graph', async (page, result) => {
	const workspace = readRun().workspace;
	mkdirSync(join(workspace, 'src', 'util'), { recursive: true });
	writeFileSync(join(workspace, 'src', 'main.ts'), "import { add } from './util/math';\nimport { show } from './util/format';\n");
	writeFileSync(join(workspace, 'src', 'util', 'math.ts'), 'export const add = 1;\n');
	writeFileSync(join(workspace, 'src', 'util', 'format.ts'), "import { add } from './math';\nexport const show = add;\n");
	await dismissFirstRun(page);

	await runCommand(page, 'Show Workspace Graph');
	await page.locator('.opaque-graph-editor g.group').first().waitFor();
	const top = await page.evaluate(() => ({
		groups: document.querySelectorAll('.opaque-graph-editor g.group').length,
		labels: [...document.querySelectorAll('.opaque-graph-editor text.label')].map(label => label.textContent),
		cords: document.querySelectorAll('.opaque-graph-editor path.cord').length,
	}));
	result.seen.top = top;
	result.seen.topShot = await shot(page, 'workspace-graph-top');
	check(top.labels.includes('src') && top.labels.includes('src/util'), `both folders are group boxes (seen ${top.labels.join(', ')})`);
	check(top.cords > 0, `imports are drawn as cords (seen ${top.cords})`);
	result.steps.push('ran Show Workspace Graph: folders as group boxes, imports as cords');

	await page.locator('.opaque-graph-editor text.label', { hasText: /^src\/util$/ }).first().dblclick();
	// The folder's files are already drawn inside its group box, so wait for the group boxes to go instead.
	await page.waitForFunction(() => document.querySelectorAll('.opaque-graph-editor g.group').length === 0);
	const inside = await page.evaluate(() => [...document.querySelectorAll('.opaque-graph-editor text.label')].map(label => label.textContent));
	result.seen.inside = inside;
	result.seen.insideShot = await shot(page, 'workspace-graph-util');
	check(inside.includes('format.ts') && inside.includes('math.ts'), `double-clicking src/util draws its files (seen ${inside.join(', ')})`);
	result.steps.push('double-clicked src/util: its files are drawn');

	await page.locator('.opaque-graph-editor text.label', { hasText: /^math\.ts$/ }).first().dblclick();
	await page.locator('.tab.active[data-resource-name="math.ts"]').waitFor();
	result.seen.textShot = await shot(page, 'workspace-graph-math');
	result.steps.push('double-clicked math.ts: its text editor is active');
});
