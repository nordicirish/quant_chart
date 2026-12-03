#!/usr/bin/env node
// Local patch to upstream Quant Terminal, approved by the Owner on 2026-12-03. Re-apply after every update.
// Order: 3
// Summary: http://localhost:3777/?symbol=US:AAPL opens that symbol on the active chart (used by the GEM dashboard's chart links).
//   node tools/patches/open-linked-symbol.mjs [quant-terminal dir]
// Every replacement must match exactly once, so a changed upstream fails loudly instead of half-applying.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'quant-terminal'));
const apiFile = path.join(dir, 'public', 'js', 'api.js');
const appFile = path.join(dir, 'public', 'js', 'app.js');
let api = fs.readFileSync(apiFile, 'utf8');
let app = fs.readFileSync(appFile, 'utf8');
if (api.includes('export function linkedSymbol')) { console.log('Already applied: linkedSymbol exists.'); process.exit(0); }

function swap(text, from, to) {
  const n = text.split(from).length - 1;
  if (n !== 1) { console.error(`Expected 1 match, found ${n} for: ${from.slice(0, 70)}`); process.exit(1); }
  return text.replace(from, () => to);
}
api = swap(api, 'export function download(', `// The symbol in a link such as http://localhost:3777/?symbol=US:AAPL, or null.
export function linkedSymbol(search) {
  const s = (new URLSearchParams(search).get("symbol") || "").trim().toUpperCase();
  return /^[A-Z0-9^][A-Z0-9:._^=-]{0,39}$/.test(s) ? s : null;
}

export function download(`);
app = swap(app, 'import { api, download, esc, ticker, exchange } from "./api.js";', 'import { api, download, esc, ticker, exchange, linkedSymbol } from "./api.js";');
app = swap(app, '    this.panels = initPanels(this);\n', `    this.panels = initPanels(this);
    const linked = linkedSymbol(location.search);
    if (linked) {
      history.replaceState(null, "", location.pathname); // a reload keeps the chart you moved on to
      this.setSymbol(linked);
    }
`);
fs.writeFileSync(apiFile, api);
fs.writeFileSync(appFile, app);
console.log('Added ?symbol= links (public/js/api.js, public/js/app.js)');
