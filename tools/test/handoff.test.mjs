// node --test tools/test/  — Stop-hook narrative-sync decisions for Claude Code and Antigravity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stopDecision, DEDUPE_MS } from '../update-handoff.mjs';

const behind = { synced: 'aaaaaaa', since: ['bbbbbbb Merge branch feat/x'] };
const current = { synced: 'bbbbbbb', since: [] };
const memMarker = () => {
  let v = null;
  return { read: () => v, write: (x) => { v = x; }, clear: () => { v = null; }, get value() { return v; } };
};

test('Claude Code: blocks once when behind, quiet otherwise', () => {
  const p = { hook_event_name: 'Stop', stop_hook_active: false };
  const d = stopDecision(p, behind);
  assert.equal(d.decision, 'block');
  assert.match(d.reason, /--mark-synced/);
  assert.match(d.reason, /1 new commit/);
  assert.equal(stopDecision(p, current), null);
  assert.equal(stopDecision({ ...p, stop_hook_active: true }, behind), null);
});

test('Antigravity: continues when behind, allows when current', () => {
  const m = memMarker();
  const d = stopDecision({ conversationId: 'c1' }, behind, m, 1000);
  assert.equal(d.decision, 'continue');
  assert.match(d.reason, /HANDOFF\.md narrative is behind main/);
  assert.ok(m.value, 'dedupe marker written');
  assert.deepEqual(stopDecision({ conversationId: 'c1' }, current, m, 2000), { decision: 'allow' });
  assert.equal(m.value, null, 'marker cleared once synced');
});

test('Antigravity loop guards', () => {
  for (const p of [
    { continuationActive: true },
    { executionNum: 1 },
    { executionNum: '2' },
    { terminationReason: 'USER_CANCELED' },
    { terminationReason: 'ERROR' },
    { terminationReason: 'MAX_INVOCATIONS' },
    { terminationReason: 'MAX_FORCED_INVOCATIONS' },
  ]) assert.deepEqual(stopDecision(p, behind, memMarker()), { decision: 'allow' }, JSON.stringify(p));
});

test('Antigravity dedupe: an ignored request is not repeated within the window', () => {
  const m = memMarker();
  assert.equal(stopDecision({ conversationId: 'c1' }, behind, m, 0).decision, 'continue');
  assert.deepEqual(stopDecision({ conversationId: 'c1' }, behind, m, DEDUPE_MS - 1), { decision: 'allow' });
  assert.equal(stopDecision({ conversationId: 'c1' }, behind, m, DEDUPE_MS + 5).decision, 'continue', 'asks again later');
  assert.equal(stopDecision({ conversationId: 'c2' }, behind, m, DEDUPE_MS + 6).decision, 'continue', 'other conversation');
});

test('malformed payloads never throw', () => {
  assert.deepEqual(stopDecision({}, current), { decision: 'allow' });
  assert.equal(stopDecision({}, behind).decision, 'continue');
  assert.deepEqual(stopDecision({}, { synced: 'x', since: undefined }), { decision: 'allow' });
});
