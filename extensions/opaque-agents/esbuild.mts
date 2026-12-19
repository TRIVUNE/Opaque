/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { cp, mkdir } from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { run } from '../esbuild-extension-common.mts';
import { run as runWebview } from '../esbuild-webview-common.mts';

const srcDir = path.join(import.meta.dirname, 'src');
const outDir = path.join(import.meta.dirname, 'dist');
const viewDir = path.join(import.meta.dirname, 'view');

/**
 * Builds the attach program of kept terminals (terminalServer/attach.c) with MSVC, which node-pty's own build needs too.
 * Windows only; skipped while the program is newer than its C file.
 */
function buildAttachProgram(): void {
	const source = path.join(srcDir, 'terminalServer', 'attach.c');
	const program = path.join(outDir, 'opaque-attach.exe');
	if (process.platform !== 'win32' || (existsSync(program) && statSync(program).mtimeMs >= statSync(source).mtimeMs)) {
		return;
	}
	const vswhere = path.join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft Visual Studio', 'Installer', 'vswhere.exe');
	const installation = existsSync(vswhere)
		? execFileSync(vswhere, ['-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath'], { encoding: 'utf8' }).trim()
		: '';
	if (installation === '') {
		throw new Error('Building opaque-attach.exe needs the C++ tools of Visual Studio (MSVC), as node-pty does.');
	}
	const vcvars = path.join(installation, 'VC', 'Auxiliary', 'Build', 'vcvars64.bat');
	// cl writes its object file to the current folder: a temporary one.
	const objectDir = mkdtempSync(path.join(os.tmpdir(), 'opaque-attach-'));
	mkdirSync(outDir, { recursive: true });
	try {
		const compile = `cl /nologo /O2 /MT /W4 /WX /sdl /DUNICODE /D_UNICODE "/Fe${program}" "${source}"`;
		execFileSync('cmd.exe', ['/d', '/s', '/c', `"call "${vcvars}" >nul 2>&1 && ${compile}"`], { cwd: objectDir, stdio: 'inherit', windowsVerbatimArguments: true });
	} finally {
		rmSync(objectDir, { recursive: true, force: true });
	}
}

buildAttachProgram();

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
