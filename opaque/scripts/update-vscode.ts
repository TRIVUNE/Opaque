/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// Merges a new VS Code release into Opaque: node opaque/scripts/update-vscode.ts <upstream-ref> | --check [--skip-build]

import { execFileSync, spawnSync } from 'node:child_process';
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';

/** The commit Opaque forked from. The base for `--check` until the first VS Code merge. */
const forkBase = '517c9036633';

interface PackageJson {
	contributes?: {
		commands?: { command: string }[];
		keybindings?: { command: string; args?: { commands?: (string | { command: string })[] } }[];
		menus?: Record<string, { command?: string }[]>;
	};
}

/** Sets every overlay key on VS Code's product.json: existing keys keep their position, new keys go last. */
export function applyProductOverlay(productText: string, overlay: Record<string, unknown>): string {
	return JSON.stringify(Object.assign(JSON.parse(productText), overlay), null, '\t') + '\n';
}

/** The VS Code command ids Opaque uses: from keybindings, menus and `executeCommand('<id>'`, minus the ids Opaque contributes itself. */
export function collectCommandIds(packageJsons: object[], sources: string[]): string[] {
	const used = new Set<string>();
	const contributed = new Set<string>(['setContext']);
	for (const { contributes } of packageJsons as PackageJson[]) {
		for (const { command } of contributes?.commands ?? []) {
			contributed.add(command);
		}
		for (const { command, args } of contributes?.keybindings ?? []) {
			used.add(command);
			for (const wrapped of command === 'runCommands' ? args?.commands ?? [] : []) {
				used.add(typeof wrapped === 'string' ? wrapped : wrapped.command);
			}
		}
		for (const items of Object.values(contributes?.menus ?? {})) {
			for (const { command } of items) {
				if (command) {
					used.add(command);
				}
			}
		}
	}
	for (const source of sources) {
		for (const match of source.matchAll(/executeCommand(?:<[^'"]*?>)?\(\s*(['"])([^'"]+)\1/g)) {
			used.add(match[2]);
		}
	}
	return [...used].filter(id => !contributed.has(id)).sort();
}

/** `a{b,c}d` becomes `abd` and `acd`. */
function expandBraces(text: string): string[] {
	const match = /\{([^{}]*)\}/.exec(text);
	if (!match) {
		return [text];
	}
	return match[1].split(',').flatMap(alternative => expandBraces(text.slice(0, match.index) + alternative + text.slice(match.index + match[0].length)));
}

