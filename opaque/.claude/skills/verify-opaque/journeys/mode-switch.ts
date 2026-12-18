// Journey: the `Code | Multiplexer` switch in one window (multiplexer task 3). With a file and a terminal open, each side
// of the switch swaps the editor and the panel, at most three frames slower than VS Code's own Move Panel command; Ctrl+J hides the part at the bottom (the panel in Code, the
// editor in the Multiplexer); the mode is still there after the window is reloaded.
import type { Page } from 'playwright';
import { runJourney, dismissFirstRun, openFile, runCommand, shot, check } from '../scripts/opaque.ts';

/** Where the editor and the panel are, in pixels; a hidden part has no height. */
interface PartBoxes {
	editorTop: number;
	editorHeight: number;
	panelTop: number;
	panelHeight: number;
	terminalShown: boolean;
}

async function readParts(page: Page): Promise<PartBoxes> {
	return page.evaluate(() => {
		const box = (selector: string) => {
			const part = document.querySelector<HTMLElement>(selector);
			const rect = part?.offsetParent ? part.getBoundingClientRect() : undefined;
			return { top: Math.round(rect?.top ?? 0), height: Math.round(rect?.height ?? 0) };
		};
		const editor = box('.part.editor');
		const panel = box('.part.panel');
		const terminal = document.querySelector<HTMLElement>('.part.panel .integrated-terminal');
		return { editorTop: editor.top, editorHeight: editor.height, panelTop: panel.top, panelHeight: panel.height, terminalShown: !!terminal?.offsetParent };
	});
}

const switchSide = (side: 'first' | 'last') => `.part.titlebar .action-item.opaque-window-switch.${side} .action-label`;
const visibleTerminal = '.part.panel .integrated-terminal .xterm >> visible=true';

/**
 * Runs `trigger` and returns the milliseconds until the first frame in which the panel is on the wanted side of the
 * editor. The clock starts in the page before the trigger, so the switch and VS Code's own command are timed the same way.
 */
async function timeMove(page: Page, toTop: boolean, trigger: () => Promise<void>): Promise<number> {
	await page.evaluate(toTop => {
		const panelOnTop = () => document.querySelector('.part.panel')!.getBoundingClientRect().top < document.querySelector('.part.editor')!.getBoundingClientRect().top;
		const start = performance.now();
		(window as unknown as { opaqueMove: Promise<number> }).opaqueMove = (async () => {
			for (let frame = 0; frame < 600 && panelOnTop() !== toTop; frame++) {
				await new Promise(resolve => requestAnimationFrame(resolve));
			}
			await new Promise(resolve => requestAnimationFrame(resolve));
			return Math.round(performance.now() - start);
		})();
	}, toTop);
	await trigger();
	return page.evaluate(() => (window as unknown as { opaqueMove: Promise<number> }).opaqueMove);
}

/** Clicks a side of the switch: 'last' is the Multiplexer. */
function switchTo(page: Page, side: 'first' | 'last'): Promise<number> {
	return timeMove(page, side === 'last', () => page.evaluate(selector => document.querySelector<HTMLElement>(selector)!.click(), switchSide(side)));
}

/** Runs VS Code's own "Move Panel To Top" or "Move Panel To Bottom" from the command palette. */
async function movePanel(page: Page, toTop: boolean): Promise<number> {
	const title = toTop ? 'View: Move Panel To Top' : 'View: Move Panel To Bottom';
	await page.keyboard.press('F1');
	await page.locator('.quick-input-widget').waitFor({ state: 'visible' });
	await page.keyboard.type(title, { delay: 20 });
	await page.locator('.quick-input-list .monaco-list-row.focused', { hasText: title }).waitFor();
	return timeMove(page, toTop, () => page.keyboard.press('Enter'));
}

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Presses Ctrl+J in the editor area and waits for the layout to settle. */
async function pressBottomKey(page: Page): Promise<PartBoxes> {
	await page.keyboard.press('Control+j');
	await page.waitForTimeout(300);
	return readParts(page);
}

