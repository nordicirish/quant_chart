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
  assert.equal(checkShell('Remove-Item -Recurse quant-terminal\\data')[0], 'deny');
  assert.equal(checkShell('cat .env')[0], 'deny');
  assert.equal(checkShell('git commit -m "npm install sudo"')[0], 'allow');
  assert.equal(checkShell('node scripts/check.js')[0], 'allow');
  assert.equal(checkShell('npm run test')[0], 'allow');
});

test('local git is unrestricted', () => {
  for (const c of [
    'git init', 'git add -A', 'git commit -m "x"', 'git commit --amend --no-edit',
    'git switch main', 'git switch -c experiment/x', 'git checkout -B feat/x', 'git branch -D feat/x',
    'git merge --no-ff feat/x', 'git rebase main', 'git reset --hard HEAD~1', 'git clean -fd',
    'git stash', 'git tag v1', 'git cherry-pick abc123', 'git pull --ff-only', 'git fetch --prune',
    'Set-Location c:\\repo; git switch -c feat/x && git commit -qm wip',
    'node tools/finish-branch.mjs --no-push', 'node tools/finish-branch.mjs --check',
    'gh pr list', 'gh pr view 1', 'gh api repos/o/r', 'gh repo view',
  ]) assert.equal(checkShell(c)[0], 'allow', c);
});

test('publishing to GitHub asks; force-push denied', () => {
  for (const c of [
    'git push', 'git push -u origin feat/x', 'git push origin --delete feat/x', 'git push --tags',
    'git switch -c feat/x; git push origin main', 'git -C repo push',
    'node tools/finish-branch.mjs', 'node tools\\finish-branch.mjs feat/x',
    'gh pr create --fill', 'gh pr merge 1 --merge', 'gh repo create x --public', 'gh release create v1',
    'gh api -X PATCH repos/o/r -F delete_branch_on_merge=true', 'gh api repos/o/r --method DELETE',
  ]) assert.equal(checkShell(c)[0], 'ask', c);
  for (const c of [
    'git push --force origin main', 'git push -f', 'git push origin main --force-with-lease',
    'git push -uf origin main', 'git push origin +main',
  ]) assert.equal(checkShell(c)[0], 'deny', c);
  // A -f in a later, unrelated command must not be read as a force-push.
  assert.equal(checkShell('git push origin main && git branch -f feat/x HEAD')[0], 'ask');
});

test('runtime contracts', () => {
  const claude = evaluate(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: win('quant-terminal', 'data', 'a.json') } }));
  assert.equal(claude.hookSpecificOutput.permissionDecision, 'deny');
  assert.deepEqual(evaluate(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } })), {});
  const agy = evaluate(JSON.stringify({ toolCall: { name: 'write_file', args: { Path: posix('.agents', 'agents', 'x', 'agent.md') } } }));
  assert.equal(agy.decision, 'deny');
  assert.deepEqual(evaluate('not json'), {});
});
