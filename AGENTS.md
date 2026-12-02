# Quant Chart Agent Operating Rules (Claude Code + Antigravity/Gemini)

Stable, always-loaded invariants for this workspace. Keep under 200 lines and free of session state: active work lives in gitignored `HANDOFF.md` (via the `handover` skill); path-scoped lessons live in `.claude/rules/` (mirrored to `.agents/rules/`).

Workspace = a tracked, modified fork of **Quant Terminal** (`quant-terminal/`, upstream: lewiswjackson.com / part-timequant.com, MIT; unmodified base at tag `upstream-v1.0.0`) plus this governance layer. Local changes vs upstream are also scripted in `tools/patches/`. The app is zero-dependency Node 18+: no `npm install`, no build step.

## 1. Authority & Roles
- **Human Owner** holds exclusive authority over stage scope, Protected Assets (Protocol 06), updates/installs, and every push to GitHub.
- **Architect / Reviewer** (high-reasoning model): read-only inspection, defines bounded delta-only stages (objective, authorised files, requirements, verification commands), audits the Implementer's diff and test evidence.
- **Implementer** (bounded worker): edits ONLY authorised files, writes tests alongside changes, runs scope-proportional tests, never expands scope, never self-approves.
- **Two-Pass Acceptance Cap:** one independent review per stage; only concrete runtime, security, or data-integrity defects trigger a single `.1` remediation pass. Verdicts: `ACCEPTED`, `ACCEPTED WITH LIMITATIONS`, `REMEDIATION REQUIRED`, `INCOMPLETE`, `BLOCKED`.
- An agent never acts as Implementer and Reviewer on the same increment, and never auto-advances to the next stage.
- **Instruction precedence (fail-closed):** Protocols 03 and 06 > this file and Protocols 01, 02, 04, 05 > subagent manifests > session prompts and `HANDOFF.md`.

## 2. Git Policy
- **Local git is unrestricted:** agents may branch, switch, add, commit (incl. `--amend`), merge, rebase, reset, stash, tag, and delete local branches without asking. Commit with clear conventional-commit messages; never stage `quant-terminal/data/`, `HANDOFF.md`, or secrets.
- **Publishing to GitHub asks the Owner:** `git push` (any form), `node tools/finish-branch.mjs` without `--no-push`, and `gh` commands that write to GitHub (PRs, merges, repo settings, releases, issues, `gh api` POST/PUT/PATCH/DELETE).
- **Never:** force-push (`--force`, `--force-with-lease`, `-f`, `+ref`) — denied by the guard. Never rewrite history that is already on GitHub.
- **Branches:** `main` = upstream release + approved local changes, always gate-green. Solo repo, no pull requests: work happens on `feat/*` / `fix/*` branches off `main`, finished with `node tools/finish-branch.mjs` (Owner-approved; runs the stage gate, merges `--no-ff`, pushes, deletes the branch locally and on GitHub). Merged branches must not linger: the stage gate WARNs on any (`--check`). Tags `upstream-vX.Y.Z` mark unmodified upstream imports; never move or delete them. Updates land on an `upstream/vX.Y.Z` branch cut from the previous upstream tag, then merge into `main` (see `README.md`).

## 3. Protected Assets (Protocol 06) — read-only to engineering agents
- `quant-terminal/data/**` — the Owner's saved layouts, watchlists, drawings, alerts, paper account, imports, and `feeds.json` (personal market-data API keys: never read or print).
- `quant-terminal/public/vendor/**` — third-party TradingView Lightweight Charts build (Apache-2.0); replace only with an Owner-approved, checksummed upstream release.
- Upstream app source (`quant-terminal/server.js`, `lib/`, `public/`, `scripts/`, `test/`, `start.*`, `package.json`) — edit freely within stage scope on `feat/*` / `fix/*` branches; on `main` (or a detached HEAD) the guard hook asks the Owner first. Changes reach `main` only via `node tools/finish-branch.mjs`. `quant-terminal/custom/` is the Owner's extension area and is editable within stage scope.

Never add a route or code path that places, arms, or modifies live/real-money orders. The upstream PTQ connector was removed locally; never reintroduce it. Never change indicator formulas in `public/lib/indicators.js` without `test/reference.test.js` passing and Owner sign-off.

## 4. Non-Negotiable Code Invariants
1. **Loopback only:** the server binds `127.0.0.1` (`HOST` default). Never default to `0.0.0.0`; keep the `allowed()` Host check and the `x-qt` header + same-origin check on every non-GET route.
2. **Zero dependencies:** Node built-ins only. No `dependencies`, `devDependencies`, or lifecycle scripts (`preinstall`/`postinstall`) in `package.json`; no new CDN/remote scripts (CSP stays `script-src 'self'`).
3. **Path confinement:** file I/O stays inside `quant-terminal/` (`data/`, `custom/`); user-supplied names go through `slug()` / `cleanName()` / `path.basename()`; static serving keeps its `startsWith(baseDir + sep)` check.
4. **Atomic persistence:** writes go through `lib/store.js` (temp file + rename, Windows EPERM fallback).
5. **Outbound data:** only GET requests to public market-data hosts; the only outbound POSTs are Owner-configured alert webhooks/Telegram and the local PTQ connector. No telemetry. Keys from `data/feeds.json` go only to their own provider.
6. **No production test seams:** no test-only flags or bypass parameters in app code beyond the existing `QT_*` env vars.
7. **Test runner:** Node's built-in `node:test` only; never add Jest/Mocha/etc.
8. **Chat-only reports:** stage plans, completion reports, and review verdicts go in chat, never into new repo files.

