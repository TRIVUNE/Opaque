// Journey: plan graph (SY5): a Markdown plan drawn as a read-only graph. Headings are group boxes, checklist items
// boxes inside them (ticked ones faded), and N adds no box. Then the real opaque/docs/PLAN.md. Writes small-plan.md and
// opx-plan.md (a copy of PLAN.md; a name of its own, as Windows ignores case) into the scratch workspace.
import { copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runJourney, readRun, dismissFirstRun, openFile, toggleGraph, readWorkspaceFile, shot, check } from '../scripts/opaque.ts';

const source = [
	'# Plan',
	'',
	'## Core',
	'',
	'- [x] UI1. Draw the boxes',
	'- [ ] UI2. Draw the cords, after UI1 is done',
	'',
	'## Later',
	'',
	'- [ ] SY1. Read plans, using UI1',
	'- [ ] SY2. Write plans',
	'',
].join('\n');

await runJourney('plan-graph', async (page, result) => {
	const workspace = readRun().workspace;
	writeFileSync(join(workspace, 'small-plan.md'), source);
	copyFileSync(join(import.meta.dirname, '..', '..', '..', '..', 'docs', 'PLAN.md'), join(workspace, 'opx-plan.md'));
	await dismissFirstRun(page);

	await openFile(page, 'small-plan.md');
	await page.locator('.monaco-editor .view-line').nth(4).click();
	await toggleGraph(page, 'graph');
	await page.locator('.opaque-graph-editor g.box.done').first().waitFor();
	const seen = await page.evaluate(() => ({
		groups: document.querySelectorAll('.opaque-graph-editor g.group').length,
		labels: [...document.querySelectorAll('.opaque-graph-editor g.box text.label')].map(label => label.textContent),
		done: [...document.querySelectorAll('.opaque-graph-editor g.box.done text.label')].map(label => label.textContent),
	}));
	result.seen.small = seen;
	result.seen.smallShot = await shot(page, 'plan-graph-small');
	check(seen.labels.includes('Core') && seen.labels.includes('Later'), `both headings are boxes (seen ${seen.labels.join(', ')})`);
	check(seen.done.length === 1 && seen.done[0] === 'UI1. Draw the boxes', `only the ticked item is faded (seen ${seen.done.join(', ')})`);
	result.steps.push('opened the graph of a small plan');

	await page.locator('.opaque-graph-editor').focus();
	await page.keyboard.press('n');
	await page.waitForTimeout(500);
	check(await page.locator('.new-box').count() === 0, 'N opens no code box in a plan');
	check(readWorkspaceFile('small-plan.md') === source, 'the plan file is unchanged');
	result.steps.push('pressed N: no code box, the file is unchanged');

	await toggleGraph(page, 'text');
	await openFile(page, 'opx-plan.md');
	await page.locator('.monaco-editor .view-line').nth(2).click();
	await toggleGraph(page, 'graph');
	await page.locator('.opaque-graph-editor g.box').first().waitFor();
	const real = await page.evaluate(() => ({
		boxes: document.querySelectorAll('.opaque-graph-editor g.box').length,
		done: document.querySelectorAll('.opaque-graph-editor g.box.done').length,
	}));
	result.seen.real = real;
	result.seen.realShot = await shot(page, 'plan-graph-real');
	check(real.boxes > 10, `PLAN.md draws many boxes (seen ${real.boxes})`);
	result.steps.push('opened the graph of opaque/docs/PLAN.md');
});
