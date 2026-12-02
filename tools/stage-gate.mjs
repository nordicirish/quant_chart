#!/usr/bin/env node
// Pre-verdict verification gate for quant_chart (Protocol 04 Gate 2).
//   node tools/stage-gate.mjs              protected assets, security audit, manifest parity, all offline tests
//   node tools/stage-gate.mjs --live       also scripts/doctor.js + scripts/smoke.js (real public feeds)
//   node tools/stage-gate.mjs --json       machine-readable summary
//   node tools/stage-gate.mjs --rebaseline record vendor hashes after an Owner-approved app update
// Never reads the contents of quant-terminal/data/ (only file names, sizes and mtimes).

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'quant-terminal');
const BASELINE = path.join(ROOT, 'tools', 'baseline.json');
const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const results = [];
const add = (name, status, detail = []) => results.push({ name, status, detail: [].concat(detail) });
const appInstalled = fs.existsSync(path.join(APP, 'server.js'));

function run(label, args, { cwd = ROOT, minutes = 5 } = {}) {
  const r = spawnSync(process.execPath, args, { cwd, encoding: 'utf8', timeout: minutes * 60000, env: { ...process.env, NODE_NO_WARNINGS: '1', QT_NO_OPEN: '1' } });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  return { label, code: r.error?.code === 'ETIMEDOUT' ? 'TIMEOUT' : r.status, out };
}
const tail = (s, n = 20) => s.trim().split(/\r?\n/).slice(-n);

function hashDir(dir) {
  const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isFile()) out[f] = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  }
  return out;
}

// 1. Protected assets
if (appInstalled) {
  const vendor = hashDir(path.join(APP, 'public', 'vendor'));
  const pkg = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8'));
  if (has('--rebaseline') || !fs.existsSync(BASELINE)) {
    fs.writeFileSync(BASELINE, JSON.stringify({ recorded: new Date().toISOString(), appVersion: pkg.version, vendor }, null, 2) + '\n');
    add('Protected assets', 'PASS', `baseline recorded for Quant Terminal v${pkg.version} (${Object.keys(vendor).length} vendor files)`);
  } else {
    const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
    const diff = [...new Set([...Object.keys(base.vendor || {}), ...Object.keys(vendor)])].filter((f) => base.vendor?.[f] !== vendor[f]);
    add('Protected assets', diff.length ? 'FAIL' : 'PASS', diff.length ? diff.map((f) => `public/vendor/${f} changed since baseline (v${base.appVersion})`) : `public/vendor matches baseline (v${base.appVersion}); data/ not inspected`);
  }
} else add('Protected assets', 'SKIP', 'quant-terminal/ not installed');

// 2. Security audit
if (appInstalled) {
  const r = run('audit', [path.join(ROOT, 'tools', 'audit-security.mjs'), APP, '--json']);
  let rep = [];
  try { rep = JSON.parse(r.out).report; } catch { /* reported below */ }
  const worst = rep.some((x) => x.status === 'FAIL') || r.code !== 0 ? 'FAIL' : rep.some((x) => x.status === 'WARN') ? 'WARN' : 'PASS';
  add('Security audit', worst, rep.length ? rep.map((x) => `${x.status} ${x.name}`) : tail(r.out));
} else add('Security audit', 'SKIP', 'quant-terminal/ not installed');

// 3. Manifest parity + directive size
{
  const r = run('sync', [path.join(ROOT, 'tools', 'sync-agents.mjs'), '--check']);
  const lines = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8').split('\n').length;
  const ok = r.code === 0 && lines < 200;
  add('Manifest parity', ok ? 'PASS' : 'FAIL', [...tail(r.out, 8), `AGENTS.md ${lines} lines (limit 200)`]);
}

// 3b. Branch hygiene: merged branches must have been deleted (WARN, never blocks).
if (fs.existsSync(path.join(ROOT, '.git'))) {
  const r = run('branch hygiene', [path.join(ROOT, 'tools', 'finish-branch.mjs'), '--check'], { minutes: 1 });
  add('Branch hygiene', r.code === 0 ? 'PASS' : 'WARN', tail(r.out, 8));
}

