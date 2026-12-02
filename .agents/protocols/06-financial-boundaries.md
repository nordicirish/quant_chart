# Protocol 06: Protected Assets & Trading Boundaries

**Status:** Enforced · **Adapted from:** `gemini_cli_subagent_system` Protocol 06

## 1. Protected assets (read-only to engineering agents)
- `quant-terminal/data/**` — saved state (`state.json`), alerts and alert log, paper-trading account, imported CSVs, `feeds.json` (API keys), `server.log`.
- `quant-terminal/public/vendor/**` — TradingView Lightweight Charts build.
- App source is edited only on `feat/*` / `fix/*` branches and reaches `main` via `node tools/finish-branch.mjs` (see `AGENTS.md` §2–3).

Updates replace upstream files but **never** `data/`. Agents may run app scripts that write `data/` as the app intends (`scripts/setup.js`, the running server) only when the Owner requested that action.

## 2. Trading boundaries
1. **No live execution:** no code path may place, arm, modify, or cancel real-money orders, or hold exchange/broker trading keys. Paper trading stays simulated.
2. **No broker/execution connectors:** the upstream PTQ connector was removed locally (`tools/patches/`); never reintroduce it or add any route that arms strategies or sends orders.
3. **Formula invariance:** changes to indicator, backtest, or quant-check math (`public/lib/indicators.js`, `backtest.js`, `quant.js`, `series.js`) require `test/reference.test.js` + matching suites to pass and explicit Owner sign-off, with a before/after value table for a fixture bar.
4. **No silent strategy edits:** never change the Owner's saved strategies, alerts, or watchlists except through an Owner-requested app action.
5. **Research ≠ advice:** agents may explain indicators and backtest results, flag look-ahead bias and overfitting, but never present output as a trade recommendation.
