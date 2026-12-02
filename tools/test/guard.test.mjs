// node --test tools/test/  — guard hook regression tests (node:test only).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWrite, checkRead, checkShell, evaluate, currentBranch } from '../hook-pre-tool-guard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const win = (...p) => path.win32.join(ROOT, ...p);
const posix = (...p) => [ROOT.replace(/\\/g, '/'), ...p].join('/');

test('protected data is denied with both separators', () => {
  assert.equal(checkWrite(win('quant-terminal', 'data', 'state.json'))[0], 'deny');
  assert.equal(checkWrite(posix('quant-terminal', 'data', 'state.json'))[0], 'deny');
  assert.equal(checkWrite(win('quant-terminal', 'data', 'feeds.json'))[0], 'deny');
  assert.equal(checkWrite(posix('quant-terminal', 'public', 'vendor', 'x.js'))[0], 'deny');
});

test('app source asks on main/detached, custom/ and governance allowed', () => {
  for (const branch of ['main', null, 'feature-x', 'feat']) {
    assert.equal(checkWrite(win('quant-terminal', 'server.js'), ROOT, branch)[0], 'ask', String(branch));
    assert.equal(checkWrite(posix('quant-terminal', 'lib', 'providers.js'), ROOT, branch)[0], 'ask', String(branch));
  }
  assert.equal(checkWrite('quant-terminal/server.js', ROOT.toUpperCase(), 'main')[0], 'ask');
  assert.equal(checkWrite(win('quant-terminal', 'custom', 'mine.js'), ROOT, 'main')[0], 'allow');
  assert.equal(checkWrite(posix('AGENTS.md'), ROOT, 'main')[0], 'allow');
});

test('app source allowed on feat/* and fix/* branches; protected assets still denied', () => {
  for (const branch of ['feat/new-indicator', 'fix/yahoo-snap', 'feat/ui/dark-mode']) {
    assert.equal(checkWrite(win('quant-terminal', 'server.js'), ROOT, branch)[0], 'allow', branch);
    assert.equal(checkWrite(posix('quant-terminal', 'public', 'js', 'chart.js'), ROOT, branch)[0], 'allow', branch);
    assert.equal(checkWrite(win('quant-terminal', 'data', 'state.json'), ROOT, branch)[0], 'deny', branch);
    assert.equal(checkWrite(posix('quant-terminal', 'public', 'vendor', 'x.js'), ROOT, branch)[0], 'deny', branch);
    assert.equal(checkWrite(posix('.agents', 'rules', 'x.md'), ROOT, branch)[0], 'deny', branch);
  }
});

test('currentBranch reads HEAD, including worktree gitdir files', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-'));
  try {
    fs.mkdirSync(path.join(tmp, 'repo', '.git'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'repo', '.git', 'HEAD'), 'ref: refs/heads/feat/x\n');
    assert.equal(currentBranch(path.join(tmp, 'repo')), 'feat/x');
    fs.writeFileSync(path.join(tmp, 'repo', '.git', 'HEAD'), '0123456789abcdef0123456789abcdef01234567\n');
    assert.equal(currentBranch(path.join(tmp, 'repo')), null);
    fs.mkdirSync(path.join(tmp, 'wt-meta'));
    fs.writeFileSync(path.join(tmp, 'wt-meta', 'HEAD'), 'ref: refs/heads/fix/y\n');
    fs.mkdirSync(path.join(tmp, 'wt'));
    fs.writeFileSync(path.join(tmp, 'wt', '.git'), `gitdir: ${path.join(tmp, 'wt-meta')}\n`);
    assert.equal(currentBranch(path.join(tmp, 'wt')), 'fix/y');
    assert.equal(currentBranch(path.join(tmp, 'nope')), null);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('generated mirrors and secrets denied', () => {
  assert.equal(checkWrite(posix('.agents', 'rules', 'x.md'))[0], 'deny');
  assert.equal(checkWrite(posix('.env'))[0], 'deny');
  assert.equal(checkRead('C:\\Users\\someone\\.ssh\\id_rsa')[0], 'deny');
  assert.equal(checkRead(win('quant-terminal', 'data', 'feeds.json'))[0], 'deny');
  assert.equal(checkRead(win('quant-terminal', 'server.js'))[0], 'allow');
});

test('shell rules', () => {
  assert.equal(checkShell('cd quant-terminal; npm install')[0], 'deny');
  assert.equal(checkShell('npm i lodash')[0], 'deny');
  assert.equal(checkShell('git reset --hard HEAD')[0], 'deny');
  assert.equal(checkShell('git push --force origin main')[0], 'deny');
  assert.equal(checkShell('Remove-Item -Recurse quant-terminal\\data')[0], 'deny');
  assert.equal(checkShell('cat .env')[0], 'deny');
  assert.equal(checkShell('git commit -m "npm install sudo"')[0], 'ask');
  assert.equal(checkShell('node scripts/check.js')[0], 'allow');
  assert.equal(checkShell('npm run test')[0], 'allow');
  assert.equal(checkShell('node tools/finish-branch.mjs')[0], 'ask');
  assert.equal(checkShell('node tools\\finish-branch.mjs feat/x --no-push')[0], 'ask');
  assert.equal(checkShell('node tools/finish-branch.mjs --check')[0], 'allow');
});

test('creating feat/* and fix/* branches needs no approval; everything else still checked', () => {
  for (const c of [
    'git switch -c feat/new-chart',
    'git switch --create fix/yahoo-gap main',
    'git checkout -b feat/a/b origin/main',
    'git branch fix/x',
    'Set-Location c:\\repo; git switch -c feat/x',
    'cd repo && git switch -c feat/x && git status',
  ]) assert.equal(checkShell(c)[0], 'allow', c);
  for (const c of [
    'git switch -c feat/x; git push origin main',
    'git switch -c feat/x && git commit -m "wip"',
    'git switch main',
    'git switch -c experiment/x',
    'git checkout -B feat/x',
    'git switch -C feat/x',
    'git branch -D feat/x',
    'git branch -f feat/x HEAD~3',
  ]) assert.equal(checkShell(c)[0], 'ask', c);
  assert.equal(checkShell('git switch -c feat/x; git reset --hard HEAD')[0], 'deny');
});

test('runtime contracts', () => {
  const claude = evaluate(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: win('quant-terminal', 'data', 'a.json') } }));
  assert.equal(claude.hookSpecificOutput.permissionDecision, 'deny');
  assert.deepEqual(evaluate(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } })), {});
  const agy = evaluate(JSON.stringify({ toolCall: { name: 'write_file', args: { Path: posix('.agents', 'agents', 'x', 'agent.md') } } }));
  assert.equal(agy.decision, 'deny');
  assert.deepEqual(evaluate('not json'), {});
});
