# Claude Code configuration for SIGAO

What each file in `.claude/` does and how to use it. Built for Claude Code 2.1.x on Windows (hooks run with Node,
which is already required by SIGAO-3).

The workspace (`sig/`) holds the full set. Each repo carries a copy of `settings.json`, `hooks/` and this README so
the guards also apply when a repo is opened on its own; `/preflight` checks the copies match. The skills and agents
marked *workspace* exist only in `sig/.claude/`, which is not a git repository: back it up separately.

## Settings (`settings.json`)

| Key | Purpose |
|---|---|
| `permissions.allow` | Runs the check, test, build and read-only git commands without a prompt, for both the Bash and the PowerShell tool (rule syntax `Tool(command *)`). Nothing that changes files, commits or pushes is allowed. |
| `permissions.deny` | Stops Claude from reading `.env`, `.env.local`, `.env.*.local` (secrets). The Read tool only; it is a guardrail, not isolation. |
| `hooks` | Wires the three hooks below. |

Personal overrides go in `.claude/settings.local.json` (git-ignored), not here.

## Hooks (`hooks/`)

| Hook | Event | What it does |
|---|---|---|
| `format-file.mjs` | after Edit/Write | Formats the edited file: Prettier for SIGAO-3, `dotnet format whitespace` for one `.cs` file in SIGAO-API (~1 s / ~4 s). Never blocks; reports a formatter failure to Claude. |
| `protect-files.mjs` | before Edit/Write | **Blocks** edits to `.env*` files, `package-lock.json`, migration `*.Designer.cs`, the model snapshot and build output (`bin/ obj/ .next/ node_modules/ coverage/`). **Asks you** before: editing a committed migration; editing a baseline (dependency-cruiser rules and known violations, `e2e/a11y-baseline.json`, `scripts/perf/budgets.json`, `perf/scripts/check_api_layers.py`, `audit/semgrep/*.yml`, `.gitleaksignore`); adding a check suppression to code or config (`eslint-disable`, `@ts-ignore`/`@ts-expect-error`, `#pragma warning disable`, `[SuppressMessage]`, `nosemgrep`, `<NoWarn>`, lowered analyzer severity, `it.skip`/`.only`, `[Fact(Skip=…)]`). Existing suppressions are untouched; only new ones ask. |
| `commit-gate.mjs` | before Bash/PowerShell | When a command runs `git commit`, **asks you** unless `/preflight` passed on exactly the files being committed. Other commands pass straight through (~0.1 s). |

How the commit gate decides: `/preflight` stamps each repo whose gates all pass with the git tree id of its working
tree (stored in `.git/claude-preflight`, never committed). At commit time the hook recomputes that id; any edit
since the stamp changes it. Stamping by hand (only after running the checks yourself):

```bash
node .claude/hooks/commit-gate.mjs --stamp SIGAO-3
```

## Skills

| Skill | Where | Use |
|---|---|---|
| `/preflight [web\|api\|all]` | workspace | Runs the done-gates of each changed repo, then stamps the repos that pass. Web: typecheck, lint, Vitest, dependency rules, design tokens. API: build (analyzers), tests, `dotnet format`, layer rules. Claude also runs it on its own before calling work done. |
| `/new-migration <Name>` | SIGAO-API | Generates, reviews (data loss, renames, dates, `Down`) and applies an EF Core migration. User-only. |

`/preflight` helper scripts (`skills/preflight/scripts/`):

- `ratchet.mjs layers|tokens <repo>`: runs the API layer rules or the design-token lint on the working tree and on
  HEAD, and fails only on violations HEAD does not have. Existing debt (27 layer and 13 token violations on
  2026-11-20) is reported as a count, so it never blocks unrelated work, while new debt does.
- `check-copies.mjs`: compares the repos' `.claude/` copies with the workspace ones.

## Agents (`agents/`, workspace)

| Agent | Model | Use |
|---|---|---|
| `api-contract-checker` | haiku | After a DTO, route or enum change: checks the SIGAO-3 types and calls match (camelCase, enums as strings, nullability, dates). Read-only. |
| `api-security-reviewer` | opus | After controller, per-project data-access or document endpoint changes: authorization, IDOR, uploads, injection, secrets in logs. Read-only. |

## Changing this configuration

Edit the workspace copy, then copy `settings.json`, `hooks/*` and `README.md` into `SIGAO-3/.claude/` and
`SIGAO-API/.claude/` and commit them in each repo. `node .claude/skills/preflight/scripts/check-copies.mjs`
confirms the copies match. Settings changes take effect in the next session.
