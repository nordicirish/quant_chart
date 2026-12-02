# Protocol 05: Scope-Proportional Testing

**Status:** Enforced · **Adapted from:** `gemini_cli_subagent_system` Protocol 05

## 1. Runner
Node's built-in `node:test` only. App suites live in `quant-terminal/test/*.test.js` (offline, use `test/fixtures/`); `test/live.test.js` hits real feeds and is opt-in. Governance suites live in `tools/test/*.test.mjs`.

## 2. Routing (automated by `node tools/stage-gate.mjs`)
| Changed paths | Required suites |
|---|---|
| `public/lib/indicators.js`, `public/lib/series.js` | `indicators`, `reference`, `series` |
| `public/lib/backtest.js`, `public/lib/quant.js` | `backtest`, `quant`, `reference` |
| `lib/providers.js`, `lib/feeds.js`, `lib/market-info.js` | `providers`, `feeds`, `market-info` (+ `--live` doctor/smoke) |
| `lib/imports.js` | `imports` |
| `lib/ptq.js` | `ptq` |
| `server.js`, `lib/alerts.js`, `lib/store.js` | `server` (+ `--live` smoke) |
| `public/js/**` | `drawings`, `resize`, `watchlist`, `look` |
| `custom/**` | `server` (custom loader) + load check of each custom file |
| `AGENTS.md`, `.claude/**`, `.agents/**`, `tools/**` | `tools/test/*`, manifest parity |

With no git baseline, the stage gate runs **all** offline app suites (they take well under a minute). Milestone closeout: `node scripts/check.js` from `quant-terminal/` (offline tests + doctor + smoke).

## 3. Rules
1. Never delete, skip, or weaken a failing assertion; fix the code or report the failure verbatim (trimmed).
2. Network-dependent failures (Binance geo-block, Yahoo rate-limit) are *environmental* only when the doctor shows the fallback source working; document them, don't hide them.
3. New behaviour gets a test in the matching suite, using fixtures — no network in offline tests.
