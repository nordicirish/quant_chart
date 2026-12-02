#!/usr/bin/env node
// Solo workflow: finish a feat/*, fix/* or upstream/* branch by merging it into main and deleting it.
//   node tools/finish-branch.mjs                 finish the current branch
//   node tools/finish-branch.mjs feat/my-thing   finish a named branch
//   node tools/finish-branch.mjs --no-push       merge and delete locally only
//   node tools/finish-branch.mjs --check         only report merged branches that were not deleted
//
// Steps (stops at the first failure, leaving everything as it was at that point):
//   1. branch is feat/*, fix/* or upstream/*; working tree is clean
//   2. bring main into the branch if main moved on, then node tools/stage-gate.mjs must pass on the branch
//   3. switch to main, merge --no-ff (main's tree is then exactly the gated tree), push main
//   4. delete the branch locally (git branch -d: refuses if unmerged) and on origin; prune; verify none left

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const MAIN = 'main';
const ALLOWED = /^(feat|fix|upstream)\/[\w.\-/]+$/;

function git(...a) {
  const r = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' });
  return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}
function must(label, ...a) {
  const r = git(...a);
  if (!r.ok) fail(`${label} failed: git ${a.join(' ')}\n${r.err || r.out}`);
  return r.out;
}
function fail(msg) { console.error(`\nSTOPPED: ${msg}`); process.exit(1); }
const step = (m) => console.log(`- ${m}`);
const hasRemote = () => git('remote', 'get-url', 'origin').ok;

// Merged-but-not-deleted branches, local and remote (excluding main).
function leftovers() {
  if (hasRemote()) git('fetch', '--prune', '--quiet', 'origin');
  // A new branch with no commits yet points at main's tip and looks "merged"; finished branches are merged
  // with --no-ff, so they never sit exactly on main's tip. Skip those and the branch you're on.
  const mainTip = git('rev-parse', MAIN).out;
  const current = git('rev-parse', '--abbrev-ref', 'HEAD').out;
  const list = (...a) => git('branch', ...a, '--merged', MAIN, '--format=%(refname:short) %(objectname)').out
    .split('\n').filter(Boolean).map((l) => l.split(' ')).filter(([, sha]) => sha !== mainTip).map(([b]) => b);
  const local = list().filter((b) => b !== MAIN && b !== current);
  const remote = hasRemote() ? list('-r').filter((b) => !/^origin(\/HEAD|\/main)?$/.test(b) && b !== `origin/${current}`) : [];
  return { local, remote };
}

if (flag('--check')) {
  const { local, remote } = leftovers();
  if (!local.length && !remote.length) { console.log('Branch hygiene: PASS (no merged branches left)'); process.exit(0); }
  console.log(`Branch hygiene: WARN, merged but not deleted:\n${[...local.map((b) => `  local   ${b}`), ...remote.map((b) => `  remote  ${b}`)].join('\n')}\nDelete with: git branch -d <name>; git push origin --delete <name>`);
  process.exit(1);
}

const branch = args.find((a) => !a.startsWith('--')) || must('read branch', 'rev-parse', '--abbrev-ref', 'HEAD');
if (branch === MAIN || branch === 'HEAD') fail(`run this from (or name) a feature branch, not '${branch}'.`);
if (!ALLOWED.test(branch)) fail(`'${branch}' is not a feat/*, fix/* or upstream/* branch.`);
if (!git('rev-parse', '--verify', '--quiet', `refs/heads/${branch}`).ok) fail(`no local branch '${branch}'.`);
if (must('status', 'status', '--porcelain')) fail('working tree has uncommitted changes; commit or stash them first.');

console.log(`Finishing ${branch} -> ${MAIN}`);
must('switch to branch', 'switch', '--quiet', branch);
if (hasRemote()) {
  must('fetch', 'fetch', '--quiet', 'origin', MAIN);
  if (git('rev-parse', '--verify', '--quiet', `origin/${MAIN}`).ok && git('merge-base', '--is-ancestor', `origin/${MAIN}`, MAIN).ok === false)
    fail(`local ${MAIN} is behind origin/${MAIN}; run: git switch ${MAIN}; git pull --ff-only`);
}
if (!git('merge-base', '--is-ancestor', MAIN, branch).ok) {
  step(`${MAIN} moved on: merging it into ${branch} first`);
  must(`merge ${MAIN} into ${branch}`, 'merge', '--no-edit', MAIN);
}

step('stage gate on the branch');
const gate = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'stage-gate.mjs')], { cwd: ROOT, encoding: 'utf8' });
console.log((gate.stdout || '').trim().split('\n').slice(-1)[0]);
if (gate.status !== 0) fail(`stage gate failed on ${branch}; nothing was merged.\n${(gate.stdout || '').trim().split('\n').slice(-25).join('\n')}`);

must('switch to main', 'switch', '--quiet', MAIN);
must('merge', 'merge', '--no-ff', '--no-edit', '-m', `Merge branch '${branch}'`, branch);
step(`merged into ${MAIN} at ${must('head', 'rev-parse', '--short', 'HEAD')}`);

const push = hasRemote() && !flag('--no-push');
if (push) { must('push main', 'push', '--quiet', 'origin', MAIN); step(`pushed ${MAIN}`); }

must('delete local branch', 'branch', '-d', branch);
step(`deleted local ${branch}`);
if (push && git('ls-remote', '--exit-code', '--heads', 'origin', branch).ok) {
  must('delete remote branch', 'push', '--quiet', 'origin', '--delete', branch);
  step(`deleted origin/${branch}`);
}

spawnSync(process.execPath, [path.join(ROOT, 'tools', 'update-handoff.mjs'), '--quiet'], { cwd: ROOT, stdio: 'ignore', timeout: 15000 });
step('refreshed HANDOFF.md');

const { local, remote } = leftovers();
if (local.length || remote.length) fail(`merged branches still present: ${[...local, ...remote].join(', ')}`);
console.log(`Done. ${MAIN} is up to date${push ? ' on GitHub' : ''} and no merged branches remain.`);
