// PostToolUse hook (Edit|Write): formats the edited file with the repo's own formatter.
//  - SIGAO-3: Prettier from the repo's node_modules (honours .prettierrc.json and .prettierignore)
//  - SIGAO-API: dotnet format whitespace on the single .cs file (honours .editorconfig)
// Never blocks: formatter problems are reported to Claude as context, not as errors.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

let input = '';
process.stdin.on('data', c => (input += c));
process.stdin.on('end', () => {
  let file = '';
  try {
    const data = JSON.parse(input);
    file = data.tool_response?.filePath || data.tool_input?.file_path || '';
  } catch {
    process.exit(0);
  }
  if (!file || !existsSync(file)) process.exit(0);

  const abs = path.resolve(file);
  const norm = abs.replace(/\\/g, '/');
  const repoRoot = (marker) => {
    const i = norm.indexOf(`/${marker}/`);
    return i === -1 ? null : abs.slice(0, i + marker.length + 1);
  };

  let result = null;
  const web = repoRoot('SIGAO-3');
  const api = repoRoot('SIGAO-API');

  if (web && /\.(tsx?|mjs|cjs|jsx?|json)$/.test(abs)) {
    const prettier = path.join(web, 'node_modules', 'prettier', 'bin', 'prettier.cjs');
    if (!existsSync(prettier)) process.exit(0);
    result = spawnSync(process.execPath, [prettier, '--write', '--ignore-unknown', '--log-level', 'warn', abs], {
      cwd: web,
      encoding: 'utf8',
      timeout: 30000,
    });
  } else if (api && abs.endsWith('.cs')) {
    result = spawnSync('dotnet', ['format', 'whitespace', api, '--folder', '--include', path.relative(api, abs)], {
      cwd: api,
      encoding: 'utf8',
      timeout: 60000,
    });
  } else {
    process.exit(0);
  }

  if (result.status !== 0) {
    const msg = (result.stderr || result.stdout || String(result.error || '')).trim().slice(0, 800);
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PostToolUse',
          additionalContext: `Auto-format failed for ${path.basename(abs)}: ${msg}`,
        },
      })
    );
  }
});
