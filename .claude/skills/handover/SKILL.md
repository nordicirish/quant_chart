---
name: handover
description: Updates the narrative sections of the gitignored HANDOFF.md (Active milestone, Locked decisions, Next steps; its AUTO block refreshes itself) and posts the chat handover report. Runs automatically when the Stop hook reports the narrative is behind main; also use before switching threads or models, or when resuming from a handoff.
---

# Milestone Handover (`/handover`)

`HANDOFF.md` (repo root, gitignored) keeps itself current in two layers:

| Layer | What | Who updates it |
|---|---|---|
| AUTO block (`<!-- AUTO:BEGIN … -->` … `<!-- AUTO:END -->`) | branch, HEAD, remote sync, working tree, version, base tag, app files changed vs upstream, local patches (ordered, with summaries), open branches, last stage gate (+ failure details), recent commits on main | `node tools/update-handoff.mjs`, automatically: Claude Code + Antigravity Stop hooks and `tools/finish-branch.mjs`. Never hand-edit it. |
| Narrative (below the block) | Active milestone, Locked decisions, Next steps | The agent. The Stop hook asks for it automatically, once (Claude Code: `decision: block`; Antigravity: `decision: continue`), whenever `main` has moved past the `<!-- NARRATIVE-SYNCED: sha -->` marker. |

## 1. When asked to update the narrative (automatically or via `/handover`)
- Read `HANDOFF.md` once. Rewrite the three narrative sections in place; never append history, never touch the AUTO block.
- **Active milestone:** what is done / in progress, in 1–3 sentences.
- **Locked decisions:** durable choices a fresh agent must not re-litigate (one line each, with the reason when not obvious). Remove ones that no longer hold.
- **Next steps:** 2–3 concrete actions with commands.
- Hard cap: 3,000 tokens (~12 KB). Facts only. Zero secrets, API keys, balances, positions, or contents of `quant-terminal/data/`.
- Then run `node tools/update-handoff.mjs --mark-synced` and finish the reply as normal (mention the handover was updated in one line).
- If `HANDOFF.md` does not exist, `node tools/update-handoff.mjs` creates it from `HANDOFF.template.md`.

## 2. Chat handover report (only when switching threads/models or on `/handover`)
```markdown
Quant Chart — Implementation Handover

Baseline: [HEAD + date] · Quant Terminal: v[version]
Working tree: Clean / Modified ([files])

1. Implementation — Objective · Changes · Files · Deviations/blockers
2. Tests — node tools/stage-gate.mjs: [pass/fail counts, exit code]
3. Integrity — data/: untouched · vendor/: matches baseline · Local patches: [list] · Pushed to GitHub: Yes / No
4. Outstanding issues — None / [list]
5. Next steps — [from HANDOFF.md]
```

## 3. Resuming
A fresh thread reads `HANDOFF.md` once, runs `node tools/stage-gate.mjs` to confirm the AUTO block's state, then continues with the listed next steps.
