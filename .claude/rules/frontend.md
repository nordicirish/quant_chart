---
paths:
  - "quant-terminal/public/**"
---

# Frontend & Calc-Library Invariants

- Edit on a `feat/*` or `fix/*` branch (reaches `main` via `node tools/finish-branch.mjs`); on `main` the guard asks first. `public/vendor/**` is protected: never edit; replace only with a checksummed upstream release.
- Vanilla ES modules only; CSP is `script-src 'self'`, so no inline scripts, CDNs, or new remote scripts.
- Escape any user- or feed-supplied text with the existing `esc()` helper before inserting it as HTML.
- Browser `fetch` goes to the local server (`/api/...`) only; the one exception is the reviewed Binance kline WebSocket in `public/js/chart.js`.
- `public/lib/indicators.js`, `backtest.js`, `quant.js`, `series.js` are shared by server and browser: formula changes need `test/reference.test.js` + matching suites passing and Owner sign-off with a before/after table (Protocol 06).
- Never open `public/vendor/*.js` whole; search it if needed.
- Routes: `public/lib/**` → `indicators`, `reference`, `series`, `backtest`, `quant`; `public/js/**` → `drawings`, `resize`, `watchlist`, `look`.
