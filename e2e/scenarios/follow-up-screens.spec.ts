import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '../helpers/session';
import { API_URL, type TestRole } from '../fixtures/test-users';

/**
 * The four screens that answer « where is this dossier, who holds it, for how long, is that late? »: the DAO status
 * strip, the « Parcours du dossier », the holiday calendar and « Délais et goulets ». Each is captured at 375 and
 * 1280 px and checked with axe (WCAG 2.2 A/AA). Read-only: nothing is clicked.
 *
 *   FOLLOW_UP_SHOTS=before npx playwright test e2e/scenarios/follow-up-screens.spec.ts --project=chromium
 *
 * Shots and axe results go to $FOLLOW_UP_DIR/<label>/ (default ../ux-audit/screens/follow-up/<label>/).
 * One page load per test: several loads in one test end on the sign-in page.
 */

const LABEL = process.env.FOLLOW_UP_SHOTS ?? 'current';
const OUT = path.resolve(
  process.env.FOLLOW_UP_DIR ?? path.resolve(process.cwd(), '../ux-audit/screens/follow-up'),
  LABEL
);
const WIDTHS = [375, 1280] as const;
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** The SM's dossier with the most recorded moves (the richest journey), from the API. */
async function richestDossier(page: import('@playwright/test').Page, token: string) {
  const res = await page.request.get(`${API_URL}/projects/summary?pageSize=200`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const rows: { id: string; stage: string }[] = (await res.json())?.items ?? [];
  let best: { id: string; steps: number } | null = null;
  for (const row of rows.filter(r => r.stage && r.stage !== 'CLOSED').slice(0, 40)) {
    const j = await page.request.get(`${API_URL}/projects/${row.id}/journey`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!j.ok()) continue;
    const steps = ((await j.json())?.steps ?? []).length;
    if (!best || steps > best.steps) best = { id: row.id, steps };
  }
  return best?.id;
}

const SCREENS: {
  name: string;
  role: TestRole;
  path: (id?: string) => string;
  needsDossier?: boolean;
  ready: string;
}[] = [
  { name: 'status-strip', role: 'SM', path: id => `/dao/${id}`, needsDossier: true, ready: '#dao-status-heading' },
  { name: 'parcours', role: 'SM', path: id => `/dao/${id}/parcours`, needsDossier: true, ready: 'h1' },
  { name: 'parcours-tab', role: 'SM', path: id => `/dao/${id}?tab=historique`, needsDossier: true, ready: 'h1' },
  { name: 'calendrier', role: 'ADMIN', path: () => '/admin/calendrier', ready: 'h1' },
  { name: 'goulets', role: 'ADMIN', path: () => '/reports/goulets', ready: 'h1' },
];

for (const screen of SCREENS) {
  for (const width of WIDTHS) {
    test(`${screen.name} at ${width}px`, async ({ asRole }, testInfo) => {
      test.setTimeout(120_000);
      const { page, context } = await asRole(screen.role);
      await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
      let id: string | undefined;
      if (screen.needsDossier) {
        const token = (await context.cookies()).find(c => c.name === 'token')?.value;
        expect(token).toBeTruthy();
        id = process.env.FOLLOW_UP_DOSSIER ?? (await richestDossier(page, token!));
        test.skip(!id, 'no dossier in progress');
      }
      const response = await page.goto(screen.path(id));
      test.skip(response?.status() === 404, `${screen.path(id)} does not exist (yet)`);
      await page.locator(screen.ready).first().waitFor({ timeout: 30_000 });
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.waitForTimeout(800);

      fs.mkdirSync(OUT, { recursive: true });
      await page.screenshot({ path: path.join(OUT, `${screen.name}-${width}.png`), fullPage: true });
      const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      const summary = results.violations.map(v => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.length,
        targets: v.nodes.slice(0, 5).map(n => n.target.join(' ')),
      }));
      fs.writeFileSync(path.join(OUT, `${screen.name}-${width}.axe.json`), JSON.stringify(summary, null, 2));
      // horizontal scrolling of the page itself is a failure at any width
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      fs.writeFileSync(path.join(OUT, `${screen.name}-${width}.overflow.txt`), String(overflow));
      await testInfo.attach('axe', { body: JSON.stringify(summary, null, 2), contentType: 'application/json' });
    });
  }
}

// Keyboard only, nothing saved: choose another year, open « Compléter », the dialog takes the focus, Escape closes it
test('calendar: the year and the proposal work with the keyboard', async ({ asRole }) => {
  test.setTimeout(120_000);
  const { page } = await asRole('ADMIN');
  await page.goto('/admin/calendrier');
  await page.getByRole('heading', { name: 'Jours fériés' }).waitFor();
  const year = page.getByRole('combobox', { name: 'Année' });
  await year.focus();
  await page.keyboard.press('Enter');
  const next = String(new Date().getFullYear() + 1);
  await page.getByRole('option', { name: next }).waitFor();
  await page.keyboard.type(next.slice(0, 1));
  await page.getByRole('option', { name: next }).focus();
  await page.keyboard.press('Enter');
  await expect(year).toHaveText(next);
  const complete = page.getByRole('button', { name: `Compléter ${next}` });
  await complete.waitFor({ timeout: 30_000 });
  await complete.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: `Compléter les jours fériés ${next} ?` });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('estimation').first()).toBeVisible();
  // the focus stays in the dialog
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate(d => d.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(complete).toBeFocused();
});
