#!/usr/bin/env node
// Dual-runtime PreToolUse guard for quant_chart (ported from gemini_cli_subagent_system).
//
//   DENY  writes to Protected Assets (quant-terminal/data/**, public/vendor/**), secrets,
//         generated .agents mirrors; reads of secret files; npm install; sudo; force-push.
//   ASK   edits to Quant Terminal app source on main / detached / unknown branches; git push and
//         GitHub-writing gh commands (incl. tools/finish-branch.mjs unless --no-push). Other git is free.
//   ALLOW app source edits on feat/* and fix/* branches (main stays protected; changes reach it via tools/finish-branch.mjs).
//
// Contracts (auto-detected from stdin JSON):
//   Claude Code (payload has hook_event_name): {} to allow, else
//     {"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":..,"permissionDecisionReason":..}}
//   Antigravity (.agents/hooks.json): {"decision":"allow"|"deny"|"ask","reason":".."}
// Fails open on malformed input (never blocks the session because of a guard bug).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = 'quant-terminal/';

const WRITE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'edit_file', 'write_file',
  'replace_file_content', 'multi_replace_file_content', 'write_to_file', 'notebook_edit']);
const READ_TOOLS = new Set(['Read', 'view_file']);
const SHELL_TOOLS = new Set(['Bash', 'PowerShell', 'run_command']);

const SECRET_RE = /(^|\/)(\.env(\..*)?|credentials\.json|token\.json|feeds\.json|license\.json|id_(rsa|ed25519|ecdsa)(\.pub)?)$|(^|\/)\.ssh\//i;
const GENERATED_PREFIXES = ['.agents/agents/', '.agents/rules/', '.agents/skills/'];
const UPSTREAM_RE = /^quant-terminal\/(server\.js|package\.json|start\.(bat|command|sh)|(lib|public|scripts|test|docs|examples|\.github)\/)/i;

