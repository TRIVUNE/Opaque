/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/**
 * Puts every grammar listed in grammars.json into grammars/: downloads the release wasm or builds it from the pinned
 * source with tree-sitter-cli, checks its SHA-256 and saves its licence next to it. A wasm already there with the
 * pinned hash is kept, so a second run downloads nothing. Grammars with source 'vscode' ship with VS Code.
 * Usage: node extensions/opaque-graph/build/fetch-grammars.mts
 */

import { exec } from 'node:child_process';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as https from 'node:https';
import * as os from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';

interface GrammarBase {
	name: string;
	license: string;
	licenseUrl: string;
}

type Grammar = GrammarBase & (
	| { source: 'vscode' }
	| { source: 'release'; url: string; sha256: string }
	| { source: 'build'; archive: string; location?: string; generate?: 'grammar.js' | 'src/grammar.json'; sha256: string }
);

interface Manifest {
	cli: string; // the tree-sitter-cli package that builds 'build' grammars, version pinned
	grammars: Grammar[];
}

const run = promisify(exec);
const extensionDir = path.join(import.meta.dirname, '..');
const grammarsDir = path.join(extensionDir, 'grammars');
const manifest: Manifest = JSON.parse(fs.readFileSync(path.join(extensionDir, 'grammars.json'), 'utf8'));

/** GETs a URL with node:https, following redirects. Not fetch(): GitLab answers its requests with 406. sr.ht answers 403 without a User-Agent. */
function get(url: string, redirects = 5): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		https.get(url, { headers: { 'User-Agent': 'fetch-grammars' } }, response => {
			const { statusCode = 0, headers } = response;
			if (statusCode >= 300 && statusCode < 400 && headers.location && redirects > 0) {
				response.resume();
				resolve(get(new URL(headers.location, url).href, redirects - 1));
			} else if (statusCode !== 200) {
				response.resume();
				reject(new Error(`HTTP ${statusCode}`));
			} else {
				const chunks: Buffer[] = [];
				response.on('data', chunk => chunks.push(chunk));
				response.on('end', () => resolve(Buffer.concat(chunks)));
				response.on('error', reject);
			}
		}).on('error', reject);
	});
}

async function download(url: string): Promise<Buffer> {
	for (let attempt = 1; ; attempt++) {
		try {
			return await get(url);
		} catch (error) {
			if (attempt === 3) {
				throw new Error(`${url}: ${error.message}`);
			}
		}
	}
}

function sha256(bytes: Buffer): string {
	return crypto.createHash('sha256').update(bytes).digest('hex');
}

/** Writes through a temporary file so an interrupted run never leaves a half-written file behind. */
function writeAtomic(file: string, bytes: Buffer): void {
	fs.writeFileSync(`${file}.part`, bytes);
	fs.renameSync(`${file}.part`, file);
}

let firstCompile: Promise<unknown> | undefined;

/** Builds a grammar's wasm from its source archive with tree-sitter-cli (it downloads wasi-sdk itself, no emscripten or docker). */
async function build(grammar: Extract<Grammar, { source: 'build' }>): Promise<Buffer> {
	const workDir = fs.mkdtempSync(path.join(os.tmpdir(), `opaque-grammar-${grammar.name}-`));
	try {
		fs.writeFileSync(path.join(workDir, 'source.tar.gz'), await download(grammar.archive));
		const sourceDir = path.join(workDir, 'source');
		fs.mkdirSync(sourceDir);
		// Relative paths only: GNU tar reads 'C:' in an absolute Windows path as a remote host.
		// A failed extraction is not fatal: Windows cannot create some symlinks (to editor query folders) that the build
		// never reads; a file the build needs fails the build instead, and the SHA-256 check guards the result.
		await run('tar -xzf ../source.tar.gz --strip-components=1', { cwd: sourceDir }).catch(() => undefined);
		const grammarDir = path.join(sourceDir, grammar.location ?? '');
		const cli = `pnpm dlx ${manifest.cli}`;
		if (grammar.generate) {
			await run(`${cli} generate ${grammar.generate === 'src/grammar.json' ? 'src/grammar.json' : ''}`, { cwd: grammarDir });
		}
		const compile = () => run(`${cli} build --wasm -o grammar.wasm .`, { cwd: grammarDir, maxBuffer: 1 << 26 });
		if (!firstCompile) {
			firstCompile = compile(); // the first build downloads wasi-sdk; the others wait for it instead of racing
			await firstCompile;
		} else {
			await firstCompile.catch(() => undefined);
			await compile();
		}
		return fs.readFileSync(path.join(grammarDir, 'grammar.wasm'));
	} finally {
		fs.rmSync(workDir, { recursive: true, force: true });
	}
}

async function fetchGrammar(grammar: Grammar): Promise<'kept' | 'fetched'> {
	if (grammar.source === 'vscode') {
		return 'kept';
	}
	const wasmFile = path.join(grammarsDir, `tree-sitter-${grammar.name}.wasm`);
	const licenseFile = path.join(grammarsDir, `LICENSE-tree-sitter-${grammar.name}`);
	if (fs.existsSync(wasmFile) && fs.existsSync(licenseFile) && sha256(fs.readFileSync(wasmFile)) === grammar.sha256) {
		return 'kept';
	}
	const wasm = grammar.source === 'release' ? await download(grammar.url) : await build(grammar);
	const actual = sha256(wasm);
	if (actual !== grammar.sha256) {
		throw new Error(`SHA-256 mismatch: got ${actual}, grammars.json pins ${grammar.sha256}`);
	}
	writeAtomic(licenseFile, await download(grammar.licenseUrl));
	writeAtomic(wasmFile, wasm);
	return 'fetched';
}

fs.mkdirSync(grammarsDir, { recursive: true });
const counts = { kept: 0, fetched: 0 };
const failures: string[] = [];
const queue = [...manifest.grammars];
await Promise.all(Array.from({ length: 8 }, async () => {
	for (let grammar = queue.shift(); grammar; grammar = queue.shift()) {
		try {
			counts[await fetchGrammar(grammar)]++;
		} catch (error) {
			failures.push(`${grammar.name}: ${String(error.message).trim()}`);
		}
	}
}));
console.log(`[fetch-grammars] ${counts.fetched} fetched, ${counts.kept} already present, ${failures.length} failed`);
if (failures.length) {
	throw new Error(`[fetch-grammars] failed:\n${failures.join('\n')}`);
}
