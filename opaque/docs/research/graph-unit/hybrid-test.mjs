// Throwaway: compares a locals.scm query reading with today's reader on one coverage sample per language.
import fs from 'fs';
const base = 'file:///C:/Users/Rog/Programming/Opaque/out/vs/workbench/contrib/opaque/test/node/graph/';
const g = await import(base + 'graphLoader.js');
const s = await import(base + 'samples.js');
const { default: TS } = await import('file:///C:/Users/Rog/Programming/Opaque/node_modules/.pnpm/@vscode+tree-sitter-wasm@0.3.1/node_modules/@vscode/tree-sitter-wasm/wasm/tree-sitter.js');
const Q = 'C:/Users/Rog/AppData/Local/Temp/claude/s/894439017529/scratchpad/queries/';
const norm = n => n.replace(/^[$@%&*]+/, '').toLowerCase();
for (const [lang, file] of [['python', 'python.py'], ['racket', 'racket.rkt'], ['pony', 'pony.pony']]) {
	const sample = await s.loadSample(file);
	const graph = s.readMix(sample.source, sample.language, sample.table);
	const all = []; const walk = gr => gr.boxes.forEach((b, i) => { all.push({ b, top: gr === graph, i }); (b.branches ?? []).forEach(br => walk(br.graph)); }); walk(graph);
	const box0 = graph.boxes[0];
	const fnStart = Math.min(...graph.boxes.map(b => b.start)), fnEnd = Math.max(...graph.boxes.map(b => b.end));
	const reader = {
		params: new Set(box0.outlets.map(norm)),
		writes: new Set(all.filter(x => !(x.top && x.i === 0) && x.i !== 0).flatMap(x => x.b.outlets).filter(n => /^[\w$@-]+$/.test(n)).map(norm)),
		reads: new Set(all.filter(x => x.i !== 0).flatMap(x => x.b.inlets).filter(n => /^[\w$@-]+$/.test(n)).map(norm)),
	};
	const query = new TS.Query(sample.language, fs.readFileSync(Q + lang + '-locals.scm', 'utf8'));
	const q = g.withTree(sample.source, sample.language, root => {
		const caps = query.captures(root).filter(c => c.node.startIndex >= fnStart && c.node.endIndex <= fnEnd && !c.name.startsWith('_') && !/\._/.test(c.name));
		const inBox0 = c => c.node.startIndex >= box0.start && c.node.endIndex <= box0.end;
		const defs = caps.filter(c => c.name.includes('definition'));
		const refs = caps.filter(c => c.name.includes('reference'));
		const params = defs.filter(c => inBox0(c) || c.name.includes('parameter'));
		const declared = new Set(defs.map(c => norm(c.node.text)));
		return {
			params: new Set(params.map(c => norm(c.node.text))),
			writes: new Set(defs.filter(c => !params.includes(c)).map(c => norm(c.node.text))),
			// a read of a name the function declares (a parameter or a local); globals and callees are not cords
			reads: new Set(refs.map(c => norm(c.node.text)).filter(n => declared.has(n))),
			captureNames: [...new Set(query.captures(root).map(c => c.name))],
		};
	});
	const cmp = k => {
		const only = (a, b) => [...a].filter(x => !b.has(x));
		return `${k}: same ${[...reader[k]].filter(x => q[k].has(x)).length}, reader only [${only(reader[k], q[k])}], query only [${only(q[k], reader[k])}]`;
	};
	console.log(`== ${lang}  capture names: ${q.captureNames.join(' ')}`);
	['params', 'writes', 'reads'].forEach(k => console.log('  ' + cmp(k)));
}
