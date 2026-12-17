// Journey: the start page installs each recommended extension from Open VSX with one click (X1).
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { check, dismissFirstRun, readRun, runCommand, runJourney, shot } from '../scripts/opaque.ts';

// Row label on the start page, and the extensions it installs.
const rows: [string, string[]][] = [
	['C/C++', ['llvm-vs-code-extensions.vscode-clangd']],
	['Python', ['ms-python.python', 'detachhead.basedpyright']],
	['C#', ['muhammad-sammy.csharp']],
];

await runJourney('recommended', async (page, result) => {
	await dismissFirstRun(page);
	await runCommand(page, 'Show Start Page');
	const items = page.locator('.opaque-start-recommended-item');
	await items.nth(rows.length - 1).waitFor();
	check(await items.count() === rows.length, `the start page lists ${rows.length} recommended rows`);
	await shot(page, 'recommended-1-before');

	for (const [label] of rows) {
		const row = items.filter({ hasText: label }).first();
		check(!(await row.innerText()).includes('Installed'), `${label} starts not installed`);
		await row.click();
		// A first install from a publisher may ask for trust, as it asks a user: answer as a user would.
		const trust = page.locator('.monaco-dialog-box .monaco-button', { hasText: /Trust/ });
		const installed = row.filter({ hasText: 'Installed' });
		const deadline = Date.now() + 5 * 60_000;
		while (!(await installed.isVisible())) {
			check(Date.now() < deadline, `${label} shows Installed within 5 minutes`);
			if (await trust.first().isVisible()) {
				await trust.first().click();
				result.steps.push(`${label}: answered the publisher trust dialog`);
			}
			// An extension may open a file of the workspace on activation (Python opens demo.py): go back to the Start tab.
			if (!(await page.locator('.opaque-start').isVisible())) {
				await page.locator('.tab', { hasText: 'Start' }).click();
				result.steps.push(`${label}: an extension opened another tab; clicked the Start tab again`);
			}
			await page.waitForTimeout(1000);
		}
		result.steps.push(`${label}: one click, then the row shows Installed`);
	}
	await shot(page, 'recommended-2-installed');

	const onDisk = readdirSync(join(readRun().runDir, 'user-data', 'extensions')).map(name => name.toLowerCase());
	result.seen.extensionFolders = onDisk;
	for (const id of rows.flatMap(([, ids]) => ids)) {
		check(onDisk.some(name => name.startsWith(`${id}-`)), `${id} is installed in the profile`);
	}
	result.steps.push('every recommended extension is in the run\'s extensions folder');
});
