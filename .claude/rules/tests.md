---
paths:
  - "quant-terminal/test/**"
  - "tools/test/**"
---

# Test Suite Invariants

- `node:test` + `node:assert/strict` only; never add Jest/Mocha/Vitest or any package.
- Offline suites read `quant-terminal/test/fixtures/` and never touch the network; live checks belong in `test/live.test.js`, `scripts/doctor.js`, `scripts/smoke.js`.
- App tests live in `quant-terminal/test/` (edit on `feat/*` / `fix/*` branches); governance tests live in `tools/test/`.
- Never delete, skip, or weaken a failing assertion to make a gate pass; fix the code or report the failure.
- Never open `test/fixtures/*.json` whole (100 KB+); read the keys you need.
- Governance edits (`AGENTS.md`, `.claude/`, `.agents/`, `tools/`) route `tools/test/*` and `node tools/sync-agents.mjs --check`.
