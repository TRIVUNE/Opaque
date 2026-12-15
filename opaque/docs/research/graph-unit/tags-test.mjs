// Throwaway: for each language whose grammar ships tags.scm, does the query find the function mix in the coverage sample, and does today's reader?
import fs from 'fs';
const base = 'file:///C:/Users/Rog/Programming/Opaque/out/vs/workbench/contrib/opaque/test/node/graph/';
const g = await import(base + 'graphLoader.js');
const s = await import(base + 'samples.js');
const { default: TS } = await import('file:///C:/Users/Rog/Programming/Opaque/node_modules/.pnpm/@vscode+tree-sitter-wasm@0.3.1/node_modules/@vscode/tree-sitter-wasm/wasm/tree-sitter.js');
const T = 'C:/Users/Rog/AppData/Local/Temp/claude/s/894439017529/scratchpad/queries/tags/';
const rows = [];
for (const file of s.sampleFiles()) {
	const grammar = file.split('.')[0];
	if (!fs.existsSync(T + grammar + '.scm')) { continue; }
	const sample = await s.loadSample(file);
	const graph = s.readMix(sample.source, sample.language, sample.table);
	const readerFinds = !!graph && /mix/i.test(graph.name);
	let queryFinds, note = '';
	try {
		const query = new TS.Query(sample.language, fs.readFileSync(T + grammar + '.scm', 'utf8'));
		queryFinds = g.withTree(sample.source, sample.language, root => query.matches(root).some(m =>
			m.captures.some(c => /^definition\.(function|method)/.test(c.name)) && m.captures.some(c => c.name === 'name' && /^mix$/i.test(c.node.text.replace(/^.*[.:]/, '')))));
	} catch (error) {
		queryFinds = undefined; note = String(error.message ?? error).slice(0, 60);
	}
	rows.push({ grammar, readerFinds, queryFinds, note });
}
const count = f => rows.filter(f).length;
console.log(`languages with tags.scm: ${rows.length}`);
console.log(`reader finds mix: ${count(r => r.readerFinds)}; query finds mix: ${count(r => r.queryFinds)}; query fails to load: ${count(r => r.queryFinds === undefined)}`);
console.log(`both: ${count(r => r.readerFinds && r.queryFinds)}; reader only: ${count(r => r.readerFinds && r.queryFinds === false)}; query only: ${count(r => !r.readerFinds && r.queryFinds)}; neither: ${count(r => !r.readerFinds && r.queryFinds === false)}`);
for (const r of rows.filter(r => r.readerFinds !== r.queryFinds)) { console.log(`  ${r.grammar}: reader ${r.readerFinds}, query ${r.queryFinds} ${r.note}`); }