await runJourney('mode-switch', async (page, result) => {
	await dismissFirstRun(page);
	await openFile(page, 'demo.ts');
	// One terminal is enough: a second run in the same window reuses the first, so the runs stay comparable
	if (!await page.locator(visibleTerminal).count()) {
		await runCommand(page, 'Terminal: Create New Terminal');
	}
	await page.locator(visibleTerminal).first().waitFor();
	await page.waitForTimeout(1000);
	// The mode is kept per project, so a second run in the same window may start in the Multiplexer.
	const start = await readParts(page);
	if (start.panelTop < start.editorTop) {
		result.seen.startedInMultiplexer = true;
		await switchTo(page, 'first');
	}

	const code = await readParts(page);
	result.seen.code = code;
	check(code.editorTop < code.panelTop, `Code: the editor is above the panel (seen ${JSON.stringify(code)})`);

	const toMultiplexerMs = await switchTo(page, 'last');
	const multiplexer = await readParts(page);
	result.seen.toMultiplexerMs = toMultiplexerMs;
	result.seen.multiplexer = multiplexer;
	result.seen.multiplexerShot = await shot(page, 'mode-switch-multiplexer');
	check(multiplexer.panelTop < multiplexer.editorTop && multiplexer.terminalShown, `Multiplexer: the terminals are above the editor (seen ${JSON.stringify(multiplexer)})`);
	check(Math.abs(multiplexer.panelHeight - code.editorHeight) <= 2, `Multiplexer: the terminals take the editor's height (seen ${multiplexer.panelHeight}, editor was ${code.editorHeight})`);

	await page.locator('.part.editor .monaco-editor textarea').first().focus();
	const editorHidden = await pressBottomKey(page);
	result.seen.editorHidden = editorHidden;
	result.seen.editorHiddenShot = await shot(page, 'mode-switch-editor-hidden');
	check(editorHidden.editorHeight === 0 && editorHidden.panelHeight > multiplexer.panelHeight, `Multiplexer: Ctrl+J hides the editor (seen ${JSON.stringify(editorHidden)})`);
	const editorBack = await pressBottomKey(page);
	check(editorBack.editorHeight > 0 && editorBack.panelTop < editorBack.editorTop, `Multiplexer: Ctrl+J shows the editor again (seen ${JSON.stringify(editorBack)})`);

	await runCommand(page, 'Developer: Reload Window');
	await page.waitForTimeout(3000);
	await page.locator(visibleTerminal).first().waitFor({ timeout: 30000 });
	await page.waitForTimeout(1000);
	const reloaded = await readParts(page);
	result.seen.reloaded = reloaded;
	result.seen.reloadedShot = await shot(page, 'mode-switch-reloaded');
	check(reloaded.panelTop < reloaded.editorTop, `the Multiplexer is still on after a reload (seen ${JSON.stringify(reloaded)})`);

	const toCodeMs = await switchTo(page, 'first');
	const codeAgain = await readParts(page);
	result.seen.toCodeMs = toCodeMs;
	result.seen.codeAgain = codeAgain;
	check(codeAgain.editorTop < codeAgain.panelTop, `Code again: the editor is above the panel (seen ${JSON.stringify(codeAgain)})`);

	await page.locator('.part.editor .monaco-editor textarea').first().focus();
	const panelHidden = await pressBottomKey(page);
	result.seen.panelHidden = panelHidden;
	check(panelHidden.panelHeight === 0 && panelHidden.editorHeight > 0, `Code: Ctrl+J hides the panel (seen ${JSON.stringify(panelHidden)})`);
	const panelBack = await pressBottomKey(page);
	check(panelBack.panelHeight > 0 && panelBack.editorTop < panelBack.panelTop, `Code: Ctrl+J shows the panel again (seen ${JSON.stringify(panelBack)})`);
	result.steps.push('demo.ts and a terminal open; Multiplexer; Ctrl+J twice; reload; Code; Ctrl+J twice');

	// Speed, after the first run of each command (VS Code waits for the extension host on the first run of any command).
	// Both swap the heights of the panel and the editor, and a CPU profile shows the same work in both (setPanelPosition,
	// 160-170 ms on 2026-12-18). The click in the title bar arrives about two frames later than Enter in the palette, so the
	// switch may cost at most three frames (50 ms) more than VS Code's own command that moves the panel.
	const ours: number[] = [];
	const vsCode: number[] = [];
	for (let round = 0; round < 6; round++) {
		ours.push(await switchTo(page, 'last'), await switchTo(page, 'first'));
		vsCode.push(await movePanel(page, true), await movePanel(page, false));
	}
	result.seen.firstSwitchMs = { toMultiplexerMs, toCodeMs };
	result.seen.switchMs = ours;
	result.seen.movePanelMs = vsCode;
	const oursMedian = median(ours.slice(2));
	const vsCodeMedian = median(vsCode.slice(2));
	result.seen.medians = { switchMs: oursMedian, movePanelMs: vsCodeMedian };
	check(oursMedian <= vsCodeMedian + 50, `the switch costs at most three frames more than VS Code's Move Panel (switch ${oursMedian} ms, Move Panel ${vsCodeMedian} ms)`);
});
