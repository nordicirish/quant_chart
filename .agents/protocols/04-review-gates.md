# Protocol 04: Independent Review & Verification Gates

**Status:** Enforced · **Adapted from:** `gemini_cli_subagent_system` Protocol 04

```
Gate 1 Implementation ─► Gate 2 Automated tests ─► Gate 3 Independent review ─► Gate 4 Owner acceptance
```

1. **Gate 1 — Implementation:** changes only within the approved scope; app source edited on a `feat/*` / `fix/*` branch, merged to `main` with `node tools/finish-branch.mjs` (gate, merge, push, delete branch).
2. **Gate 2 — Automated verification:** `node tools/stage-gate.mjs` exits 0 (offline app tests, governance tests, security audit, manifest parity, protected-asset check). Add `--live` when a change touches data providers or the server (runs doctor + smoke against real feeds).
3. **Gate 3 — Independent review (recommended for non-trivial changes; solo repo, no PRs):** `independent-reviewer-subagent` (or a different high-reasoning model) audits the diff and gate output under the Two-Pass Acceptance Cap. Verdicts in chat only: `ACCEPTED`, `ACCEPTED WITH LIMITATIONS`, `REMEDIATION REQUIRED`, `INCOMPLETE`, `BLOCKED`.
4. **Gate 4 — Owner acceptance:** agents may commit and merge locally; only the Owner approves pushes to GitHub and app updates, and authorises the next stage.

## Fail-closed rejection
A task is **REJECTED** if: a required test fails or was skipped/weakened; evidence is missing or edited; the agent reviews its own work; a Critical/High security finding is open; `quant-terminal/data/` or `public/vendor/` changed; an indicator formula changed without `reference.test.js` passing and Owner sign-off; or a push to GitHub / next stage happened without authorisation.