// 4. Tests
{
  const govTests = fs.readdirSync(path.join(ROOT, 'tools', 'test')).filter((f) => f.endsWith('.test.mjs')).map((f) => path.join(ROOT, 'tools', 'test', f));
  const g = run('governance tests', ['--test', ...govTests]);
  add('Governance tests', g.code === 0 ? 'PASS' : 'FAIL', tail(g.out, g.code === 0 ? 10 : 20).filter((l) => /^ℹ (tests|pass|fail)|✖/.test(l) || g.code !== 0));
}
if (appInstalled) {
  const tests = fs.readdirSync(path.join(APP, 'test')).filter((f) => f.endsWith('.test.js') && f !== 'live.test.js').map((f) => path.join('test', f));
  const [maj, min] = process.versions.node.split('.').map(Number);
  const guard = maj >= 22 || (maj === 20 && min >= 14) ? ['--test-timeout=120000', '--test-force-exit'] : [];
  const r = run('app tests', ['--test', ...guard, ...tests], { cwd: APP, minutes: 15 });
  add('App offline tests', r.code === 0 ? 'PASS' : 'FAIL', tail(r.out, r.code === 0 ? 8 : 20).filter((l) => r.code !== 0 || /^ℹ (tests|pass|fail|skipped)/.test(l)));

  const customDir = path.join(APP, 'custom');
  const customs = fs.existsSync(customDir) ? fs.readdirSync(customDir).filter((f) => f.endsWith('.js')) : [];
  if (customs.length) {
    const probe = `const fs=await import('node:fs');let bad=[];for(const f of ${JSON.stringify(customs)}){try{const m=(await import(${JSON.stringify(pathToFileURL(customDir).href + '/')}+f)).default;if(!m||typeof m.calc!=='function'||!m.name)bad.push(f+': default export needs name + calc()')}catch(e){bad.push(f+': '+e.message)}}console.log(bad.length?bad.join('\\n'):'ok');process.exit(bad.length?1:0)`;
    const c = run('custom', ['--input-type=module', '-e', probe], { cwd: APP, minutes: 1 });
    add('Custom indicators', c.code === 0 ? 'PASS' : 'FAIL', c.code === 0 ? `${customs.length} file(s) load with a valid default export` : tail(c.out));
  }
  if (has('--live')) {
    for (const s of ['doctor', 'smoke']) {
      const r2 = run(s, [path.join('scripts', `${s}.js`)], { cwd: APP, minutes: 5 });
      add(`Live ${s}`, r2.code === 0 ? 'PASS' : 'FAIL', tail(r2.out, 12));
    }
  }
}

const failed = results.some((r) => r.status === 'FAIL');
const warned = results.some((r) => r.status === 'WARN');
const verdict = failed ? 'REMEDIATION REQUIRED' : warned ? 'ACCEPTED WITH LIMITATIONS (review WARNs)' : 'ACCEPTED (pending independent review)';
// Last result for tools/update-handoff.mjs (gitignored runtime state).
try {
  const g = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }).stdout?.trim() || null;
  const dir = path.join(ROOT, '.agents', 'state');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'last-gate.json'), JSON.stringify({
    time: new Date().toISOString(), branch: g('rev-parse', '--abbrev-ref', 'HEAD'), head: g('rev-parse', '--short', 'HEAD'),
    // Tree of what was tested (HEAD's tree; "dirty" if uncommitted changes were part of the run).
    tree: g('status', '--porcelain') ? 'dirty' : g('rev-parse', 'HEAD^{tree}'),
    passed: !failed, verdict, checks: results.map(({ name, status }) => ({ name, status })),
    failures: results.filter((r) => r.status === 'FAIL').map((r) => ({ name: r.name, detail: r.detail.slice(-12) })),
    tests: results.filter((r) => /tests$/.test(r.name)).map((r) => `${r.name}: ${r.detail.filter((d) => /ℹ (pass|fail) /.test(d)).map((d) => d.replace('ℹ ', '')).join(', ')}`),
  }, null, 2) + '\n');
} catch { /* state is a convenience; never fail the gate over it */ }

if (has('--json')) console.log(JSON.stringify({ results, verdict }, null, 2));
else {
  for (const r of results) { console.log(`${r.status.padEnd(4)}  ${r.name}`); for (const d of r.detail) console.log(`        ${d}`); }
  console.log(`\nGate: ${failed ? 'FAIL' : 'PASS'} — ${verdict}`);
}
process.exit(failed ? 1 : 0);
