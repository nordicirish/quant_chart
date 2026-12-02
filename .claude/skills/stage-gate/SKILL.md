---
name: stage-gate
description: Runs the mandatory pre-verdict verification gate (protected-asset invariance, security audit, manifest parity, offline app and governance tests) via node tools/stage-gate.mjs. Use before any stage completion report, acceptance verdict, or Owner commit commands.
---

# Stage-Gate Verification (`/stage-gate`)

Run before any stage completion report or Reviewer acceptance verdict. Run it once, after all edits are finished.

## Runner (repo root)
```powershell
node tools/stage-gate.mjs
```
Add `--live` when providers, feeds, or the server changed (runs `scripts/doctor.js` + `scripts/smoke.js` against real public feeds). Add `--json` for machine-readable output.

`tools/stage-gate.mjs` enforces:
1. **Protected assets:** SHA-256 snapshot of `quant-terminal/public/vendor/` matches `tools/baseline.json`; reports (never reads contents of) `data/` changes since the last baseline.
2. **Security audit:** `node tools/audit-security.mjs` has no FAIL.
3. **Manifest parity:** `node tools/sync-agents.mjs --check` and `AGENTS.md` < 200 lines.
4. **Tests:** every offline suite in `quant-terminal/test/` (not `live.test.js`), each `custom/*.js` imports with a valid default export, and `tools/test/*`.

`node tools/stage-gate.mjs --rebaseline` records the vendor hashes after an Owner-approved app update.

## Report (chat only, ≤ 30 lines)
1. Branch/HEAD (or "no git")
2. Protected assets: `PASS` / `FAIL` (exact files)
3. Security audit: PASS/WARN/FAIL per check
4. Manifest parity: `PASS` / `FAIL`
5. Tests: commands, pass/fail counts, exit codes (failing output trimmed)
6. Verdict: `ACCEPTED`, `ACCEPTED WITH LIMITATIONS`, or `REMEDIATION REQUIRED`
7. Git: the commit(s) made on the branch, and whether it is ready for `node tools/finish-branch.mjs` (the push needs Owner approval)
