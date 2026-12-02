#!/usr/bin/env node
// Keeps HANDOFF.md current without anyone remembering to.
//
//   node tools/update-handoff.mjs               refresh the AUTO block (creates HANDOFF.md from the template if missing)
//   node tools/update-handoff.mjs --quiet       same, no output
//   node tools/update-handoff.mjs --stop-hook   Stop hook for Claude Code AND Antigravity (runtime detected from stdin):
//                                               refresh, then, if main has new commits since the narrative was last
//                                               synced, ask the agent (once) to update the narrative
//   node tools/update-handoff.mjs --mark-synced record that the narrative now reflects main's HEAD
//
// Two layers:
//   AUTO block (between the AUTO markers): everything derivable from the repo: branch, HEAD, remote sync, working tree,
//     version, base tag, local patches (+ summaries), app files changed vs upstream, open branches, last stage gate
//     (+ failure details), recent commits on main. Rewritten on every run.
//   Narrative (below the block): Active milestone, Locked decisions, Next steps. Needs judgment, so the Stop hook (Claude
//     Code: decision "block"; Antigravity: decision "continue") has the agent rewrite it whenever main has moved past the
//     NARRATIVE-SYNCED marker, then run --mark-synced.
//
// Reads git metadata, package.json, tools/patches/ and .agents/state/last-gate.json only: never data/, never secrets.
// Never fails its caller: on any error HANDOFF.md is left as it was and the exit code is 0.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'HANDOFF.md');
const TEMPLATE = path.join(ROOT, '.claude', 'skills', 'handover', 'HANDOFF.template.md');
const BEGIN = '<!-- AUTO:BEGIN — refreshed by tools/update-handoff.mjs; edit outside this block -->';
const END = '<!-- AUTO:END -->';
const AUTO_RE = /<!-- AUTO:BEGIN[^>]*-->[\s\S]*?<!-- AUTO:END -->/;
const SYNC_RE = /<!-- NARRATIVE-SYNCED: ([0-9a-f]{7,40}|none) -->/;
const args = process.argv.slice(2);
const mode = args.includes('--stop-hook') ? 'stop' : args.includes('--mark-synced') ? 'mark' : 'refresh';
const quiet = args.includes('--quiet') || mode === 'stop';

const git = (...a) => {
  const r = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8', timeout: 5000 });
  return r.status === 0 ? r.stdout.trimEnd() : ''; // keep leading spaces: porcelain status lines start with one
};
const lines = (s) => s.split('\n').filter(Boolean);

function patchList() {
  const dir = path.join(ROOT, 'tools', 'patches');
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.mjs')); } catch { return []; }
  return files
    .map((f) => {
      const src = fs.readFileSync(path.join(dir, f), 'utf8');
      const order = Number(/^\/\/ Order: (\d+)$/m.exec(src)?.[1] ?? 99);
      const summary = /^\/\/ Summary: (.+)$/m.exec(src)?.[1];
      return { order, f, text: `${order < 99 ? `${order}. ` : ''}\`${f}\`${summary ? ` — ${summary}` : ''}` };
    })
    .sort((a, b) => a.order - b.order || a.f.localeCompare(b.f))
    .map((p) => p.text);
}

function gateLines() {
  let g;
  try { g = JSON.parse(fs.readFileSync(path.join(ROOT, '.agents', 'state', 'last-gate.json'), 'utf8')); } catch { return ['not run yet']; }
  const headTree = git('rev-parse', 'HEAD^{tree}');
  const fresh = g.tree && g.tree !== 'dirty' ? g.tree === headTree : g.head === git('rev-parse', '--short', 'HEAD');
  const note = g.tree === 'dirty' ? ' — run included uncommitted changes' : fresh ? '' : ' — code changed since, rerun';
  const out = [`${g.passed ? 'PASS' : 'FAIL'} on ${g.branch}@${g.head} at ${g.time.slice(0, 16).replace('T', ' ')}Z${note}`,
    `  - ${g.checks.map((c) => `${c.name} ${c.status}`).join(' · ')}`];
  if (g.tests?.length) out.push(`  - ${g.tests.join(' · ')}`);
  for (const f of g.failures || []) out.push(`  - **${f.name} FAILED:** ${f.detail.join(' / ').slice(0, 600)}`);
  return out;
}

