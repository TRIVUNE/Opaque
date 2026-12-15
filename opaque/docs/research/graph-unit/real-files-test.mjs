// Throwaway: on real files, per function, how far do a locals.scm query and today's reader agree on parameters, local writes and reads?
import fs from 'fs';
const out = 'file:///C:/Users/Rog/Programming/Opaque/out/vs/workbench/contrib/opaque/';
const g = await import(out + 'test/node/graph/graphLoader.js');
const fg = await import(out + 'common/graph/reader/functionGraph.js');
const { default: TS } = await import('file:///C:/Users/Rog/Programming/Opaque/node_modules/.pnpm/@vscode+tree-sitter-wasm@0.3.1/node_modules/@vscode/tree-sitter-wasm/wasm/tree-sitter.js');
const dirs = ['node_modules/@vscode/tree-sitter-wasm/wasm', 'extensions/opaque-graph/grammars'].map(d => process.cwd() + '/' + d);
const S = 'C:/Users/Rog/AppData/Local/Temp/claude/s/894439017529/scratchpad/';
const norm = n => n.replace(/^[$@%&*]+/, '').toLowerCase();
const plain = n => /^[\w$@-]+$/.test(n);
const sets = {
	python: ['python', ['.github/skills/agent-host-logs/scripts/extract.py', 'build/darwin/patch-dmg.py', 'extensions/copilot/test/simulation/fixtures/review/bank-account-1.py', 'opaque/.claude/skills/verify-opx/fixtures/demo.py', 'extensions/copilot/src/extension/completions-core/vscode-node/prompt/src/test/testdata/example.py']],
	typescript: ['typescript', ['src/vs/workbench/contrib/opaque/common/graph/layout.ts', 'src/vs/workbench/contrib/opaque/common/graph/workspace.ts', 'src/vs/workbench/contrib/opaque/common/graph/route.ts']],
	racket: ['racket', [S + 'realfiles/list.rkt']],
	pony: ['pony', [S + 'realfiles/list.pony']],
};
for (const [lang, [id, files]] of Object.entries(sets)) {
	const language = await g.loadLanguage(dirs, g.grammarFor(id));
	const table = g.tableFor(id, language);
	const query = new TS.Query(language, fs.readFileSync(S + 'queries/' + lang + '-locals.scm', 'utf8'));
	const stats = { functions: 0, paramsSame: 0, writeJ: 0, readJ: 0, queryNoLocals: 0, readerNoLocals: 0 };
	const examples = [];
	for (const file of files) {
		const source = fs.readFileSync(file, 'utf8');
		g.withTree(source, language, root => {
			const functions = fg.collectFunctions(root, table);
			for (const fn of functions) {
				const graph = fg.buildGraph(root, table, fn.startIndex);
				if (!graph || graph.boxes.length < 2) { continue; }
				const nested = functions.filter(other => other !== fn && other.startIndex >= fn.startIndex && other.endIndex <= fn.endIndex);
				const own = node => node.startIndex >= fn.startIndex && node.endIndex <= fn.endIndex && !nested.some(n => node.startIndex >= n.startIndex && node.endIndex <= n.endIndex);
				const box0 = graph.boxes[0];
				const all = []; const walk = (gr, top) => gr.boxes.forEach((b, i) => { if (!(i === 0)) { all.push(b); } if (b.kind !== 'function') { (b.branches ?? []).forEach(br => walk(br.graph, false)); } }); walk(graph, true);
				const reader = { params: new Set(box0.outlets.map(norm)), writes: new Set(all.flatMap(b => b.outlets).filter(plain).map(norm)), reads: new Set(all.flatMap(b => b.inlets).filter(plain).map(norm)) };
				const caps = query.captures(fn).filter(c => own(c.node) && !c.name.startsWith('_') && !/\._/.test(c.name));
				const defs = caps.filter(c => c.name.includes('definition') && !/definition\.(function|method|type|class|field|import)/.test(c.name));
				const inBox0 = c => c.node.startIndex >= box0.start && c.node.endIndex <= box0.end;
				const params = defs.filter(c => inBox0(c) || c.name.includes('parameter'));
				const declared = new Set(defs.map(c => norm(c.node.text)));
				const q = { params: new Set(params.map(c => norm(c.node.text))), writes: new Set(defs.filter(c => !params.includes(c)).map(c => norm(c.node.text))) };
				q.reads = new Set(caps.filter(c => c.name.includes('reference')).map(c => norm(c.node.text)).filter(n => declared.has(n)));
				const readerLocal = new Set([...reader.reads].filter(n => reader.writes.has(n) || reader.params.has(n)));
				const jac = (a, b) => { const u = new Set([...a, ...b]); return u.size === 0 ? 1 : [...a].filter(x => b.has(x)).length / u.size; };
				stats.functions++;
				const same = [...reader.params].sort().join() === [...q.params].sort().join();
				if (same) { stats.paramsSame++; }
				stats.writeJ += jac(reader.writes, q.writes);
				stats.readJ += jac(readerLocal, q.reads);
				if (q.writes.size === 0 && reader.writes.size > 0) { stats.queryNoLocals++; }
				if (reader.writes.size === 0 && q.writes.size > 0) { stats.readerNoLocals++; }
				if (examples.length < 3 && (jac(reader.writes, q.writes) < 0.5 || !same)) { examples.push(`${graph.name}: params reader [${[...reader.params]}] query [${[...q.params]}]; writes reader [${[...reader.writes].slice(0, 6)}] query [${[...q.writes].slice(0, 6)}]`); }
			}
		});
	}
	const n = stats.functions || 1;
	console.log(`== ${lang}: ${stats.functions} functions; parameters identical ${stats.paramsSame}; mean agreement writes ${(stats.writeJ / n).toFixed(2)}, reads ${(stats.readJ / n).toFixed(2)}; query sees no local where the reader does: ${stats.queryNoLocals}; the reverse: ${stats.readerNoLocals}`);
	examples.forEach(e => console.log('   ' + e));
}
