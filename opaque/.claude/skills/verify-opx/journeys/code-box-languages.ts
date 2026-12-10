// Journey: add a code box in Faust, Clarity, Agda and Roc and compare the saved files on disk.
import {
	addCodeBox, check, dismissFirstRun, openFile, readBoxes, readWorkspaceFile, runJourney, saveFile, shot, toggleGraph,
} from '../scripts/opx.ts';

const cases = [
	{
		file: 'demo.dsp',
		language: 'faust',
		lineToClick: 'mix(a, b)',
		anchor: 'f(y)',
		typed: 'z = y;',
		expected: [
			'mix(a, b) = f(y)',
			'with {',
			'    f = \\(x).(x * b);',
			'    y = a + b;',
			'    z = y;',
			'};',
			'',
		].join('\n'),
	},
	{
		file: 'demo.clar',
		language: 'clarity',
		lineToClick: '(let ((sum',
		anchor: '(let',
		typed: '(z y)',
		expected: [
			'(define-private (mix (a uint) (b uint))',
			'  (let ((sum (+ a b))',
			'        (y (/ sum u2))',
			'        (z y))',
			'    (+ sum y)))',
			'',
		].join('\n'),
	},
	{
		file: 'demo.agda',
		language: 'agda',
		lineToClick: 'mix a = f y',
		anchor: 'where',
		typed: 'z = y',
		expected: [
			'module demo where',
			'',
			'mix : Set → Set',
			'mix a = f y',
			'  where',
			'    f = a',
			'    y = a',
			'    z = y',
			'',
		].join('\n'),
	},
	{
		file: 'demo.roc',
		language: 'roc',
		lineToClick: 'sum = a + b',
		anchor: 'y = sum / 2',
		typed: 'z = y',
		expected: [
			'mix = |a, b|',
			'    sum = a + b',
			'    y = sum / 2',
			'    z = y',
			'    y',
			'',
		].join('\n'),
	},
];

await runJourney('code-box-languages', async (page, result) => {
	await dismissFirstRun(page);
	for (const [index, testCase] of cases.entries()) {
		await openFile(page, testCase.file);
		await page.locator('.monaco-editor .view-line', { hasText: testCase.lineToClick }).first().click();
		await toggleGraph(page, 'graph');
		await page.locator('.opaque-graph-editor g.box').first().waitFor();
		result.seen[testCase.file + ' boxes'] = await readBoxes(page);
		await page.locator('.opaque-graph-editor g.box', { hasText: testCase.anchor }).first().click();
		await addCodeBox(page, testCase.typed);
		await toggleGraph(page, 'text');
		await saveFile(page);
		const source = readWorkspaceFile(testCase.file);
		result.seen[testCase.file + ' source'] = source;
		check(source === testCase.expected, `${testCase.file} on disk is the expected text, got ${JSON.stringify(source)}`);
		await shot(page, `code-box-languages-${testCase.language}`);
		result.steps.push(`${testCase.file}: added "${testCase.typed}" at ${testCase.anchor}`);
		if (index < cases.length - 1) {
			await page.keyboard.press('Control+w');
		}
	}
});