## 5. Commands (Windows PowerShell 5.1 — no `&&`; chain with `; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }`)
| Purpose | Command (from repo root) |
|---|---|
| Stage gate (run once, after all edits) | `node tools/stage-gate.mjs` (`--live` adds doctor + smoke network checks) |
| Static security audit | `node tools/audit-security.mjs` |
| Sync Antigravity mirrors | `node tools/sync-agents.mjs` (`--check` to verify) |
| App offline tests | `cd quant-terminal; node --test test/` (excluding `live.test.js`) |
| Full install check | `cd quant-terminal; node scripts/check.js` |
| Run / stop the app | `cd quant-terminal; node scripts/launch.js` / `node scripts/stop.js` → `http://localhost:3777` |

Always `node scripts/...`, never `npm run ...`. Never `npm install`, never `sudo`/admin.

## 6. Directory Map
| Path | Contents |
|---|---|
| `quant-terminal/server.js` | HTTP server, routes, static serving, custom-indicator loader |
| `quant-terminal/lib/` | Data providers, optional keyed feeds, alerts, imports, store, PTQ connector, proxy |
| `quant-terminal/public/` | Vanilla JS frontend (`js/`), shared calc libs (`lib/` — indicators, backtest, quant), vendor chart lib |
| `quant-terminal/custom/` | Owner custom indicators (`export default { name, calc }`) |
| `quant-terminal/test/` | `node:test` suites + fixtures |
| `quant-terminal/data/` | Protected runtime state (gitignored) |
| `tools/` | Governance scripts: guard hook, stage gate, security audit, manifest sync |
| `.agents/protocols/` | Protocols 01–06 (open only when touching that area) |
| `.claude/` | CANONICAL subagents, rules, skills, hook settings |
| `.agents/agents/`, `.agents/rules/`, `.agents/skills/` | GENERATED Antigravity mirrors — never hand-edit |

## 7. Specialist Roles (`.claude/agents/`)
- `architecture-subagent` (read-only) — dependency/boundary audits, delta-only stage plans
- `node-engineer-subagent` — implements approved changes in `custom/`, `tools/`, and app source on `feat/*` / `fix/*` branches
- `security-subagent` (read-only) — runs `tools/audit-security.mjs`, inspects binding, network, fs, process use
- `testing-subagent` — authors `node:test` suites, runs the stage gate
- `documentation-subagent` — keeps root `README.md`, `HANDOFF.md` template, and governance docs in sync
- `independent-reviewer-subagent` (read-only) — formal verdicts under the Two-Pass Cap
- `browser-subagent` (read-only) — visual/HTTP verification of `http://localhost:3777`
- `design-subagent` (ON-DEMAND ONLY) — UI proposals and mockups, no file writes
- `strategy-steward-subagent` (ON-DEMAND ONLY, read-only) — reviews custom indicators/strategies and backtest settings for look-ahead bias, overfitting, and formula drift

**Delegation:** subagents never spawn further subagents. Read-only subagents may run in parallel; writing subagents (`node-engineer`, `testing`, `documentation`) run one at a time. Subagents return structured summaries (verdict, `file:line` findings, commands with exit codes, ≤20 log lines), never raw logs or whole files.

## 8. Context Hygiene
- Do not re-read this file or rules; they are already loaded. Read `HANDOFF.md` only when resuming or switching models.
- `HANDOFF.md` maintains itself: its AUTO block is script-refreshed; when the Stop hook reports the narrative is behind `main`, follow the `handover` skill (update Active milestone / Locked decisions / Next steps, then `node tools/update-handoff.mjs --mark-synced`).
- Map large files (`lib/providers.js`, `public/js/panels.js`, `public/lib/indicators.js`, `public/js/chart.js`) with one search before reading targeted ranges. Never open `public/vendor/*.js` or `test/fixtures/*.json` whole.

## 9. Done Criteria
`node tools/stage-gate.mjs` exits `0` (offline tests, security audit, manifest parity, protected-asset check), evidence is `path:line` + ≤20 output lines, and the work is committed on its branch; the Owner approves the push. `tools/hook-pre-tool-guard.mjs` (PreToolUse) hard-blocks protected-asset/secret/generated-file writes, secret reads, `npm install`, `sudo`, and force-push; app-source edits prompt only off `feat/*` / `fix/*` branches, and pushes to GitHub always prompt. Other git is free.
