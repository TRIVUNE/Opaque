// Shared steps for the verify-opaque journeys. Each journey imports from here.
import { chromium } from 'playwright-core';
import type { Browser, Page } from 'playwright-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const repoRoot = resolve(import.meta.dirname, '..', '..', '..', '..', '..');
const currentFile = join(repoRoot, '.workers', 'verify', 'current.json');

/** What start.ps1 recorded about the running instance. */
export interface RunInfo {
	cdpPort: number;
	runDir: string;
	workspace: string;
	evidence: string;
}

/** A journey's record: what was done, what was seen, pass or fail. */
export interface JourneyResult {
	journey: string;
	steps: string[];
	seen: Record<string, unknown>;
	passed: boolean;
	failure?: string;
}

/** Reads the run recorded by start.ps1. */
export function readRun(): RunInfo {
	const text = readFileSync(currentFile, 'utf8').replace(/^﻿/, ''); // PowerShell 5.1 writes a BOM
	return JSON.parse(text);
}

/** Attaches to the running Opaque over CDP and returns its workbench page. */
export async function connect(): Promise<{ browser: Browser; page: Page; run: RunInfo }> {
	const run = readRun();
	const browser = await chromium.connectOverCDP(`http://127.0.0.1:${run.cdpPort}`);
	const pages = browser.contexts().flatMap(context => context.pages());
	const page = pages.find(candidate => candidate.url().includes('workbench'));
	if (!page) {
		throw new Error(`No page with "workbench" in its URL. Pages: ${pages.map(p => p.url()).join(', ')}`);
	}
	await page.locator('.monaco-workbench').waitFor({ timeout: 30000 });
	return { browser, page, run };
}

/** Clicks away any first-run button or overlay that is still showing. */
export async function dismissFirstRun(page: Page): Promise<void> {
	const shortTimeout = 3000;
	await page.getByText('Continue without Signing In').click({ timeout: shortTimeout }).catch(() => { });
	await page.getByRole('button', { name: 'Get Started' }).click({ timeout: shortTimeout }).catch(() => { });
	await page.keyboard.press('Escape');
	await page.keyboard.press('Escape');
}

/** Opens a workspace file with Ctrl+P and waits for its tab. */
export async function openFile(page: Page, name: string): Promise<void> {
	await page.keyboard.press('Control+p');
	await page.locator('.quick-input-widget').waitFor({ state: 'visible' });
	await page.keyboard.type(name, { delay: 40 });
	// Enter opens the focused row: before the list has filtered, that is another file.
	await page.locator('.quick-input-list .monaco-list-row.focused', { hasText: name }).waitFor();
	await page.keyboard.press('Enter');
	await page.locator(`.tab[data-resource-name="${name}"]`).waitFor();
}

/** Swaps text and graph with Ctrl+Alt+G, and waits for the target view. */
export async function toggleGraph(page: Page, expected: 'graph' | 'text'): Promise<void> {
	await page.keyboard.press('Control+Alt+g');
	const graph = page.locator('.opaque-graph-editor');
	await graph.waitFor({ state: expected === 'graph' ? 'visible' : 'detached' });
}

/** Returns the text of every box in the open graph. */
export async function readBoxes(page: Page): Promise<string[]> {
	return page.locator('.opaque-graph-editor g.box').evaluateAll(
		boxes => boxes.map(box => box.textContent ?? ''));
}

/** The Playwright key for one typed character: a space and a tab have names of their own. */
function keyName(character: string): string {
	if (character === ' ') {
		return 'Space';
	}
	return character === '\t' ? 'Tab' : character;
}

/** Presses N in the graph and types one line into the new code box (a tab moves from a new binding's name to its value), then closes it with Ctrl+Enter. */
export async function addCodeBox(page: Page, code: string): Promise<void> {
	await page.locator('.opaque-graph-editor').focus();
	await page.keyboard.press('n');
	await page.locator('.new-box').waitFor();
	// Keys typed before the small editor has focus are lost.
	await page.locator('.new-box .monaco-editor.focused').waitFor();
	for (const character of code) {
		await page.keyboard.press(keyName(character));
	}
	await page.keyboard.press('Control+Enter');
	await page.locator('.new-box').waitFor({ state: 'detached' });
	// The graph is redrawn from the changed text a moment after the box closes.
	await page.locator('.opaque-graph-editor g.box', { hasText: code }).first().waitFor({ timeout: 5000 }).catch(() => undefined);
}

/** Saves with Ctrl+S and waits until no tab is dirty. */
export async function saveFile(page: Page): Promise<void> {
	await page.keyboard.press('Control+s');
	await page.locator('.tab.dirty').first().waitFor({ state: 'detached' });
}

/** Runs a command from the command palette by its title. */
export async function runCommand(page: Page, title: string): Promise<void> {
	await page.keyboard.press('F1');
	await page.locator('.quick-input-widget').waitFor({ state: 'visible' });
	await page.keyboard.type(title, { delay: 40 });
	await page.locator('.quick-input-list .monaco-list-row.focused', { hasText: title }).waitFor();
	await page.keyboard.press('Enter');
}

/** Reads a file of the scratch workspace from disk. */
export function readWorkspaceFile(name: string): string {
	return readFileSync(join(readRun().workspace, name), 'utf8');
}

/** Saves a screenshot (2x device pixels) into the evidence folder and returns its path. */
export async function shot(page: Page, name: string): Promise<string> {
	const path = join(readRun().evidence, `${name}.png`);
	await page.screenshot({ path });
	return path;
}

/** Throws when the condition is false. */
export function check(condition: boolean, message: string): asserts condition {
	if (!condition) {
		throw new Error(`Check failed: ${message}`);
	}
}

/** Runs a journey, writes result.json into the evidence folder, and exits non-zero on failure. */
export async function runJourney(
	journey: string,
	body: (page: Page, result: JourneyResult) => Promise<void>,
): Promise<void> {
	const { browser, page, run } = await connect();
	const result: JourneyResult = { journey, steps: [], seen: {}, passed: false };
	try {
		await body(page, result);
		result.passed = true;
	} catch (error) {
		result.failure = error instanceof Error ? error.message : String(error);
		await shot(page, `${journey}-failure`).catch(() => { });
	}
	mkdirSync(run.evidence, { recursive: true });
	writeFileSync(join(run.evidence, `${journey}.result.json`), JSON.stringify(result, null, '\t'));
	console.log(JSON.stringify(result, null, '\t'));
	await browser.close();
	process.exit(result.passed ? 0 : 1);
}
