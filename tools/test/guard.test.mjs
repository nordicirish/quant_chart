// node --test tools/test/  — guard hook regression tests (node:test only).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWrite, checkRead, checkShell, evaluate } from '../hook-pre-tool-guard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const win = (...p) => path.win32.join(ROOT, ...p);
const posix = (...p) => [ROOT.replace(/\\/g, '/'), ...p].join('/');

test('protected data is denied with both separators', () => {
  assert.equal(checkWrite(win('quant-terminal', 'data', 'state.json'))[0], 'deny');
  assert.equal(checkWrite(posix('quant-terminal', 'data', 'state.json'))[0], 'deny');
  assert.equal(checkWrite(win('quant-terminal', 'data', 'feeds.json'))[0], 'deny');
  assert.equal(checkWrite(posix('quant-terminal', 'public', 'vendor', 'x.js'))[0], 'deny');
});

test('upstream source asks, custom/ and governance allowed', () => {
  assert.equal(checkWrite(win('quant-terminal', 'server.js'))[0], 'ask');
  assert.equal(checkWrite(posix('quant-terminal', 'lib', 'providers.js'))[0], 'ask');
  assert.equal(checkWrite(win('quant-terminal', 'custom', 'mine.js'))[0], 'allow');
  assert.equal(checkWrite(posix('AGENTS.md'))[0], 'allow');
  assert.equal(checkWrite('quant-terminal/server.js', ROOT.toUpperCase())[0], 'ask');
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
});

test('runtime contracts', () => {
  const claude = evaluate(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: win('quant-terminal', 'data', 'a.json') } }));
  assert.equal(claude.hookSpecificOutput.permissionDecision, 'deny');
  assert.deepEqual(evaluate(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } })), {});
  const agy = evaluate(JSON.stringify({ toolCall: { name: 'write_file', args: { Path: posix('.agents', 'agents', 'x', 'agent.md') } } }));
  assert.equal(agy.decision, 'deny');
  assert.deepEqual(evaluate('not json'), {});
});
