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
Download to temp → verify SHA-256 against the published checksum → list the archive → extract to `quant-terminal-staging/` → `node tools/audit-security.mjs quant-terminal-staging/quant-terminal` → approve → `node scripts/stop.js`, copy everything except `data/` → `node tools/stage-gate.mjs --rebaseline`.
