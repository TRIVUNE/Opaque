// Journey: open demo.ts, click inside the function, toggle the graph, toggle back.
import { check, dismissFirstRun, openFile, readBoxes, runJourney, shot, toggleGraph } from '../scripts/opaque.ts';

await runJourney('open-graph', async (page, result) => {
	await dismissFirstRun(page);
	await openFile(page, 'demo.ts');
	result.steps.push('opened demo.ts with Ctrl+P');

	await page.locator('.monaco-editor .view-line').nth(1).click();
	await toggleGraph(page, 'graph');
	result.steps.push('clicked inside mix(), toggled to the graph');
	await shot(page, 'open-graph-1-graph');

	const boxes = await readBoxes(page);
	result.seen.boxes = boxes;
	check(boxes.length > 0, 'the graph shows at least one box');
	check(boxes.some(box => box.includes('const sum = a + b;')), 'a box is labelled "const sum = a + b;"');

	await toggleGraph(page, 'text');
	result.steps.push('toggled back to the text editor');
	await shot(page, 'open-graph-2-text');
});
