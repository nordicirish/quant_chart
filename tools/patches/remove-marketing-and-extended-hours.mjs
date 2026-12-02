#!/usr/bin/env node
// Local patch to upstream Quant Terminal, approved by the Owner on 2026-12-02. Re-apply after every update.
// Order: 1
// Summary: removes the Academy banner, part-timequant Help link and PTQ connector; shows pre/post-market bars on US intraday charts. Apply first.
//   1. Removes marketing: Academy ribbon, part-timequant Help link, PTQ (paid product) connector
//      (tab, tester box, /api/ptq routes, lib/ptq.js, public/js/ptq.js, test/ptq.test.js).
//   2. Shows pre/post-market bars on US intraday charts (Yahoo includePrePost=true + session-aware bar snapping).
//   node tools/patches/remove-marketing-and-extended-hours.mjs [quant-terminal dir]
// Every replacement must match exactly once, so a changed upstream fails loudly instead of half-applying.
// Run on a copy first if upstream changed: the script stops at the first mismatch.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'quant-terminal'));
if (!fs.existsSync(path.join(dir, 'lib', 'ptq.js'))) { console.log('Already applied (lib/ptq.js is gone): nothing to do.'); process.exit(0); }
const f = (p) => path.join(dir, p);
function edit(file, pairs) {
  let s = fs.readFileSync(f(file), 'utf8');
  for (const [from, to] of pairs) {
    const n = typeof from === 'string' ? s.split(from).length - 1 : (s.match(new RegExp(from.source, from.flags.replace('g', '') + 'g')) || []).length;
    if (n !== 1) throw new Error(`${file}: expected 1 match, found ${n} for ${String(from).slice(0, 80)}`);
    s = s.replace(from, to);
  }
  fs.writeFileSync(f(file), s);
}

// ---------- 1. Marketing: Academy ribbon, vendor Help link ----------
edit('public/index.html', [
  [/\n\s*<div id="ribbon" class="ribbon hidden">[\s\S]*?<\/button>\n\s*<\/div>/, ''],
  [/\n\s*<a\n\s*class="tb"\n\s*href="https:\/\/part-timequant\.com\/tradingview\/help"[\s\S]*?>Help<\/a\n\s*>/, ''],
  [/\n\s*<button data-tab="ptq">PTQ<\/button>/, ''],
]);
edit('public/js/app.js', [
  ['    this.showRibbon();\n', ''],
  [/\n  \/\/ The Academy ribbon: hidden for a week after it's closed\.\n  showRibbon\(\) \{[\s\S]*?\n    \};\n  \}\n/, '\n'],
]);

// ---------- 2. PTQ (paid product) connector: UI, routes, module, tests ----------
edit('public/js/panels.js', [
  ['import { mountPtqCheck, renderPtqTab } from "./ptq.js";\n', ''],
  [/\n\s*ptq: \(\) => renderPtqTab\(bottom, app\),/, ''],
  [/\n\s*<div id="tPtq"><\/div>/, ''],
  [/\n\s*mountPtqCheck\(\$\("#tPtq"\), [^\n]*\);/, ''],
]);
edit('server.js', [
  ['import * as ptq from "./lib/ptq.js";\n', ''],
  [/\n    \/\/ PTQ connector: reads and fail-safe controls only\.[\s\S]*?if \(disarmMatch && req\.method === "POST"\)[^\n]*\n/, '\n'],
]);
edit('scripts/check.js', [["'imports', 'ptq', 'quant'", "'imports', 'quant'"]]);
edit('package.json', [[' test/ptq.test.js', '']]);
for (const p of ['lib/ptq.js', 'public/js/ptq.js', 'test/ptq.test.js']) fs.rmSync(f(p));

// CSS: drop ribbon + PTQ brand blocks (keep .ptq-verdict, which quant checks use).
{
  let s = fs.readFileSync(f('public/css/app.css'), 'utf8');
  const start = s.indexOf('/* Academy ribbon');
  if (start < 0 || s.indexOf('.tabs button[data-tab="ptq"]') < start) throw new Error('css markers');
  const endMarker = '.tabs button[data-tab="ptq"] { color: #6cb8ff; font-weight: 600; }\n';
  const end = s.indexOf(endMarker) + endMarker.length;
  s = s.slice(0, start) + s.slice(end);
  // Older PTQ box styles; keep .ptq-verdict (quant checks) and the shared .tester code rule.
  const lines = s.split('\n').filter((l) => !/^(\/\* PTQ connector \*\/|\.ptq-(box|head|arm)\b)/.test(l) || /^\.ptq-box code/.test(l));
  s = lines.join('\n').replace('.ptq-box code, .ptq-arm code, .tester code {', '.tester code {');
  s = s.replace('/* gold: bonus quant features and the PTQ / Academy links */', '/* gold: bonus quant features */').replace('#tQuant, #tPtq { margin-top: 4px; }', '#tQuant { margin-top: 4px; }');
  fs.writeFileSync(f('public/css/app.css'), s);
}

// ---------- 3. Extended hours (pre/post market) on US intraday charts ----------
edit('lib/providers.js', [
  ['async function yahooCandles(symbol, tf, limit, { fresh = false } = {}) {', 'async function yahooCandles(symbol, tf, limit, { fresh = false, prePost = false } = {}) {'],
  ['&range=${range}&includePrePost=false`,', '&range=${range}&includePrePost=${prePost}`,'],
  // Snap only the forming (last) bar, on the grid of the trading period it falls in (pre / regular / post),
  // so 04:00 pre-market and 16:00 post-market hourly bars are not shifted onto the 09:30 grid.
  [`  const anchor = r.meta?.currentTradingPeriod?.regular?.start ?? 0;
  const out = [];
  (r.timestamp || []).forEach((t, i) => {
    if (q.close?.[i] == null || q.open?.[i] == null) return;
    const time = daily
      ? Math.floor((t + off) / 86400) * 86400
      : t - ((((t - anchor) % secs) + secs) % secs);`,
  `  // With extended hours, pre-market (04:00) and post-market (16:00) bars sit on their own grid: keep bars
  // already on the pre/regular/post grid, and snap the forming last bar on the grid of the period it's in.
  const periods = r.meta?.currentTradingPeriod || {};
  const anchor = periods.regular?.start ?? 0;
  const grids = [anchor, periods.pre?.start ?? anchor, periods.post?.start ?? anchor];
  const phase = (t, a) => (((t - a) % secs) + secs) % secs;
  const periodStart = (t) =>
    ["pre", "regular", "post"].map((k) => periods[k]).find((p) => p && t >= p.start && t < p.end)?.start ?? anchor;
  const last = (r.timestamp?.length ?? 0) - 1;
  const out = [];
  (r.timestamp || []).forEach((t, i) => {
    if (q.close?.[i] == null || q.open?.[i] == null) return;
    const time = daily
      ? Math.floor((t + off) / 86400) * 86400
      : i === last
        ? t - phase(t, periodStart(t))
        : grids.some((a) => phase(t, a) === 0)
          ? t
          : t - phase(t, anchor);`],
  [`            ["Yahoo", () => yahooCandles(t, tf, limit)],
            ["Nasdaq", () => nasdaqCandles(t, tf, limit)],
          ]`,
  `            ["Yahoo", () => yahooCandles(t, tf, limit, { prePost: true })],
            ["Nasdaq", () => nasdaqCandles(t, tf, limit)],
          ]`],
]);
console.log('edits applied');
