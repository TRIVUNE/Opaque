/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/**
 * Loads every grammar in grammars.json and reads a tiny function with its guessed table. Prints JSON:
 * { failures, noGraph }. Run by grammars.test.ts in its own process with --liftoff-only, because optimizing the
 * huge lexer functions of 350 grammars in one process runs V8 out of memory.
 */

import * as path from '../../../../../../base/common/path.js';
import { guessedTable } from '../../../common/graph/languages.js';
import { loadLanguage, manifest, readGraph } from './graphLoader.js';

const wasmDirs = [path.join(process.cwd(), 'node_modules/@vscode/tree-sitter-wasm/wasm'), path.join(process.cwd(), 'extensions/opaque-graph/grammars')];

/** A tiny function per programming language: 'twice' calls 'add' on its parameter. Other grammars read 'add(n)'. */
const samples: Record<string, string> = {
	ada: 'function Twice (N : Integer) return Integer is\nbegin\n   return Add (N, N);\nend Twice;\n',
	bash: 'twice() {\n  add "$1" "$1"\n}\n',
	c: 'int twice(int n) { return add(n, n); }\n',
	'c-sharp': 'class A { int Twice(int n) { return add(n, n); } }\n',
	c3: 'fn int twice(int n) { return add(n, n); }\n',
	cairo: 'fn twice(n: felt252) -> felt252 { add(n, n) }\n',
	commonlisp: '(defun twice (n) (add n n))\n',
	cpp: 'int twice(int n) { return add(n, n); }\n',
	crystal: 'def twice(n)\n  add(n, n)\nend\n',
	cuda: '__device__ int twice(int n) { return add(n, n); }\n',
	cython: 'def twice(n):\n    return add(n, n)\n',
	d: 'int twice(int n) { return add(n, n); }\n',
	dart: 'int twice(int n) { return add(n, n); }\n',
	elixir: 'def twice(n) do\n  add(n, n)\nend\n',
	elm: 'twice n =\n    add n n\n',
	erlang: 'twice(N) -> add(N, N).\n',
	fortran: 'function twice(n)\n  twice = add(n, n)\nend function twice\n',
	fsharp: 'let twice n = add n n\n',
	gdscript: 'func twice(n):\n\treturn add(n, n)\n',
	gleam: 'pub fn twice(n) {\n  add(n, n)\n}\n',
	glsl: 'int twice(int n) { return add(n, n); }\n',
	go: 'package main\nfunc twice(n int) int { return add(n, n) }\n',
	groovy: 'def twice(n) { return add(n, n) }\n',
	hack: '<?hh\nfunction twice(int $n): int { return add($n, $n); }\n',
	haskell: 'twice n = add n n\n',
	haxe: 'class A { static function twice(n:Int):Int { return add(n, n); } }\n',
	hlsl: 'int twice(int n) { return add(n, n); }\n',
	java: 'class A { int twice(int n) { return add(n, n); } }\n',
	javascript: 'function twice(n) { return add(n, n); }\n',
	julia: 'function twice(n)\n    add(n, n)\nend\n',
	kotlin: 'fun twice(n: Int): Int { return add(n, n) }\n',
	lua: 'function twice(n) return add(n, n) end\n',
	luau: 'function twice(n: number): number return add(n, n) end\n',
	matlab: 'function y = twice(n)\n  y = add(n, n);\nend\n',
	mojo: 'fn twice(n: Int) -> Int:\n    return add(n, n)\n',
	nix: 'twice = n: add n n;\n',
	objc: 'int twice(int n) { return add(n, n); }\n',
	ocaml: 'let twice n = add n n\n',
	odin: 'twice :: proc(n: int) -> int { return add(n, n) }\n',
	pascal: 'function Twice(N: Integer): Integer;\nbegin\n  Twice := Add(N, N);\nend;\n',
	perl: 'sub twice { my ($n) = @_; return add($n, $n); }\n',
	php: '<?php\nfunction twice($n) { return add($n, $n); }\n',
	powershell: 'function Twice($n) { add $n $n }\n',
	python: 'def twice(n):\n    return add(n, n)\n',
	r: 'twice <- function(n) {\n  add(n, n)\n}\n',
	racket: '(define (twice n) (add n n))\n',
	ruby: 'def twice(n)\n  add(n, n)\nend\n',
	rust: 'fn twice(n: i32) -> i32 { add(n, n) }\n',
	scala: 'def twice(n: Int): Int = add(n, n)\n',
	scheme: '(define (twice n) (add n n))\n',
	solidity: 'contract A { function twice(uint n) public returns (uint) { return add(n, n); } }\n',
	squirrel: 'function twice(n) { return add(n, n); }\n',
	starlark: 'def twice(n):\n    return add(n, n)\n',
	swift: 'func twice(n: Int) -> Int { return add(n, n) }\n',
	tcl: 'proc twice {n} { return [add $n $n] }\n',
	teal: 'function twice(n: number): number return add(n, n) end\n',
	tsx: 'function twice(n: number) { return add(n, n); }\n',
	typescript: 'function twice(n: number) { return add(n, n); }\n',
	v: 'fn twice(n int) int { return add(n, n) }\n',
	vim: 'function! Twice(n)\n  return Add(a:n, a:n)\nendfunction\n',
	wgsl: 'fn twice(n: i32) -> i32 { return add(n, n); }\n',
	zig: 'fn twice(n: i32) i32 { return add(n, n); }\n',
	zsh: 'twice() {\n  add "$1" "$1"\n}\n',
};

const failures: string[] = [];
const noGraph: string[] = [];
for (const { name } of manifest.grammars) {
	try {
		const language = await loadLanguage(wasmDirs, name);
		const source = samples[name] ?? 'add(n)\n';
		const graph = readGraph(source, language, guessedTable(language, name), Math.max(0, source.toLowerCase().indexOf('add')));
		if (samples[name] && !graph) {
			noGraph.push(name);
		}
	} catch (error) {
		failures.push(`${name}: ${error}`);
	}
}
console.log(JSON.stringify({ failures, noGraph }));
