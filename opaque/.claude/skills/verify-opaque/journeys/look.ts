// Journey: Cursor's colours (UI1) and look/tokens.css (UI2) win in the running workbench.
import { check, dismissFirstRun, openFile, runJourney, shot } from '../scripts/opaque.ts';

// The values of browser/look/tokens.css, as the browser reports them.
const tokens: Record<string, string> = {
	'--vscode-fontSize-heading1': '22px',
	'--vscode-fontSize-heading2': '17px',
	'--vscode-shadow-sm': '0 2px 8px rgba(0, 0, 0, 0.12)',
	'--vscode-shadow-xl': 'inset 0 0 4px rgba(255, 255, 255, 0.05), 0 0 6px 8px rgba(0, 0, 0, 0.12), 0 24px 16px 6px rgba(0, 0, 0, 0.06)',
};

/** One part rule of look/*.css, as the browser reports it on the first element the selector finds. */
interface PartRule {
	selector: string;
	property: string;
	expected: string;
}

// UI3: one row per part rule worth checking; each proves the Opaque rule wins over VS Code's own.
const partRules: PartRule[] = [
	{ selector: '.part.titlebar > .titlebar-container > .titlebar-right > .action-toolbar-container', property: 'padding-right', expected: '8px' },
	{ selector: '.monaco-pane-view .pane > .pane-header', property: 'height', expected: '22px' },
	{ selector: '.monaco-pane-view .pane > .pane-header h3.title', property: 'font-weight', expected: '700' },
	{ selector: '.explorer-folders-view .monaco-list-row', property: 'padding-left', expected: '4px' },
	{ selector: '.explorer-folders-view .explorer-item', property: 'line-height', expected: '22px' },
	{ selector: '.part.editor > .content .editor-group-container > .title .editor-actions', property: 'column-gap', expected: '8px' },
];

await runJourney('look', async (page, result) => {
	await dismissFirstRun(page);
	await openFile(page, 'demo.ts');
	// On a new profile the window shows Opaque's first-start colour until the theme's extension is read (neovim.css).
	await page.locator('.monaco-workbench[class*="-themes-"]').first().waitFor({ timeout: 60_000 });

	const variables = await page.locator('.monaco-workbench').first().evaluate((workbench, names) => {
		const style = getComputedStyle(workbench);
		return Object.fromEntries(names.map(name => [name, style.getPropertyValue(name).trim()]));
	}, Object.keys(tokens));
	result.seen.variables = variables;
	// Opaque keeps VS Code's Modern UI (user, 2026-12-10); its own values outrank tokens.css on purpose.
	const modernUi = await page.locator('.monaco-workbench.modern-ui').count() > 0;
	result.seen.modernUi = modernUi;
	if (!modernUi) {
		for (const [name, value] of Object.entries(tokens)) {
			check(variables[name] === value, `${name} is ${value} (seen ${variables[name]})`);
		}
		result.steps.push('the workbench reads the token values of tokens.css');
	}

	const colours = {
		titleBar: await page.locator('.part.titlebar').evaluate(part => getComputedStyle(part).backgroundColor),
		editor: await page.locator('.monaco-editor .monaco-editor-background').first().evaluate(part => getComputedStyle(part).backgroundColor),
	};
	result.seen.colours = colours;
	check(colours.titleBar === 'rgb(20, 20, 20)', 'the title bar is #141414');
	check(colours.editor === 'rgb(20, 20, 20)', 'the editor is #141414 (Opaque Neovim, the default theme since 2026-12-16)');
	result.steps.push('chrome and editor #141414 (Opaque Neovim)');
	await shot(page, 'look-1-editor');

	const seenRules: Record<string, string> = {};
	for (const rule of partRules) {
		const element = page.locator(rule.selector).first();
		await element.waitFor({ state: 'attached', timeout: 5000 });
		const value = await element.evaluate((node, property) => getComputedStyle(node).getPropertyValue(property), rule.property);
		seenRules[`${rule.selector} ${rule.property}`] = value;
		check(value === rule.expected, `${rule.selector} has ${rule.property} ${rule.expected} (seen ${value})`);
	}
	result.seen.partRules = seenRules;
	result.steps.push(`${partRules.length} part rules of look/*.css win over VS Code's (UI3)`);
	const searchBoxes = await page.locator('.part.titlebar .command-center').count();
	result.seen.titleBarSearchBoxes = searchBoxes;
	check(searchBoxes === 0, `the title bar has no search box, as in Cursor (window.commandCenter is off by default; seen ${searchBoxes})`);
	const stripColours = await page.evaluate(() => {
		// The colour on screen: a transparent element shows the first ancestor that has a colour.
		const shown = (element: Element | null): string => {
			for (let node = element; node; node = node.parentElement) {
				const colour = getComputedStyle(node).backgroundColor;
				if (colour !== 'rgba(0, 0, 0, 0)') {
					return colour;
				}
			}
			return 'none';
		};
		return { tabRow: shown(document.querySelector('.part.editor .tabs-and-actions-container')), sideBar: shown(document.querySelector('.part.sidebar')) };
	});
	result.seen.stripColours = stripColours;
	check(stripColours.tabRow === stripColours.sideBar, `the tab row has the side bar's colour, as in Cursor (seen ${stripColours.tabRow} and ${stripColours.sideBar})`);
	const headerLines = await page.evaluate(() => {
		const header = document.querySelector('.part.sidebar > .header-or-footer.header');
		const dividers = header ? [...header.querySelectorAll('.tab-divider')].filter(divider => getComputedStyle(divider).backgroundColor !== 'rgba(0, 0, 0, 0)').length : -1;
		return { underline: header ? getComputedStyle(header).boxShadow : 'none', dividers };
	});
	result.seen.headerLines = headerLines;
	check(headerLines.dividers === 0 && /^rgba\(0, 0, 0, 0\)|^none/.test(headerLines.underline), `the side bar's icon row has no dividers and no underline, as in Cursor (seen ${JSON.stringify(headerLines)})`);

	await page.keyboard.press('F1');
	const palette = page.locator('.quick-input-widget');
	await palette.waitFor({ state: 'visible' });
	const paletteShadow = await palette.evaluate(widget => getComputedStyle(widget).boxShadow);
	result.seen.paletteShadow = paletteShadow;
	if (!modernUi) {
		check(paletteShadow.includes('inset'), 'the command palette draws Cursor\'s xl shadow');
	}
	const paletteLook = await palette.evaluate(widget => {
		const list = widget.querySelector('.quick-input-list .monaco-list')!.getBoundingClientRect();
		const row = widget.querySelector('.quick-input-list .monaco-list-row')!.getBoundingClientRect();
		const motion = !!widget.closest('.monaco-workbench.modern-ui.monaco-enable-motion');
		return { radius: getComputedStyle(widget).borderTopLeftRadius, rowLeftGap: row.left - list.left, rowRightGap: list.right - row.right, motion, animation: getComputedStyle(widget).animationName };
	});
	result.seen.paletteLook = paletteLook;
	check(paletteLook.radius === '8px', `the command palette has 8px corners (seen ${paletteLook.radius})`);
	check(paletteLook.rowLeftGap === 5 && paletteLook.rowRightGap === 5, `palette rows sit 5px inside the list on both sides (seen ${paletteLook.rowLeftGap}px, ${paletteLook.rowRightGap}px)`);
	check(paletteLook.animation === 'none', `the command palette opens without an animation, as Cursor's does (seen ${paletteLook.animation}, motion classes ${paletteLook.motion})`);
	result.steps.push('F1: the command palette opened');
	await shot(page, 'look-2-palette');
	await page.keyboard.press('Escape');
});
