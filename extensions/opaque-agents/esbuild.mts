/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/
import { cp, mkdir } from 'node:fs/promises';
import * as path from 'node:path';
import { run } from '../esbuild-extension-common.mts';
import { run as runWebview } from '../esbuild-webview-common.mts';

const srcDir = path.join(import.meta.dirname, 'src');
const outDir = path.join(import.meta.dirname, 'dist');
const viewDir = path.join(import.meta.dirname, 'view');

await run({
	platform: 'node',
	entryPoints: {
		'extension': path.join(srcDir, 'extension.ts'),
		'keeper': path.join(srcDir, 'keeper.ts'),
		'startTerminal': path.join(srcDir, 'startTerminal.ts'),
	},
	srcDir,
	outdir: outDir,
}, process.argv);

// The terminal server runs as Node inside Opaque. node-pty is native: it loads from Opaque's node_modules at run time.
await run({
	platform: 'node',
	entryPoints: {
		'terminalServer': path.join(srcDir, 'terminalServer', 'main.ts'),
	},
	srcDir,
	outdir: outDir,
	additionalOptions: { external: ['vscode', 'node-pty'] },
}, process.argv);

// The Multiplexer webview: one script, and beside it the files it loads: Ghostty's WASM, the two icon fonts, the styles.
await runWebview({
	entryPoints: { 'main': path.join(viewDir, 'main.ts') },
	srcDir: viewDir,
	outdir: path.join(outDir, 'view'),
	additionalOptions: { format: 'iife' },
}, process.argv, async viewOut => {
	await mkdir(viewOut, { recursive: true });
	await cp(path.join(viewDir, 'ghostty', 'vendor', 'ghostty-vt.wasm'), path.join(viewOut, 'ghostty-vt.wasm'));
	await cp(path.join(viewDir, 'ghostty', 'vendor', 'ghostty-write-pty.wasm'), path.join(viewOut, 'ghostty-write-pty.wasm'));
	await cp(path.join(viewDir, 'ghostty', 'fonts', 'SymbolsNerdFontMono-Regular.woff2'), path.join(viewOut, 'SymbolsNerdFontMono-Regular.woff2'));
	// The program icons of the lists and headers are glyphs of this font and of the symbols font, loaded by main.css.
	await cp(path.join(import.meta.dirname, '..', '..', 'src', 'vs', 'base', 'browser', 'ui', 'codicons', 'codicon', 'codicon.ttf'), path.join(viewOut, 'codicon.ttf'));
	await cp(path.join(viewDir, 'main.css'), path.join(viewOut, 'main.css'));
});
