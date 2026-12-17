// Journey: group boxes (UI6b): a loop body and both branches of an if/else are drawn inside their control boxes,
// with their branch names, and no inner box can be selected by id. Writes branch.ts into the scratch workspace.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runJourney, readRun, dismissFirstRun, openFile, toggleGraph, shot, check } from '../scripts/opaque.ts';

const source = [
	'export function clip(values: number[], limit: number): number {',
	'\tlet total = 0;',
	'\tfor (const value of values) {',
	'\t\ttotal = total + value;',
	'\t}',
	'\tif (total > limit) {',
	'\t\ttotal = limit;',
	'\t} else {',
	'\t\ttotal = total * 2;',
	'\t}',
	'\treturn total;',
	'}',
	'',
].join('\n');

await runJourney('group-boxes', async (page, result) => {
	writeFileSync(join(readRun().workspace, 'branch.ts'), source);
	await dismissFirstRun(page);
	await openFile(page, 'branch.ts');
	await page.locator('.monaco-editor .view-line').nth(1).click();
	await toggleGraph(page, 'graph');
	await page.waitForTimeout(800);
	const seen = await page.evaluate(() => {
		const groups = [...document.querySelectorAll('.opaque-graph-editor g.group')];
		return {
			groups: groups.length,
			names: groups.map(group => group.querySelector('.branch-name')?.textContent),
			innerLabels: [...document.querySelectorAll('.opaque-graph-editor g.box.inner text.label')].map(label => label.textContent),
			innerWithId: document.querySelectorAll('.opaque-graph-editor g.group [data-id]').length,
		};
	});
	result.seen.groups = seen;
	result.seen.shot = await shot(page, 'group-boxes');
	check(seen.groups >= 3, `the loop body and both if branches are drawn inside their boxes (seen ${seen.groups})`);
	check(seen.innerWithId === 0, 'no inner box can be selected by id');
	result.steps.push('opened the graph of clip() with a loop and an if/else');
});
