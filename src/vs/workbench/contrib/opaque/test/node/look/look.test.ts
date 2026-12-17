/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import * as fs from 'fs';
import * as path from '../../../../../../base/common/path.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';
import { asCssVariableName, getSizeRegistry } from '../../../../../../platform/theme/common/sizeRegistry.js';

const sourceRoot = path.join(process.cwd(), 'src/vs');
const lookDir = path.join(sourceRoot, 'workbench/contrib/opaque/browser/look');
const opaqueDir = path.join(sourceRoot, 'workbench/contrib/opaque');

/** The selectors and declarations of every Opaque look stylesheet, comments removed. */
function readLookCss(): string {
	return fs.readdirSync(lookDir)
		.filter(name => name.endsWith('.css'))
		.map(name => fs.readFileSync(path.join(lookDir, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''))
		.join('\n');
}

/** The classes our selectors target. Only the text before each `{` is a selector, so data URLs inside declarations are skipped. */
function targetedClasses(css: string): Set<string> {
	const classes = new Set<string>();
	for (const selector of css.matchAll(/(?<selector>[^{}]+)\{/g)) {
		for (const className of selector.groups!.selector.matchAll(/\.(?<name>-?[a-zA-Z_][\w-]*)/g)) {
			classes.add(className.groups!.name);
		}
	}
	return classes;
}

/** The `--vscode-*` variables our stylesheets set. */
function setVariables(css: string): string[] {
	return [...css.matchAll(/(?<name>--vscode-[\w-]+)\s*:/g)].map(match => match.groups!.name);
}

/** Every .ts and .css file of VS Code's own source, without Opaque's. */
function* upstreamSourceFiles(dir: string): Generator<string> {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			if (full !== opaqueDir && entry.name !== 'test') {
				yield* upstreamSourceFiles(full);
			}
		} else if (full.endsWith('.ts') || full.endsWith('.css')) {
			yield full;
		}
	}
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

suite('Opaque - Look merge guard', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('every class the look targets is still in VS Code, and every variable it sets is still VS Code\'s', function () {
		// About 1 s warm; reading all of src/vs from a cold disk cache once took over 60 s.
		this.timeout(120_000);
		const css = readLookCss();
		const missingClasses = new Set([...targetedClasses(css)].filter(name => !name.startsWith('opaque-')));
		const registeredSizes = new Set(getSizeRegistry().getSizes().map(size => asCssVariableName(size.id)));
		const unregisteredVariables = new Set(setVariables(css).filter(name => !registeredSizes.has(name)));

		for (const file of upstreamSourceFiles(sourceRoot)) {
			if (missingClasses.size === 0 && unregisteredVariables.size === 0) {
				break;
			}
			const text = fs.readFileSync(file, 'utf8');
			for (const className of missingClasses) {
				// VS Code registers an icon by its name and makes the class `codicon-<name>` from it.
				const name = className.replace(/^codicon-/, '');
				if (new RegExp(`(?<![\\w-])(${escapeRegExp(className)}(?![\\w-])|(?<=')${escapeRegExp(name)}')`).test(text)) {
					missingClasses.delete(className);
				}
			}
			// A variable that is not a registered size counts when VS Code's own CSS declares it (the shadows in style.css).
			for (const name of unregisteredVariables) {
				if (file.endsWith('.css') && new RegExp(`${escapeRegExp(name)}\\s*:`).test(text)) {
					unregisteredVariables.delete(name);
				}
			}
		}

		assert.deepStrictEqual(
			{ missingClasses: [...missingClasses], unregisteredVariables: [...unregisteredVariables] },
			{ missingClasses: [], unregisteredVariables: [] },
			'VS Code renamed or removed what an Opaque look stylesheet relies on: update the file in browser/look/.'
		);
	});
});