/** True if OPAQUE_CHANGES.md lists the file in backticks, by exact path or by a pattern with `*` and `{a,b}`. */
function isListed(file: string, changesMd: string): boolean {
	const listed = Array.from(changesMd.matchAll(/`([^`]+)`/g), match => match[1]).flatMap(expandBraces);
	return listed.some(pattern => new RegExp('^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$').test(file));
}

/** True for a conflicted file that a merge must resolve by keeping Opaque's version: an icon or logo that OPAQUE_CHANGES.md lists. */
export function isKeptOurs(file: string, changesMd: string): boolean {
	return (file.startsWith('resources/') || file.endsWith('.svg')) && isListed(file, changesMd);
}

function git(args: string[]): string {
	return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
}

/** Starts the merge and resolves the expected conflicts. Returns false if a conflict is left for a person. */
function merge(ref: string, changesMd: string): boolean {
	if (git(['status', '--porcelain']) !== '') {
		throw new Error('The working tree is not clean. Commit or stash first.');
	}
	git(['fetch', 'upstream', '--tags']);
	const ancestor = spawnSync('git', ['merge-base', '--is-ancestor', ref, 'HEAD']).status;
	if (ancestor !== 1) {
		throw new Error(ancestor === 0 ? `${ref} is already merged.` : `Unknown ref: ${ref}.`);
	}
	git(['switch', '-c', `update/${ref.replaceAll('/', '-')}`]);
	// A non-zero exit is normal here: it means conflicts.
	spawnSync('git', ['merge', '--no-ff', '--no-commit', ref], { stdio: 'inherit' });
	if (spawnSync('git', ['rev-parse', '-q', '--verify', 'MERGE_HEAD']).status !== 0) {
		throw new Error('The merge did not start. Read the git message above.');
	}
	const unresolved: string[] = [];
	for (const file of git(['diff', '--name-only', '--diff-filter=U']).split('\n').filter(Boolean)) {
		if (file === 'product.json') {
			continue;
		}
		if (isKeptOurs(file, changesMd)) {
			git(['checkout', '--ours', file]);
			git(['add', file]);
		} else {
			unresolved.push(file);
		}
	}
	// `git show` and not `checkout --theirs`: it also works when product.json merged without a conflict.
	const overlay = JSON.parse(readFileSync('opaque/product-opaque.json', 'utf8'));
	writeFileSync('product.json', applyProductOverlay(git(['show', `${ref}:product.json`]), overlay));
	git(['add', 'product.json']);
	if (unresolved.length > 0) {
		console.log(`Conflicts left:\n${unresolved.map(file => `  ${file}`).join('\n')}\nResolve by hand, then run --check.`);
	}
	return unresolved.length === 0;
}

function run(command: string, args: string[], shell = false): boolean {
	return spawnSync(command, args, { stdio: 'inherit', shell }).status === 0;
}

/** Runs the checks and prints each as `ok` or `FAIL: ...`. Returns true if all pass. */
function check(ref: string | undefined, skipBuild: boolean, changesMd: string): boolean {
	let passed = true;
	const report = (name: string, problem?: string) => {
		console.log(`${name}: ${problem ? `FAIL: ${problem}` : 'ok'}`);
		passed &&= !problem;
		return !problem;
	};

	const packageJsons = globSync('extensions/opaque-*/package.json').map(file => JSON.parse(readFileSync(file, 'utf8')));
	const sources = globSync('extensions/opaque-*/src/**/*.ts').map(file => readFileSync(file, 'utf8'));
	const ids = collectCommandIds(packageJsons, sources);
	// shortcut: VS Code makes `workbench.action.openEditorAtIndex1..8` in a loop, so an id also passes if its name without the trailing number is quoted; upgrade if a removed numbered id slips through.
	const names = (id: string) => [id, id.replace(/\d+$/, '')];
	// One git grep for all ids: it prints each quoted name that appears in a .ts file under src/vs.
	const grep = spawnSync('git', ['grep', '-h', '-o', '-F', ...ids.flatMap(names).flatMap(name => ['-e', `'${name}'`, '-e', `"${name}"`]), '--', ':(glob)src/vs/**/*.ts'], { encoding: 'utf8', maxBuffer: 1 << 26 });
	const found = new Set(grep.stdout.split('\n').map(line => line.slice(1, -1)));
	const missing = ids.filter(id => !names(id).some(name => found.has(name)));
	report('a. VS Code commands that Opaque uses exist', missing.length > 0 ? `missing ${missing.join(', ')}` : undefined);

	// Without a ref: the VS Code commit of the latest merge since the fork, or the fork point itself.
	const lastMerge = git(['log', '--first-parent', '--merges', '-1', '--format=%P', `${forkBase}..HEAD`]).split(' ')[1];
	const base = ref ? git(['merge-base', 'HEAD', ref]) : lastMerge ?? forkBase;
	const changed = git(['diff', '--name-only', base, 'HEAD', '--', '.', ':!opaque', ':!extensions/opaque-*']).split('\n').filter(Boolean);
	const unlisted = changed.filter(file => !isListed(file, changesMd));
	report('b. Changes outside opaque/ are in OPAQUE_CHANGES.md', unlisted.length > 0 ? `not listed: ${unlisted.join(', ')}` : undefined);

	if (!skipBuild) {
		const steps: [string, () => boolean][] = [
			['c1. pnpm install', () => run('pnpm', ['install'], true)],
			['c2. pnpm run build-fast', () => run('pnpm', ['run', 'build-fast'], true)],
			// build-fast only transpiles; this catches VS Code API changes that break src/vs/workbench/contrib/opaque/ (D22).
			['c2b. pnpm run typecheck-client', () => run('pnpm', ['run', 'typecheck-client'], true)],
			['c3. Opaque tests', () => run(process.execPath, ['--test', 'extensions/opaque-terminal/src/test/*.test.ts', 'opaque/scripts/*.test.ts'])],
			// The graph tests live in src/ and run in VS Code's own unit-test runner.
			['c4. Opaque unit tests', () => process.platform === 'win32' ? run('cmd', ['/c', 'scripts\\test.bat', '--grep', 'Opaque']) : run('scripts/test.sh', ['--grep', 'Opaque'])],
		];
		// Stop at the first failure: a failed install makes the build and tests meaningless.
		steps.every(([name, step]) => report(name, step() ? undefined : 'exit code not 0'));
	}
	return passed;
}

function main(args: string[]): number {
	const ref = args.find(arg => !arg.startsWith('--'));
	const checkOnly = args.includes('--check');
	if (!checkOnly && !ref) {
		console.log('Usage: node opaque/scripts/update-vscode.ts <upstream-ref> | --check [--skip-build]');
		return 1;
	}
	process.chdir(path.resolve(import.meta.dirname, '../..'));
	const changesMd = readFileSync('opaque/OPAQUE_CHANGES.md', 'utf8');
	try {
		if (!checkOnly && !merge(ref!, changesMd)) {
			return 1;
		}
		if (!check(ref, args.includes('--skip-build'), changesMd)) {
			return 1;
		}
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		return 1;
	}
	if (!checkOnly) {
		console.log('Next: look at `git diff --cached --stat`, run the app (`scripts\\code.bat`), then `git commit`.');
	}
	return 0;
}

if (import.meta.main) {
	process.exitCode = main(process.argv.slice(2));
}
