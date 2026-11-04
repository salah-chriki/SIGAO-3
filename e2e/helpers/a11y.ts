/**
 * axe checks for the e2e suite: WCAG 2.1 A + AA on real pages, real data, real colours.
 *
 * The build fails on NEW violations only. Known ones live in e2e/a11y-baseline.json as a count per page and rule;
 * a page may never get more violations of a rule than its baseline (a ratchet: fix one, lower the number).
 *
 *   npx playwright test e2e/scenarios/accessibility.spec.ts                       check (CI)
 *   A11Y_BASELINE=update npx playwright test e2e/scenarios/accessibility.spec.ts  rewrite the counts from this run
 *
 * Update the baseline only to record a fix (counts go down) or, with a reviewer's agreement, a violation that
 * cannot be fixed yet; never to make a red build green.
 */
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page, TestInfo } from '@playwright/test';
import { expect } from '@playwright/test';

export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const BASELINE_PATH = path.resolve(__dirname, '..', 'a11y-baseline.json');
type Baseline = Record<string, Record<string, number>>;

function readBaseline(): Baseline {
  if (!fs.existsSync(BASELINE_PATH)) return {};
  return JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8')).pages ?? {};
}

function writeBaseline(key: string, counts: Record<string, number>) {
  // Re-read before writing: tests run one after another but each writes its own key
  const pages = readBaseline();
  if (Object.keys(counts).length) pages[key] = counts;
  else delete pages[key];
  const sorted = Object.fromEntries(Object.entries(pages).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(
    BASELINE_PATH,
    JSON.stringify(
      {
        $comment:
          'Known axe violations per page and rule (count of elements). The e2e build fails when a count goes up or a new rule appears. See e2e/helpers/a11y.ts.',
        pages: sorted,
      },
      null,
      2
    ) + '\n'
  );
}

export interface A11yCheckOptions {
  /** CSS selectors to leave out, e.g. a third-party widget. Prefer fixing over excluding. */
  exclude?: string[];
  /** Limit the check to part of the page, e.g. an open dialog. */
  include?: string;
}

/**
 * Runs axe on the page and fails on violations not in the baseline. `key` names the page or state
 * ("st/dashboard", "st/dao-new/errors"); keep it stable, it is the baseline key.
 */
export async function expectNoNewA11yViolations(
  page: Page,
  key: string,
  testInfo: TestInfo,
  options: A11yCheckOptions = {}
) {
  // Let client rendering and data loading settle so axe sees the page the user sees
  await page.waitForLoadState('networkidle').catch(() => {});

  let builder = new AxeBuilder({ page }).withTags(WCAG_TAGS);
  if (options.include) builder = builder.include(options.include);
  for (const selector of options.exclude ?? []) builder = builder.exclude(selector);
  const results = await builder.analyze();

  const counts: Record<string, number> = {};
  for (const v of results.violations) counts[v.id] = v.nodes.length;

  // Full details for whoever has to fix it, attached to the Playwright report
  await testInfo.attach(`axe-${key.replace(/\W+/g, '_')}.json`, {
    body: JSON.stringify(results.violations, null, 2),
    contentType: 'application/json',
  });

  if (process.env.A11Y_BASELINE === 'update') {
    writeBaseline(key, counts);
    return;
  }

  const known = readBaseline()[key] ?? {};
  const regressions = results.violations
    .filter(v => v.nodes.length > (known[v.id] ?? 0))
    .map(v => {
      const targets = v.nodes
        .slice(0, 5)
        .map(
          n => `      - ${n.target.join(' ')}\n        ${n.failureSummary?.split('\n').slice(1).join(' ').trim() ?? ''}`
        )
        .join('\n');
      return `  ${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.length} element(s), baseline ${known[v.id] ?? 0} — ${v.helpUrl}\n${targets}`;
    });

  const improved = Object.entries(known).filter(([rule, n]) => (counts[rule] ?? 0) < n);
  if (improved.length) {
    console.log(
      `[a11y] ${key}: fewer violations than the baseline (${improved
        .map(([r, n]) => `${r} ${counts[r] ?? 0}/${n}`)
        .join(', ')}). Lower the baseline with A11Y_BASELINE=update.`
    );
  }

  expect(regressions, `New WCAG 2.1 AA violations on ${key}:\n${regressions.join('\n')}`).toEqual([]);
}
