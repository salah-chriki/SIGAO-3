// Commit gate for the SIGAO repos. See .claude/README.md.
//
// As a PreToolUse hook (Bash|PowerShell): when a command runs `git commit`, checks that /preflight passed on exactly
// the files being committed. If not, it asks the user before the commit runs (it never blocks outright).
//
// As a script: `node .claude/hooks/commit-gate.mjs --stamp <repo-dir>` records that the checks passed on the repo's
// current working tree. /preflight runs it after every gate of that repo passes.
//
// The fingerprint is the git tree id of the whole working tree (tracked + untracked, minus ignored files), computed
// with a throwaway index, so it does not depend on what is staged and survives partial commits.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const git = (cwd, args, env) =>
  spawnSync('git', args, { cwd, encoding: 'utf8', env: env ? { ...process.env, ...env } : process.env, timeout: 30000 });

function repoRoot(dir) {
  if (!dir || !existsSync(dir)) return null;
  const r = git(dir, ['rev-parse', '--show-toplevel']);
  return r.status === 0 ? path.resolve(r.stdout.trim()) : null;
}

function worktreeId(repo) {
  const index = path.resolve(repo, git(repo, ['rev-parse', '--git-path', 'index']).stdout.trim());
  const tmp = path.join(os.tmpdir(), `claude-gate-${process.pid}-${Date.now()}.index`);
  try {
    if (existsSync(index)) copyFileSync(index, tmp);
    const env = { GIT_INDEX_FILE: tmp };
    if (git(repo, ['add', '-A'], env).status !== 0) return null;
    const tree = git(repo, ['write-tree'], env);
    return tree.status === 0 ? tree.stdout.trim() : null;
  } finally {
    rmSync(tmp, { force: true });
  }
}

const stampFile = repo => path.resolve(repo, git(repo, ['rev-parse', '--git-path', 'claude-preflight']).stdout.trim());

// --stamp mode
if (process.argv[2] === '--stamp') {
  const repo = repoRoot(path.resolve(process.argv[3] || '.'));
  if (!repo) {
    process.stderr.write('commit-gate: not a git repository\n');
    process.exit(1);
  }
  const id = worktreeId(repo);
  if (!id) process.exit(1);
  writeFileSync(stampFile(repo), `${id}\n${new Date().toISOString()}\n`);
  process.stdout.write(`preflight stamp recorded for ${path.basename(repo)} (${id.slice(0, 10)})\n`);
  process.exit(0);
}

// hook mode
let input = '';
process.stdin.on('data', c => (input += c));
process.stdin.on('end', () => {
  let data;
  try {
    data = JSON.parse(input);
  } catch {
    process.exit(0);
  }
  const cmd = String(data.tool_input?.command || '');
  if (!/\bgit\b[^\n;|&]*?\bcommit\b/.test(cmd) || /\bcommit\b[^\n;|&]*--(?:help|dry-run)\b/.test(cmd)) process.exit(0);

  const cwd = data.cwd || process.cwd();
  const project = process.env.CLAUDE_PROJECT_DIR || cwd;
  const candidates = new Set();
  const add = d => {
    const r = repoRoot(path.resolve(cwd, d));
    if (r) candidates.add(r);
  };
  for (const m of cmd.matchAll(/\bgit\s+-C\s+("[^"]+"|'[^']+'|[^\s;&|]+)/g)) if (!m[1].includes('$')) add(m[1].replace(/^["']|["']$/g, ''));
  for (const m of cmd.matchAll(/\b(?:cd|Set-Location|pushd)\s+("[^"]+"|'[^']+'|[^\s;&|]+)/g)) if (!m[1].includes('$')) add(m[1].replace(/^["']|["']$/g, ''));
  for (const m of cmd.matchAll(/\b(SIGAO-3|SIGAO-API)\b/g)) add(path.join(project, m[1]));
  if (!candidates.size) add(cwd);
  if (!candidates.size) {
    // Run from the workspace (not a repo): consider every repo directly under it.
    for (const e of readdirSync(project, { withFileTypes: true })) if (e.isDirectory() && existsSync(path.join(project, e.name, '.git'))) add(path.join(project, e.name));
  }

  const unchecked = [];
  for (const repo of candidates) {
    const id = worktreeId(repo);
    if (!id) continue;
    const head = git(repo, ['rev-parse', 'HEAD^{tree}']);
    if (head.status === 0 && head.stdout.trim() === id) continue; // nothing to commit
    let stamped = '';
    try {
      stamped = readFileSync(stampFile(repo), 'utf8').split('\n')[0].trim();
    } catch {}
    if (stamped !== id) unchecked.push(path.basename(repo));
  }
  if (!unchecked.length) process.exit(0);

  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason:
          `The checks have not passed on the current files of ${unchecked.join(' and ')}. ` +
          'Run /preflight first (outside the workspace: run the repo\'s checks, then `node .claude/hooks/commit-gate.mjs --stamp .`), or approve to commit anyway.',
      },
    })
  );
});
