// Journey: add a code box with N, cancel a second one, save, and compare demo.ts on disk.
import {
	addCodeBox, check, dismissFirstRun, openFile, readBoxes, readWorkspaceFile, runJourney, saveFile, shot, toggleGraph,
} from '../scripts/opaque.ts';

const expectedSource = [
	'export function mix(a: number, b: number): number {',
	'\tconst sum = a + b;',
	'\ta * 0.5;',
	'\tconst q = sum * 3;',
	'\treturn sum;',
	'}',
	'',
].join('\n');

await runJourney('code-box', async (page, result) => {
	await dismissFirstRun(page);
	await openFile(page, 'demo.ts');
	await page.locator('.monaco-editor .view-line').nth(1).click();
	await toggleGraph(page, 'graph');
	result.steps.push('opened demo.ts, clicked inside mix(), toggled to the graph');
	await shot(page, 'code-box-1-graph');

	await addCodeBox(page, 'const q = sum * 3;');
	result.steps.push('pressed N, typed "const q = sum * 3;", pressed Ctrl+Enter');
	const boxesAfterAdd = await readBoxes(page);
	result.seen.boxesAfterAdd = boxesAfterAdd;
	check(boxesAfterAdd.some(box => box.includes('const q = sum * 3;')), 'a box is labelled "const q = sum * 3;"');
	const focusClass = await page.evaluate(() => document.activeElement?.className ?? '');
	result.seen.focusClass = focusClass;
	check(focusClass.includes('opaque-graph-editor'), 'focus is on .opaque-graph-editor after the box closes');
	await shot(page, 'code-box-2-added');

	await page.keyboard.press('n');
	await page.locator('.new-box').waitFor();
	await page.keyboard.press('Escape');
	await page.locator('.new-box').waitFor({ state: 'detached' });
	result.steps.push('pressed N then Escape');
	const boxesAfterCancel = await readBoxes(page);
	result.seen.boxesAfterCancel = boxesAfterCancel;
	check(boxesAfterCancel.length === boxesAfterAdd.length, 'Escape leaves the box count unchanged');

	await toggleGraph(page, 'text');
	await saveFile(page);
	result.steps.push('toggled back to text, saved with Ctrl+S');
	const source = readWorkspaceFile('demo.ts');
	result.seen.sourceOnDisk = source;
	check(source === expectedSource, `demo.ts on disk is the expected text, got ${JSON.stringify(source)}`);
	await shot(page, 'code-box-3-text');
});
