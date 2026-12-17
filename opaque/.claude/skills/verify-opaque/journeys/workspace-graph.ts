// Journey: workspace graph (SY1c): "Show Workspace Graph" draws a folder read-only, its folders and files as boxes and a
// cord for each import. A double-click on a folder opens it; a double-click on a file opens its file graph.
// Writes a three-file TypeScript sample into the scratch workspace (src/main.ts imports src/util/math.ts and format.ts).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runJourney, readRun, dismissFirstRun, runCommand, shot, check } from '../scripts/opaque.ts';

await runJourney('workspace-graph', async (page, result) => {
	const workspace = readRun().workspace;
	mkdirSync(join(workspace, 'src', 'util'), { recursive: true });
	writeFileSync(join(workspace, 'src', 'main.ts'), "import { add } from './util/math';\nimport { show } from './util/format';\n");
	writeFileSync(join(workspace, 'src', 'util', 'math.ts'), 'export const add = 1;\n');
	writeFileSync(join(workspace, 'src', 'util', 'format.ts'), "import { add } from './math';\nexport const show = add;\n");
	await dismissFirstRun(page);

	await runCommand(page, 'Show Workspace Graph');
	const label = (name: string) => page.locator('.opaque-graph-editor text.label', { hasText: new RegExp(`^${name.replace('.', '\\.')}$`) }).first();
	const labels = () => page.evaluate(() => [...document.querySelectorAll('.opaque-graph-editor text.label')].map(text => text.textContent));
	await label('src').waitFor();
	result.seen.top = await labels();
	result.seen.topShot = await shot(page, 'workspace-graph-top');
	result.steps.push('ran Show Workspace Graph: folders and files as boxes');

	await label('src').dblclick();
	await label('main.ts').waitFor();
	const source = await labels();
	const cords = await page.locator('.opaque-graph-editor path.cord').count();
	result.seen.src = { source, cords };
	result.seen.srcShot = await shot(page, 'workspace-graph-src');
	check(source.includes('util'), `src holds the util folder (seen ${source.join(', ')})`);
	check(cords > 0, `imports are drawn as cords (seen ${cords})`);

	await label('util').dblclick();
	await label('math.ts').waitFor();
	const inside = await labels();
	result.seen.inside = inside;
	result.seen.insideShot = await shot(page, 'workspace-graph-util');
	check(inside.includes('format.ts'), `double-clicking util draws its files (seen ${inside.join(', ')})`);
	result.steps.push('double-clicked src, then util: their files are drawn');

	await label('math.ts').dblclick();
	await page.locator('.tab.active', { hasText: 'math.ts' }).waitFor();
	result.seen.fileShot = await shot(page, 'workspace-graph-math');
	result.steps.push('double-clicked math.ts: its file graph is active');
});