// Git policy (AGENTS.md §2): local git is unrestricted for agents. Only publishing to GitHub is gated:
// git push and GitHub-writing gh commands ask; force-push is denied.
const GIT = String.raw`(?:^|[;|&\n(])\s*(?:&\s*)?git(?:\.exe)?(?:\s+-C\s+\S+)*\s+`;
const SEG = String.raw`[^\n;|&]*`; // rest of this command segment
const DENY_CMD = [
  [new RegExp(GIT + String.raw`push\b` + SEG + String.raw`(?:--force\b|--force-with-lease\b|--force-if-includes\b|\s-[a-zA-Z]*f[a-zA-Z]*(?=\s|$)|\s\+[\w./-]+)`, 'i'), 'Force-push is prohibited (AGENTS.md §2).'],
  [/\bnpm(?:\.cmd)?\s+(?:install|i|ci|add|update|uninstall)\b/i, 'Quant Terminal is zero-dependency: `npm install` is prohibited (AGENTS.md §4.2).'],
  [/(?:^|[;|&\n]\s*)sudo\b|Start-Process\b[^\n;|]*-Verb\s+RunAs/i, 'Admin/sudo elevation is prohibited.'],
  [/\b(?:Set-Content|Add-Content|Out-File|Remove-Item|Clear-Content|rm|del|mv|Move-Item|cp|Copy-Item)\b[^\n;|]*quant-terminal[/\\]data\b/i, 'Shell mutation of Protected Asset quant-terminal/data/ is prohibited (Protocol 06).'],
  [/\b(?:cat|type|Get-Content|gc|more|less|head|tail|Select-String|sls|grep)\b[^\n;|]*(?:\.env\b|feeds\.json|license\.json|[/\\]\.ssh[/\\])/i, 'Reading secret files (.env, feeds.json, license.json, .ssh) is prohibited (Protocol 03).'],
];
const ASK_CMD = [
  [new RegExp(GIT + String.raw`push\b`, 'i'), 'Pushing to GitHub requires explicit Human Owner approval (AGENTS.md §2).'],
  [/(?:^|[;|&\n(])\s*gh(?:\.exe)?\s+(?:pr\s+(?:create|merge|close|reopen|edit|comment|review|ready)|repo\s+(?:create|delete|edit|sync|rename|archive|unarchive|fork)|release\s+(?:create|delete|edit|upload)|issue\s+(?:create|close|reopen|edit|comment|delete|transfer)|workflow\s+(?:run|enable|disable)|secret\s+(?:set|delete)|variable\s+(?:set|delete)|api\b[^\n;|&]*(?:-X|--method)\s*(?:POST|PUT|PATCH|DELETE)\b)/i, 'Writing to GitHub requires explicit Human Owner approval (AGENTS.md §2).'],
  [/tools[/\\]finish-branch\.mjs(?![^\n;|&]*--(?:check|no-push)\b)/i, 'finish-branch pushes main to GitHub: requires explicit Human Owner approval (use --no-push to merge locally only).'],
  [/(?:\bpip3?(?:\.exe)?|-m\s+pip)\s+install\b|\bwinget\s+install\b|\bbrew\s+install\b/i, 'Software installation requires explicit Human Owner approval.'],
];

const FEATURE_BRANCH_RE = /^(feat|fix)\/[\w.\-/]+$/;

// Current branch from .git/HEAD (no git process; supports worktrees where .git is a "gitdir:" file).
// Returns null when detached or unreadable, which keeps the stricter "ask" behaviour.
export function currentBranch(root = ROOT) {
  try {
    let gitDir = path.join(root, '.git');
    if (fs.statSync(gitDir).isFile()) {
      const m = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(gitDir, 'utf8'));
      if (!m) return null;
      gitDir = path.resolve(root, m[1].trim());
    }
    const m = /^ref: refs\/heads\/(.+)$/.exec(fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8').trim());
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

function rel(target, cwd) {
  if (!target) return null;
  const abs = path.resolve(cwd, String(target));
  const r = path.relative(ROOT, abs);
  if (!r || r.startsWith('..') || path.isAbsolute(r)) return { abs: abs.replace(/\\/g, '/'), rel: null };
  return { abs: abs.replace(/\\/g, '/'), rel: r.replace(/\\/g, '/') };
}

export function checkWrite(target, cwd = ROOT, branch = currentBranch()) {
  const p = rel(target, cwd);
  if (!p) return ['allow', ''];
  if (SECRET_RE.test(p.abs)) return ['deny', `Secret file '${path.basename(p.abs)}' cannot be modified by agents.`];
  if (!p.rel) return ['allow', ''];
  const r = p.rel.toLowerCase();
  if (r.startsWith(APP + 'data/') || r === APP + 'data') return ['deny', `'${p.rel}' is the Owner's saved data (Protocol 06): read-only to agents.`];
  if (r.startsWith(APP + 'public/vendor/')) return ['deny', `'${p.rel}' is a vendored third-party build (Protocol 06): replace only via an approved upstream release.`];
  if (GENERATED_PREFIXES.some((g) => r.startsWith(g))) return ['deny', `'${p.rel}' is generated: edit .claude/ sources and run node tools/sync-agents.mjs.`];
  if (UPSTREAM_RE.test(p.rel) && !(branch && FEATURE_BRANCH_RE.test(branch)))
    return ['ask', `'${p.rel}' is Quant Terminal app source and the branch is '${branch || 'detached/unknown'}': switch to a feat/* or fix/* branch, or approve this edit (AGENTS.md §3).`];
  return ['allow', ''];
}

export function checkRead(target, cwd = ROOT) {
  const p = rel(target, cwd);
  if (p && SECRET_RE.test(p.abs)) return ['deny', `Reading secret file '${path.basename(p.abs)}' is prohibited (Protocol 03).`];
  return ['allow', ''];
}

export function checkShell(cmd) {
  if (!cmd || !String(cmd).trim()) return ['allow', ''];
  // Strip quoted payloads (here-strings, heredocs, commit messages) so their text never triggers rules.
  const s = String(cmd)
    .replace(/@'[\s\S]*?'@/g, "''")
    .replace(/<<-?\s*'?(\w+)'?[\s\S]*?\n\1\b/g, '')
    .replace(/(?:-m|--message)\s+"(?:\\.|[^"\\])*"/g, '-m ""')
    .replace(/(?:-m|--message)\s+'[^']*'/g, "-m ''");
  for (const [re, why] of DENY_CMD) if (re.test(s)) return ['deny', why];
  for (const [re, why] of ASK_CMD) if (re.test(s)) return ['ask', why];
  return ['allow', ''];
}

export function evaluate(raw) {
  let payload = {};
  try { payload = JSON.parse(raw || '{}') || {}; } catch { return {}; }
  if (typeof payload !== 'object' || Array.isArray(payload)) return {};
  const isClaude = 'hook_event_name' in payload;
  const tc = payload.toolCall && typeof payload.toolCall === 'object' ? payload.toolCall : null;
  const name = String(tc ? tc.name : payload.tool_name || '');
  const args = (tc ? tc.args : payload.tool_input) || {};
  const cwd = typeof payload.cwd === 'string' && payload.cwd.trim() ? payload.cwd : ROOT;
  const file = args.file_path || args.notebook_path || args.Path || args.TargetFile || args.AbsolutePath || '';
  let [decision, reason] = ['allow', ''];
  if (WRITE_TOOLS.has(name)) [decision, reason] = checkWrite(file, cwd);
  else if (READ_TOOLS.has(name)) [decision, reason] = checkRead(file, cwd);
  else if (SHELL_TOOLS.has(name)) [decision, reason] = checkShell(args.command || args.CommandLine || '');
  if (isClaude) {
    return decision === 'allow' ? {} : { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason } };
  }
  return reason ? { decision, reason } : { decision };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => { raw += d; });
  process.stdin.on('end', () => {
    let out;
    try { out = evaluate(raw); } catch { out = {}; }
    process.stdout.write(JSON.stringify(out));
    process.exit(0);
  });
}
