# quant_chart

A modified fork of **Quant Terminal** (`quant-terminal/`, a zero-dependency Node 18+ trading terminal) plus an agent governance layer adapted from `gemini_cli_subagent_system`, for developing it safely with Claude Code or Antigravity/Gemini.

## Run the terminal
Requires Node.js 18+ only (no `npm install`).
```powershell
cd quant-terminal
node scripts/check.js      # offline tests + data sources + live smoke test
node scripts/launch.js     # opens http://localhost:3777
node scripts/stop.js
```
Or double-click `quant-terminal/start.bat` and leave its window open. Your saved charts, alerts and keys live in `quant-terminal/data/`, which is never committed.

## Changes from upstream
Compared with the unmodified release (tag `upstream-v1.0.0`; see `git diff upstream-v1.0.0 -- quant-terminal`):
- Removed the promotional banner, the vendor Help link, and the PTQ paid-product connector.
- Removed the Google Fonts stylesheet, so the page makes no requests to third parties when it loads.
- US intraday charts show pre-market and post-market bars.

## Branch workflow
- `main` = upstream release + our changes, always passing `node tools/stage-gate.mjs`.
- Solo development, no pull requests. Develop on `feat/<name>` or `fix/<name>` branches off `main`; agents can create these branches without asking.
- `HANDOFF.md` (gitignored) keeps session notes for the next agent or model and updates itself: the AUTO block (branch, sync, changes vs upstream, patches, open branches, last gate, recent commits) is rewritten by `tools/update-handoff.mjs` at the end of every agent turn and after `finish-branch`, and whenever `main` gets new merges the Stop hook (Claude Code and Antigravity) has the agent refresh the narrative (milestone, decisions, next steps).
- Finish a branch with `node tools/finish-branch.mjs`: it runs the stage gate on the branch, merges into `main` (`--no-ff`), pushes, and deletes the branch locally and on GitHub. If the gate fails, nothing is merged.
- `node tools/finish-branch.mjs --check` (also part of the stage gate) reports any merged branch that wasn't deleted. GitHub's "automatically delete head branches" is on as a backstop.
- Tags `upstream-vX.Y.Z` mark each unmodified upstream import.

## Updating to a new upstream release
1. Download to temp, verify SHA-256 against the published checksum, list the archive, extract to staging, and run `node tools/audit-security.mjs <staging>/quant-terminal`.
2. `git switch -c upstream/vX.Y.Z upstream-v1.0.0` (the previous upstream tag), replace `quant-terminal/` except `data/` with the new release, commit, tag `upstream-vX.Y.Z`.
3. `node tools/finish-branch.mjs upstream/vX.Y.Z` (tag first: the branch is deleted afterwards) — merge conflicts appear only where our changes touch the same code. The scripts in `tools/patches/` (`remove-marketing-and-extended-hours.mjs`, then `remove-google-fonts.mjs`) document the local changes and can re-apply them to a fresh tree; the security audit warns while any of them is unapplied.
4. `node tools/stage-gate.mjs --rebaseline`, then `cd quant-terminal; node scripts/check.js`.

## Governance layer
| Piece | Where |
|---|---|
| Always-loaded rules | `AGENTS.md` (`CLAUDE.md` imports it) |
| Protocols 01–06 | `.agents/protocols/` |
| Subagents (9), path rules, skills (`/stage-gate`, `/handover`) | `.claude/` (canonical) → mirrored to `.agents/` by `node tools/sync-agents.mjs` |
| PreToolUse guard hook | `tools/hook-pre-tool-guard.mjs`, wired in `.claude/settings.json` and `.agents/hooks.json` |
| Verification | `node tools/stage-gate.mjs` (`--live` for real-feed checks), `node tools/audit-security.mjs [dir]` |

The guard blocks agent writes to `quant-terminal/data/` (your saved charts, alerts, API keys) and `public/vendor/`, blocks secret reads, `npm install`, `sudo`, and force-push, and asks before app-source edits unless you are on a `feat/*` or `fix/*` branch. Local git is unrestricted for agents; anything that publishes to GitHub (`git push`, `finish-branch` without `--no-push`, GitHub-writing `gh` commands) asks you first.

## Acknowledgements
- **Quant Terminal** by Lewis Jackson ([lewiswjackson.com](https://lewiswjackson.com) / [part-timequant.com](https://part-timequant.com)). This repository is based on it and redistributes a modified copy under the MIT License; see [quant-terminal/LICENSE](quant-terminal/LICENSE) and [quant-terminal/NOTICE](quant-terminal/NOTICE). Copyright (c) 2026 Lewis Jackson.
- **TradingView Lightweight Charts™**, bundled with Quant Terminal (Apache License 2.0, [license](quant-terminal/public/vendor/lightweight-charts.LICENSE)). Not affiliated with TradingView, Inc.
- The agent governance layer is adapted from [gemini_cli_subagent_system](https://github.com/nordicirish/gemini_cli_subagent_system).

This project is independent and not affiliated with or endorsed by Lewis Jackson, Part-Time Quant, or TradingView. Nothing here is financial advice.
