# Protocol 01: Agent Orchestration and Delegation

**Status:** Enforced · **Adapted from:** `gemini_cli_subagent_system` Protocol 01

## 1. Scope
How tasks are initiated, scoped, delegated, and coordinated among agents working on `quant_chart`.

## 2. Directives
1. **Explicit scope:** every task declares its authorised files before anything is created or modified. Out-of-scope changes are rejected.
2. **Single role per agent:** an agent acts in one specialist role per increment; never Implementer and Reviewer at once.
3. **No delegation chains:** subagents never spawn further subagents.
4. **Context budgeting:** pass subagents only what they need (file paths, line ranges, the objective). Never pass `quant-terminal/data/` contents, keys, or whole vendor files.
5. **Deterministic termination:** every subagent task states its done-criteria and report format; no unbounded loops or polling.
6. **Stage isolation:** completing a stage ends execution. Present verification evidence and wait for independent review and explicit Owner authorisation before the next stage.
7. **Upstream updates** (new Quant Terminal releases) always follow the install gate: download to temp → SHA-256 verify → list archive → extract to staging → `node tools/audit-security.mjs <staging>` + manual review → Owner approval → copy over, preserving `data/`.
