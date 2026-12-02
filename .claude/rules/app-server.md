---
paths:
  - "quant-terminal/server.js"
  - "quant-terminal/lib/**"
  - "quant-terminal/scripts/**"
---

# Server & Data-Layer Invariants

- Upstream code: edits need an Owner-approved diff first; keep patches minimal and log them in `HANDOFF.md` so they can be re-applied after a Quant Terminal update.
- `HOST` defaults to `127.0.0.1`. Keep `allowed()` intact: Host allowlist, `x-qt: 1` header and same-origin `Origin` on every non-GET route.
- New routes: GET for reads; any write route sits behind `allowed()` and never accepts file paths from the client (use `slug()` / `cleanName()` / `path.basename()`).
- Persistence only through `lib/store.js` `read`/`write` (atomic temp + rename). Never write `data/` directly.
- Outbound requests: GETs to reviewed market-data hosts only (baseline in `tools/audit-security.mjs`). A new host is an Owner decision: add it to the baseline in the same change.
- Keyed feeds (`lib/feeds.js`): keys from `data/feeds.json` go only to their own provider in a header; never log them.
- `lib/ptq.js` may only read or make PTQ do less; never add arm/order routes (Protocol 06).
- Run scripts as `node scripts/<name>.js`, never `npm run`.
- Routes: `lib/providers.js`/`feeds.js`/`market-info.js` → `providers`, `feeds`, `market-info` suites + `--live`; `server.js`, `alerts.js`, `store.js` → `server` suite + `--live`.
