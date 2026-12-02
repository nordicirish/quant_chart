# Protocol 02: Development & Engineering Standards

**Status:** Enforced · **Adapted from:** `gemini_cli_subagent_system` Protocol 02

## 1. Scope
Coding standards for JavaScript in `quant-terminal/` (custom indicators and any Owner-approved upstream patch) and `tools/`.

## 2. Standards
1. **Runtime:** Node 18+ compatible ES modules (`"type": "module"`). Node built-ins only (`node:fs`, `node:path`, `node:http`, `node:test`, …). No new packages, no build step, no transpilers.
2. **Match upstream style:** follow the surrounding file's conventions (quotes, naming, comment voice). Keep patches minimal so future upstream updates merge cleanly; record every upstream patch in `HANDOFF.md` so it can be re-applied after an update.
3. **Error handling:** no silent `catch {}` on unexpected errors in new code; intentional fall-through catches carry a short comment (as upstream does).
4. **Atomic persistence:** state goes through `lib/store.js` `write()`; never `writeFileSync` directly into `data/`.
5. **Custom indicators** (`custom/*.js`): `export default { name, overlay, inputs, outputs, calc(bars, p, ta) }`, pure functions of `bars` — no I/O, no `fetch`, no timers, no globals. See `quant-terminal/docs/custom-indicators.md`.
6. **No look-ahead:** indicator and strategy code at bar `i` reads only bars `0..i`.
7. **Frontend:** vanilla JS; scripts load from `'self'` only (CSP). Escape user/remote text with the existing `esc()` helpers before inserting HTML.