function buildBlock(now = new Date()) {
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD') || 'unknown';
  const head = git('log', '-1', '--format=%h %s') || 'no commits';
  const upstream = git('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}');
  let sync = 'not pushed (no upstream branch)';
  if (upstream) {
    const [behind, ahead] = git('rev-list', '--left-right', '--count', `${upstream}...HEAD`).split(/\s+/).map(Number);
    sync = !ahead && !behind ? `in sync with ${upstream}` : [ahead && `${ahead} ahead`, behind && `${behind} behind`].filter(Boolean).join(', ') + ` of ${upstream}`;
  }
  const status = lines(git('status', '--porcelain'));
  const tree = status.length ? `${status.length} changed: ${status.slice(0, 8).map((l) => l.slice(3)).join(', ')}${status.length > 8 ? ', …' : ''}` : 'clean';
  let version = '?';
  try { version = JSON.parse(fs.readFileSync(path.join(ROOT, 'quant-terminal', 'package.json'), 'utf8')).version; } catch { /* not installed */ }
  const baseTag = git('describe', '--tags', '--abbrev=0', '--match', 'upstream-v*');
  const changed = baseTag ? lines(git('diff', '--name-status', baseTag, 'HEAD', '--', 'quant-terminal')) : [];
  const changedText = changed.length
    ? changed.slice(0, 14).map((l) => { const [st, f] = l.split('\t'); return `${st === 'D' ? '−' : st === 'A' ? '+' : '~'}${f.replace(/^quant-terminal\//, '')}`; }).join(', ') + (changed.length > 14 ? `, … (${changed.length})` : '')
    : 'none';
  const branches = lines(git('branch', '--format=%(refname:short)')).filter((b) => b !== 'main');
  const recent = lines(git('log', '-6', '--first-parent', '--format=%h %s', 'main'));
  const patches = patchList();

  return [
    BEGIN,
    `**Refreshed:** ${now.toISOString().slice(0, 16).replace('T', ' ')}Z · **Branch:** \`${branch}\` · **HEAD:** ${head}`,
    `**Remote:** ${sync} · **Working tree:** ${tree}`,
    `**Quant Terminal:** v${version} · unmodified base tag \`${baseTag || 'none'}\``,
    `**App files changed vs upstream** (~ modified, + added, − deleted): ${changedText}`,
    `**Local patches** (re-apply after every upstream update, in this order):`,
    ...(patches.length ? patches.map((p) => (/^\d+\. /.test(p) ? p : `- ${p}`)) : ['- none']),
    `**Open branches:** ${branches.length ? branches.map((b) => `\`${b}\``).join(', ') : 'none (only main)'}`,
    `**Last stage gate:** ${gateLines().join('\n')}`,
    `**Recent on main:**`,
    ...recent.map((l) => `- ${l}`),
    END,
  ].join('\n');
}

function load() {
  if (fs.existsSync(FILE)) return fs.readFileSync(FILE, 'utf8');
  return fs.existsSync(TEMPLATE) ? fs.readFileSync(TEMPLATE, 'utf8') : '# HANDOFF\n';
}
function save(doc) {
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, doc);
  fs.renameSync(tmp, FILE);
}
function withBlock(doc) {
  const block = buildBlock();
  if (AUTO_RE.test(doc)) return doc.replace(AUTO_RE, block);
  const ls = doc.split('\n');
  const at = Math.max(ls.findIndex((l) => l.startsWith('> ')), 0) + 1;
  ls.splice(at, 0, '', block);
  return ls.join('\n');
}
function withSync(doc, sha) {
  const marker = `<!-- NARRATIVE-SYNCED: ${sha} -->`;
  return SYNC_RE.test(doc) ? doc.replace(SYNC_RE, marker) : doc.replace(END, `${END}\n${marker}`);
}
const readStdin = () => { try { return fs.readFileSync(0, 'utf8'); } catch { return ''; } };

// ---------- Stop-hook decision (both runtimes) ----------
// Claude Code (payload has hook_event_name): null = let it stop; {"decision":"block","reason"} = continue once.
//   Loop guard: stop_hook_active is true when the agent is already continuing because of a Stop hook.
// Antigravity (.agents/hooks.json): {"decision":"allow"} = stop; {"decision":"continue","reason"} = continue.
//   Loop guards (same as gemini_cli_subagent_system's hook_stop_verify.py): continuationActive / executionNum > 0,
//   terminal terminationReasons, and a 2-minute fingerprint file so an ignored request is not repeated.
export const ANTIGRAVITY_SKIP_TERMINATION_REASONS = new Set(['USER_CANCELED', 'ERROR', 'MAX_INVOCATIONS', 'MAX_FORCED_INVOCATIONS']);
export const DEDUPE_MS = 120_000;

export function narrativeRequest(synced, since) {
  return `HANDOFF.md narrative is behind main (${since.length} new commit(s) since ${synced}: ${since.slice(0, 6).join('; ')}). `
    + 'Update the hand-written sections of HANDOFF.md (Active milestone, Locked decisions, Next steps; keep it under 3,000 tokens, '
    + 'no secrets or data/ contents, do not touch the AUTO block), then run `node tools/update-handoff.mjs --mark-synced`. '
    + 'Then finish your reply as normal.';
}

export function stopDecision(payload, { synced, since }, marker = null, now = Date.now()) {
  const isClaude = payload && typeof payload === 'object' && 'hook_event_name' in payload;
  const allow = isClaude ? null : { decision: 'allow' };
  if (isClaude && payload.stop_hook_active) return allow;
  if (!isClaude) {
    if (payload?.continuationActive || (Number(payload?.executionNum) || 0) > 0) return allow;
    if (ANTIGRAVITY_SKIP_TERMINATION_REASONS.has(payload?.terminationReason)) return allow;
  }
  if (!since?.length) { marker?.clear(); return allow; }
  const reason = narrativeRequest(synced, since);
  if (isClaude) return { decision: 'block', reason };
  const fingerprint = `${payload?.conversationId || ''}|${synced}|${since[0]}`;
  const prev = marker?.read();
  if (prev?.fingerprint === fingerprint && now - (Number(prev.ts) || 0) < DEDUPE_MS) { marker.clear(); return allow; }
  marker?.write({ fingerprint, ts: now });
  return { decision: 'continue', reason };
}

const MARKER = path.join(ROOT, '.agents', 'state', 'handoff-stop-last.json');
const fileMarker = {
  read() { try { return JSON.parse(fs.readFileSync(MARKER, 'utf8')); } catch { return null; } },
  write(v) { try { fs.mkdirSync(path.dirname(MARKER), { recursive: true }); fs.writeFileSync(MARKER, JSON.stringify(v)); } catch { /* best effort */ } },
  clear() { try { fs.rmSync(MARKER, { force: true }); } catch { /* best effort */ } },
};

function main() {
  let payload = {};
  if (mode === 'stop') { try { payload = JSON.parse(readStdin() || '{}') || {}; } catch { payload = {}; } }
  const isClaude = 'hook_event_name' in payload;
  const emit = (d) => { if (mode === 'stop' && d) process.stdout.write(JSON.stringify(d)); };
  try {
    if (!fs.existsSync(path.join(ROOT, '.git'))) return emit(isClaude ? null : { decision: 'allow' });
    const mainHead = git('rev-parse', '--short', 'main');
    let doc = withBlock(load());

    if (mode === 'mark') {
      save(withSync(doc, mainHead || 'none'));
      fileMarker.clear();
      console.log(`Narrative marked as synced with main@${mainHead}.`);
      return;
    }
    if (!SYNC_RE.test(doc)) doc = withSync(doc, mainHead || 'none'); // first run: start tracking from here
    save(doc);

    if (mode === 'stop') {
      const synced = SYNC_RE.exec(doc)?.[1];
      const since = mainHead && synced && synced !== 'none' && synced !== mainHead
        ? lines(git('log', '--first-parent', '--format=%h %s', `${synced}..main`))
        : [];
      return emit(stopDecision(payload, { synced, since }, fileMarker));
    }
    if (!quiet) console.log('HANDOFF.md auto block refreshed.');
  } catch (e) {
    if (mode === 'stop') return emit(isClaude ? null : { decision: 'allow' });
    if (!quiet) console.error(`HANDOFF.md not refreshed: ${e.message}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
  process.exit(0);
}
