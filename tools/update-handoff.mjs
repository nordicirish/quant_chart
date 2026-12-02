#!/usr/bin/env node
// Refreshes the machine-derived block of HANDOFF.md between the AUTO markers. Everything outside the
// markers (milestone, decisions, patches, next steps) is hand-written and left untouched.
//   node tools/update-handoff.mjs           refresh (creates HANDOFF.md from the skill template if missing)
//   node tools/update-handoff.mjs --quiet   no output (used by the Stop hook)
// Runs automatically: Claude Code Stop hook, Antigravity Stop hook, and after tools/finish-branch.mjs.
// Only reads git metadata, package.json, tools/patches/ and .agents/state/last-gate.json: never data/,
// never secrets. Never fails the caller: any error leaves HANDOFF.md as it was and exits 0.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'HANDOFF.md');
const TEMPLATE = path.join(ROOT, '.claude', 'skills', 'handover', 'HANDOFF.template.md');
const BEGIN = '<!-- AUTO:BEGIN — refreshed by tools/update-handoff.mjs; edit outside this block -->';
const END = '<!-- AUTO:END -->';
const quiet = process.argv.includes('--quiet');

const git = (...a) => {
  const r = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8', timeout: 5000 });
  return r.status === 0 ? r.stdout.trimEnd() : ''; // keep leading spaces: porcelain status lines start with one
};

function buildBlock(now = new Date()) {
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD') || 'unknown';
  const head = git('log', '-1', '--format=%h %s') || 'no commits';
  const upstream = git('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}');
  let sync = 'no upstream';
  if (upstream) {
    const [behind, ahead] = git('rev-list', '--left-right', '--count', `${upstream}...HEAD`).split(/\s+/).map(Number);
    sync = !ahead && !behind ? `in sync with ${upstream}` : `${ahead ? `${ahead} ahead` : ''}${ahead && behind ? ', ' : ''}${behind ? `${behind} behind` : ''} ${upstream}`;
  }
  const status = git('status', '--porcelain').split('\n').filter(Boolean);
  const tree = status.length ? `${status.length} changed: ${status.slice(0, 8).map((l) => l.slice(3)).join(', ')}${status.length > 8 ? ', …' : ''}` : 'clean';
  let version = '?';
  try { version = JSON.parse(fs.readFileSync(path.join(ROOT, 'quant-terminal', 'package.json'), 'utf8')).version; } catch { /* not installed */ }
  const baseTag = git('describe', '--tags', '--abbrev=0', '--match', 'upstream-v*') || 'none';
  let patches = [];
  try { patches = fs.readdirSync(path.join(ROOT, 'tools', 'patches')).filter((f) => f.endsWith('.mjs')); } catch { /* none */ }
  const branches = git('branch', '--format=%(refname:short)').split('\n').filter((b) => b && b !== 'main');
  const recent = git('log', '-5', '--format=%h %s', 'main').split('\n').filter(Boolean);

  let gate = 'not run yet';
  try {
    const g = JSON.parse(fs.readFileSync(path.join(ROOT, '.agents', 'state', 'last-gate.json'), 'utf8'));
    // Fresh when the gated files equal HEAD's files (true right after finish-branch's merge commit).
    const headTree = git('rev-parse', 'HEAD^{tree}');
    const same = g.tree && g.tree !== 'dirty' ? g.tree === headTree : g.head === git('rev-parse', '--short', 'HEAD');
    const stale = same && !(g.tree === 'dirty') ? '' : g.tree === 'dirty' ? ' — run included uncommitted changes' : ' — code changed since, rerun';
    gate = `${g.passed ? 'PASS' : 'FAIL'} on ${g.branch}@${g.head} at ${g.time.slice(0, 16).replace('T', ' ')}Z${stale}`
      + `\n  - ${g.checks.map((c) => `${c.name} ${c.status}`).join(' · ')}`
      + (g.tests?.length ? `\n  - ${g.tests.join(' · ')}` : '');
  } catch { /* no gate run recorded */ }

  return [
    BEGIN,
    `**Refreshed:** ${now.toISOString().slice(0, 16).replace('T', ' ')}Z · **Branch:** \`${branch}\` · **HEAD:** ${head}`,
    `**Remote:** ${sync} · **Working tree:** ${tree}`,
    `**Quant Terminal:** v${version} · base tag \`${baseTag}\` · **Local patches:** ${patches.length ? patches.map((p) => `\`${p}\``).join(', ') : 'none'}`,
    `**Open branches:** ${branches.length ? branches.map((b) => `\`${b}\``).join(', ') : 'none (only main)'}`,
    `**Last stage gate:** ${gate}`,
    `**Recent on main:**`,
    ...recent.map((l) => `- ${l}`),
    END,
  ].join('\n');
}

try {
  if (!fs.existsSync(path.join(ROOT, '.git'))) process.exit(0);
  let doc = fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : fs.existsSync(TEMPLATE) ? fs.readFileSync(TEMPLATE, 'utf8') : '# HANDOFF\n';
  const block = buildBlock();
  const re = /<!-- AUTO:BEGIN[^>]*-->[\s\S]*?<!-- AUTO:END -->/;
  if (re.test(doc)) doc = doc.replace(re, block);
  else {
    // Insert after the first quote line (the template's notice) or the title.
    const lines = doc.split('\n');
    const at = Math.max(lines.findIndex((l) => l.startsWith('> ')), 0) + 1;
    lines.splice(at, 0, '', block);
    doc = lines.join('\n');
  }
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, doc);
  fs.renameSync(tmp, FILE);
  if (!quiet) console.log('HANDOFF.md auto block refreshed.');
} catch (e) {
  if (!quiet) console.error(`HANDOFF.md not refreshed: ${e.message}`);
}
process.exit(0);
