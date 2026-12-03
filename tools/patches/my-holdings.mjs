#!/usr/bin/env node
// Local patch to upstream Quant Terminal, approved by the Owner on 2026-12-03. Re-apply after every update.
// Order: 4
// Summary: shows the GEM dashboard's holdings above the watchlist, with break-even and stop lines on charts. Apply after the linked-symbol patch.
// Hooks in two files of our own, which an upstream merge keeps: lib/holdings.js and public/js/holdings.js.
//   node tools/patches/my-holdings.mjs [quant-terminal dir]
// Every replacement must match exactly once, so a changed upstream fails loudly instead of half-applying.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'quant-terminal'));
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
if (read('server.js').includes('lib/holdings.js')) { console.log('Already applied: server.js loads lib/holdings.js.'); process.exit(0); }

const edits = {
  'server.js': [
    ['import * as info from "./lib/market-info.js";\n', 'import * as info from "./lib/market-info.js";\nimport { holdings } from "./lib/holdings.js";\n'],
    ['    if (p === "/api/calendar")\n', '    if (p === "/api/holdings") return send(res, 200, await holdings());\n    if (p === "/api/calendar")\n'],
  ],
  'public/js/app.js': [
    ['import { initPanels } from "./panels.js";\n', 'import { initPanels } from "./panels.js";\nimport { Holdings } from "./holdings.js";\n'],
    ['    this.panels = initPanels(this);\n', '    this.panels = initPanels(this);\n    this.holdings = new Holdings(this);\n    this.holdings.start();\n'],
  ],
  'public/js/chart.js': [
    ['    this.main.setData(this.shown.map((b) => this.pointFor(b)));\n', '    this.main.setData(this.shown.map((b) => this.pointFor(b)));\n    this.app.holdings?.drawLines(this);\n'],
  ],
  'public/js/panels.js': [
    ['<div class="wl-head"><select class="in" id="wlSel">', '<div id="holdRows"></div><div class="wl-head"><select class="in" id="wlSel">'],
    ['    const box = $("#wlRows");\n    if (!box) return;\n', '    const box = $("#wlRows");\n    if (!box) return;\n    app.holdings?.drawList($("#holdRows"));\n'],
    ['[...new Set([...shown, ...paperSymbols()])]', '[...new Set([...shown, ...paperSymbols(), ...(app.holdings?.symbols() || [])])]'],
  ],
};
const out = {};
for (const [file, pairs] of Object.entries(edits)) {
  let s = read(file);
  for (const [from, to] of pairs) {
    const n = s.split(from).length - 1;
    if (n !== 1) { console.error(`${file}: expected 1 match, found ${n} for: ${from.slice(0, 70)}`); process.exit(1); }
    s = s.replace(from, () => to);
  }
  out[file] = s;
}
for (const [file, s] of Object.entries(out)) fs.writeFileSync(path.join(dir, file), s);
console.log(`Added My holdings (${Object.keys(out).join(', ')})`);
