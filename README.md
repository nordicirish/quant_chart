# quant_chart

A local install of **Quant Terminal** (`quant-terminal/`, a zero-dependency Node 18+ trading terminal) plus an agent governance layer adapted from `gemini_cli_subagent_system`, for working on it safely with Claude Code or Antigravity/Gemini.

## Run the terminal
```powershell
cd quant-terminal
node scripts/launch.js     # opens http://localhost:3777
node scripts/stop.js
```
Or double-click `quant-terminal/start.bat` and leave its window open.

## Governance layer
| Piece | Where |
|---|---|
| Always-loaded rules | `AGENTS.md` (`CLAUDE.md` imports it) |
| Protocols 01–06 | `.agents/protocols/` |
| Subagents (9), path rules, skills (`/stage-gate`, `/handover`) | `.claude/` (canonical) → mirrored to `.agents/` by `node tools/sync-agents.mjs` |
| PreToolUse guard hook | `tools/hook-pre-tool-guard.mjs`, wired in `.claude/settings.json` and `.agents/hooks.json` |
| Verification | `node tools/stage-gate.mjs` (`--live` for real-feed checks), `node tools/audit-security.mjs [dir]` |

The guard blocks agent writes to `quant-terminal/data/` (your saved charts, alerts, API keys) and `public/vendor/`, blocks secret reads, `npm install`, `sudo`, and destructive git, and prompts before any edit to upstream app source.

## Updating Quant Terminal
Download to temp → verify SHA-256 against the published checksum → list the archive → extract to `quant-terminal-staging/` → `node tools/audit-security.mjs quant-terminal-staging/quant-terminal` → approve → `node scripts/stop.js`, copy everything except `data/` → `node tools/patches/remove-marketing-and-extended-hours.mjs` → `node tools/stage-gate.mjs --rebaseline`.

## Local patch
`tools/patches/remove-marketing-and-extended-hours.mjs` re-applies two local changes to the upstream app after each update: it removes the promotional banner, Help link and PTQ connector, and it shows pre/post-market bars on US intraday charts. The app itself is not included in this repository; download it from the official source below.

## Acknowledgements
- **Quant Terminal** by Lewis Jackson ([lewiswjackson.com](https://lewiswjackson.com) / [part-timequant.com](https://part-timequant.com)). This repository is based on and built around it. It is used and patched locally under the MIT License; it is not redistributed here. The patch script reproduces short excerpts of its source, which remain Copyright (c) 2026 Lewis Jackson under the MIT License; the full notice is in [tools/patches/LICENSE-quant-terminal](tools/patches/LICENSE-quant-terminal).
- **TradingView Lightweight Charts™**, used by Quant Terminal (Apache License 2.0). Not affiliated with TradingView, Inc.
- The agent governance layer is adapted from [gemini_cli_subagent_system](https://github.com/nordicirish/gemini_cli_subagent_system).

This project is independent and not affiliated with or endorsed by Lewis Jackson or Part-Time Quant. Nothing here is financial advice.
