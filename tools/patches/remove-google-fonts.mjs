#!/usr/bin/env node
// Local patch to upstream Quant Terminal, approved by the Owner on 2026-12-02. Re-apply after every update.
// Order: 2
// Summary: removes the unused Google Fonts stylesheet (no third-party request on page load). Apply after the marketing patch.
// Removes the Google Fonts stylesheet from public/index.html. After remove-marketing-and-extended-hours.mjs
// no CSS uses those fonts (they styled the removed banner/PTQ panels), so this only stops a request to
// Google that revealed the viewer's IP on every page load.
//   node tools/patches/remove-google-fonts.mjs [quant-terminal dir]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'quant-terminal'));
const file = path.join(dir, 'public', 'index.html');
const s = fs.readFileSync(file, 'utf8');
const re = /\n[ \t]*<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/[^"]*" \/>/g;
const n = (s.match(re) || []).length;
if (n === 0) {
  if (/fonts\.(googleapis|gstatic)\.com/.test(s)) { console.error('Google Fonts reference found in an unexpected form; edit by hand.'); process.exit(1); }
  console.log('Already applied: no Google Fonts link.');
  process.exit(0);
}
if (n !== 1) { console.error(`Expected 1 Google Fonts link, found ${n}; edit by hand.`); process.exit(1); }
fs.writeFileSync(file, s.replace(re, ''));
console.log('Removed Google Fonts link from public/index.html');
