---
name: handover
description: Updates the gitignored HANDOFF.md (capped at 3,000 tokens) and posts the chat handover report. Use only at milestone boundaries, before switching threads or models, or when resuming from a handoff, never on routine turns.
---

# Milestone Handover (`/handover`)

Use only at a milestone boundary: a stage is accepted or blocked, context is getting long, or work moves to a fresh thread or another model (Claude Code ↔ Antigravity/Gemini).

## 1. Update `HANDOFF.md` (repo root, gitignored)
- If it does not exist, copy `HANDOFF.template.md` from this skill's folder to the repo root as `HANDOFF.md`.
- Rewrite in place; never append history. Hard cap: 3,000 tokens (~12 KB). Drop anything a fresh agent can rediscover from the code.
- Facts only: active milestone, locked decisions, installed Quant Terminal version + archive SHA-256, **upstream patches applied** (file + one-line purpose, so they can be re-applied after an update), touched files, failing test output (trimmed), next 2–3 steps.
- Zero secrets, API keys, balances, positions, or contents of `quant-terminal/data/`.

## 2. Post the chat handover
```markdown
Quant Chart — Implementation Handover

Baseline: [git HEAD or "no git" + date] · Quant Terminal: v[version] (sha256 [first 12])
Working tree: Clean / Modified ([files])

1. Implementation — Objective · Changes · Files · Deviations/blockers
2. Tests — node tools/stage-gate.mjs: [pass/fail counts, exit code]
3. Integrity — data/: untouched · vendor/: matches baseline · Upstream patches: None / [list] · Git writes: None
4. Outstanding issues — None / [list]
5. Proposed commit message — [conventional-commit subject + body for the Owner]

Awaiting independent review.
```

## 3. Resuming
A fresh thread reads `HANDOFF.md` once, runs `node tools/stage-gate.mjs` to confirm the stated state, then continues with the listed next steps.
