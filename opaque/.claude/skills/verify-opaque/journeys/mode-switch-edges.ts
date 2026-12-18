// Journey: edge cases of the `Code | Multiplexer` switch (multiplexer task 3, step 5). The bottom button's icon follows the
// part at the bottom in both modes; from a panel on the left the terminals still get the large height (B35); with the panel
// aligned to justify, Ctrl+J gives the terminals the whole height and brings the editor back, and Code keeps the panel's
// full width (B34); a hidden bottom stays hidden both ways, also when the terminal has the focus (B36); ten clicks in a
// row end in a whole layout.
import type { Page } from 'playwright';
import { runJourney, dismissFirstRun, openFile, runCommand, shot, check } from '../scripts/opaque.ts';

interface Box { left: number; top: number; width: number; height: number }

/** The editor, the panel (null when hidden) and whether the bottom button shows its part as shown. */
async function readLayout(page: Page): Promise<{ editor: Box | null; panel: Box | null; bottomShown: boolean }> {
	return page.evaluate(() => {
		const box = (selector: string) => {
			const part = document.querySelector<HTMLElement>(selector);
			const rect = part?.offsetParent ? part.getBoundingClientRect() : undefined;
			return rect ? { left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) } : null;
		};
		const button = document.querySelector('.part.titlebar .codicon-panel-layout-icon, .part.titlebar .codicon-panel-layout-icon-off');
		return { editor: box('.part.editor'), panel: box('.part.panel'), bottomShown: !!button?.classList.contains('codicon-panel-layout-icon') };
	});
}

const switchSide = (side: 'first' | 'last') => `.part.titlebar .action-item.opaque-window-switch.${side} .action-label`;

async function switchTo(page: Page, side: 'first' | 'last') {
	await page.evaluate(selector => document.querySelector<HTMLElement>(selector)!.click(), switchSide(side));
	await page.waitForTimeout(400);
	return readLayout(page);
}

async function pressBottomKey(page: Page) {
	await page.locator('.part.editor .monaco-editor textarea').first().focus().catch(() => { });
	await page.keyboard.press('Control+j');
	await page.waitForTimeout(400);
	return readLayout(page);
}

async function command(page: Page, title: string) {
	await runCommand(page, title);
	await page.waitForTimeout(400);
	return readLayout(page);
}

const panelOnTop = (layout: Awaited<ReturnType<typeof readLayout>>) => !!layout.panel && (!layout.editor || layout.panel.top < layout.editor.top);

await runJourney('mode-switch-edges', async (page, result) => {
	await dismissFirstRun(page);
	await openFile(page, 'demo.ts');
	await runCommand(page, 'Terminal: Create New Terminal');
	await page.locator('.part.panel .integrated-terminal .xterm >> visible=true').first().waitFor();
	await page.waitForTimeout(1000);
	if (panelOnTop(await readLayout(page))) {
		await switchTo(page, 'first');
	}

	// The bottom button's icon in both modes
	const codePanelHidden = await pressBottomKey(page);
	const codePanelShown = await pressBottomKey(page);
	const multiplexer = await switchTo(page, 'last');
	const editorHidden = await pressBottomKey(page);
	const editorShown = await pressBottomKey(page);
	result.seen.icon = { codePanelHidden, codePanelShown, multiplexer, editorHidden, editorShown };
	check(!codePanelHidden.bottomShown && codePanelShown.bottomShown && multiplexer.bottomShown && !editorHidden.bottomShown && editorShown.bottomShown, 'the bottom button shows the part at the bottom as hidden or shown, in both modes');
	await switchTo(page, 'first');

	// B35: from a panel on the left, the terminals get the large height
	await command(page, 'View: Move Panel Left');
	const fromSide = await switchTo(page, 'last');
	result.seen.fromSide = fromSide;
	check(panelOnTop(fromSide) && fromSide.panel!.height > fromSide.editor!.height, `from a panel on the left, the terminals are on top and taller than the editor (seen ${JSON.stringify(fromSide)})`);
	await switchTo(page, 'first');

	// B34: with the panel aligned to justify, Ctrl+J brings the editor back, and Code keeps the full width
	const justified = await command(page, 'View: Set Panel Alignment to Justify');
	const justifiedMultiplexer = await switchTo(page, 'last');
	const justifiedHidden = await pressBottomKey(page);
	const justifiedBack = await pressBottomKey(page);
	const justifiedCode = await switchTo(page, 'first');
	result.seen.justify = { justified, justifiedMultiplexer, justifiedHidden, justifiedBack, justifiedCode };
	result.seen.justifyShot = await shot(page, 'mode-switch-edges-justify');
	check(!justifiedHidden.editor && justifiedHidden.panel!.height > justifiedMultiplexer.panel!.height + 100, `justify: Ctrl+J in the Multiplexer gives the terminals the whole height (seen ${JSON.stringify(justifiedHidden)})`);
	check(!!justifiedBack.editor && panelOnTop(justifiedBack), `justify: Ctrl+J twice in the Multiplexer brings the editor back (seen ${JSON.stringify(justifiedBack)})`);
	check(!panelOnTop(justifiedCode) && justifiedCode.panel?.width === justified.panel?.width, `justify: Code keeps the panel's full width (seen ${justifiedCode.panel?.width}, was ${justified.panel?.width})`);
	await command(page, 'View: Set Panel Alignment to Center');

	// B36: a hidden bottom stays hidden both ways, also when the terminal has the focus
	await pressBottomKey(page);
	const hiddenMultiplexer = await switchTo(page, 'last');
	await page.locator('.part.panel .integrated-terminal .xterm >> visible=true').first().click();
	await switchTo(page, 'first');
	await page.waitForTimeout(1000);
	const hiddenCode = await readLayout(page);
	result.seen.hidden = { hiddenMultiplexer, hiddenCode };
	check(!hiddenMultiplexer.editor && !!hiddenMultiplexer.panel, `Code without its panel gives a Multiplexer without the editor (seen ${JSON.stringify(hiddenMultiplexer)})`);
	check(!!hiddenCode.editor && !hiddenCode.panel, `a Multiplexer without the editor gives Code without its panel, with the terminal focused before (seen ${JSON.stringify(hiddenCode)})`);
	await pressBottomKey(page);

	// Ten clicks in a row, the last on Code
	await page.evaluate(([multiplexerSide, codeSide]) => {
		for (let click = 0; click < 10; click++) {
			document.querySelector<HTMLElement>(click % 2 ? codeSide : multiplexerSide)!.click();
		}
	}, [switchSide('last'), switchSide('first')]);
	await page.waitForTimeout(1000);
	const afterClicks = await readLayout(page);
	result.seen.afterClicks = afterClicks;
	check(!!afterClicks.editor && !!afterClicks.panel && !panelOnTop(afterClicks) && afterClicks.editor.height > afterClicks.panel.height, `ten clicks end in Code with the editor above a smaller panel (seen ${JSON.stringify(afterClicks)})`);
	result.steps.push('icon in both modes; panel on the left; justify; hidden bottom with a focused terminal; ten clicks');
});
