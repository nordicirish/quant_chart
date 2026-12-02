# Protocol 03: Security & Runtime Execution Policy

**Status:** Enforced · **Adapted from:** `gemini_cli_subagent_system` Protocol 03

## 1. Execution gate
1. Never execute downloaded code (`server.js`, `scripts/*`, `start.*`, `custom/*`) before: checksum verified, archive listed (no `..`, absolute paths, or binaries), static audit complete (`node tools/audit-security.mjs <dir>` + manual review of anything new), and explicit Owner approval.
2. Never pipe remote downloads into a shell or extractor. Download to a temp file first.
3. No `sudo`/admin elevation, no `npm install`, no global installs. Installing Node.js itself requires Owner approval.
4. Never alter Claude Code / Antigravity permission settings to get past a block; report it and hand the Owner the command.

## 2. Runtime boundaries (the app)
1. **Loopback:** server binds `127.0.0.1`. Setting `HOST=0.0.0.0` exposes the terminal (and its custom-JS endpoint) to the LAN — Owner decision only, never a default.
2. **Write gate:** every non-GET route requires the `x-qt: 1` header, an allowed Host, and a same-origin `Origin`. Never weaken `allowed()`.
3. **Custom code:** `POST /api/custom` writes JS that the server `import()`s and runs. It is local-only by the gate above; review any custom file of unknown origin before placing it in `custom/`.
4. **Path confinement:** file access stays inside `quant-terminal/`. The single reviewed exception is `lib/ptq.js` reading `~/.ptq/license.json` (lease sent only to local PTQ at `127.0.0.1:8787`).

## 3. Secrets
1. Never read, print, log, or pass to subagents: `.env*`, `quant-terminal/data/feeds.json`, `~/.ptq/license.json`, SSH keys, browser profiles, wallets, broker logins.
2. The guard hook (`tools/hook-pre-tool-guard.mjs`) denies agent reads/writes of these paths; this is defence in depth, not permission to try.
