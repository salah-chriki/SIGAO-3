/**
 * Fitness function for the design system (src/docs/design-system/Tokens.mdx): no new one-off values in src/.
 * Runs scripts/design-audit/token-lint.mjs — arbitrary [..] values, the raw Tailwind palette, opacity modifiers on
 * colours, chart colours used as text, spacing off the 4 px grid, colour literals and inline colours/sizes — and
 * fails with the file:line of each violation, so `npm test` blocks a regression the same way `npm run lint:tokens`
 * does. A reviewed exception carries a `design-token-ignore: <reason>` comment.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../../..');

describe('design tokens', () => {
  it('src/ uses the tokens, not one-off values', () => {
    let output = '';
    let failed = false;
    try {
      output = execFileSync(process.execPath, ['scripts/design-audit/token-lint.mjs'], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      failed = true;
      const e = error as { stdout?: string; stderr?: string };
      output = `${e.stdout ?? ''}${e.stderr ?? ''}`;
    }
    expect(failed, output).toBe(false);
  }, 30_000);
});
