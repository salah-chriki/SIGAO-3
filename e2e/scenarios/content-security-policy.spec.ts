import type { Page } from '@playwright/test';
import { test, expect } from '../helpers/session';
import type { TestRole } from '../fixtures/test-users';

/**
 * Security audit 2026-11-14 (A14-16): every page runs under a nonce-based Content-Security-Policy
 * (src/middleware.ts, src/lib/content-security-policy.ts). A script, style, font, image or worker the policy
 * forgot would be blocked: the page goes blank or loses a feature. This walks the app per role and fails on any
 * violation, and on a page that did not render. Run it against the production build too (`next start`): the
 * development server allows eval, production does not.
 */

const PAGES: Record<TestRole, string[]> = {
  ADMIN: ['/dashboard', '/daos', '/alertes', '/overview', '/projects-cadres', '/reports', '/reports/delais', '/users', '/admin/organisation', '/admin/journal', '/profile'],
  ST: ['/dashboard', '/daos', '/dao/new', '/projects-cadres', '/alertes', '/profile'],
  SM: ['/dashboard', '/daos', '/alertes'],
  CE: ['/dashboard', '/daos'],
  SB: ['/dashboard', '/daos'],
  SOR: ['/dashboard'],
  TP: ['/dashboard'],
};

/** Records CSP violations (the event, and the console line Chrome prints for each) from the first script on. */
async function watchViolations(page: Page): Promise<string[]> {
  const violations: string[] = [];
  page.on('console', message => {
    if (message.type() === 'error' && /Content Security Policy|Refused to (load|execute|apply|connect|create|frame)/i.test(message.text()))
      violations.push(`${page.url()} :: ${message.text()}`);
  });
  await page.exposeFunction('__cspViolation', (text: string) => violations.push(`${page.url()} :: ${text}`));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', e => {
      (window as unknown as { __cspViolation: (t: string) => void }).__cspViolation(`${e.violatedDirective} blocked ${e.blockedURI || 'inline'}`);
    });
  });
  return violations;
}

async function expectRendered(page: Page) {
  // hydrated and painted: the app's main landmark has content, and no error page
  await expect(page.locator('main').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('main').first()).not.toBeEmpty();
  await expect(page.locator('body')).not.toContainText('Application error');
}

test.describe('Content Security Policy', () => {
  test('the sign-in page renders under the policy', async ({ page }) => {
    const violations = await watchViolations(page);
    const response = await page.goto('/login');
    expect(response?.headers()['content-security-policy']).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Se connecter' })).toBeEnabled();
    expect(violations).toEqual([]);
  });

  for (const role of Object.keys(PAGES) as TestRole[]) {
    test(`${role}: every page renders without a violation`, async ({ asRole }) => {
      test.setTimeout(180_000);
      const { page } = await asRole(role);
      const violations = await watchViolations(page);
      for (const path of PAGES[role]) {
        await page.goto(path);
        await expectRendered(page);
        await page.waitForLoadState('networkidle').catch(() => {});
      }

      // a dossier, with each of its tabs (Action, Dossier, Échéancier, Historique)
      await page.goto('/daos');
      const first = page.locator('table a[href^="/dao/"]').first();
      if (await first.count()) {
        await first.click();
        await page.waitForURL(/\/dao\/[^/]+$/);
        await expectRendered(page);
        for (const tab of await page.getByRole('tab').all()) {
          await tab.click();
          await page.waitForLoadState('networkidle').catch(() => {});
        }
      }
      expect(violations).toEqual([]);
    });
  }

  // The previews are the pages that need the most: the PDF.js worker, blob: URLs, canvas, and the Word preview's
  // generated styles. Opens one document of each format the stack holds (no read is recorded).
  test('document previews draw under the policy', async ({ asRole }) => {
    test.setTimeout(180_000);
    const { page } = await asRole('ADMIN');
    const violations = await watchViolations(page);
    await page.route('**/api/documents/*/consultations', route =>
      route.request().method() === 'POST' ? route.fulfill({ status: 200, body: '{"data":{}}' }) : route.continue()
    );
    const res = await page.request.get('/api/documents?limit=100');
    const docs: { id: string; name: string; documentableId?: string }[] = res.ok() ? ((await res.json())?.data?.documents ?? []) : [];
    const drawn: Record<string, () => Promise<unknown>> = {
      // PDF.js loaded its worker, parsed the file and painted page 1 (its content may be blank: any PDF will do)
      pdf: async () => {
        await expect(page.getByRole('dialog').getByRole('img', { name: /^Page 1 sur/ })).toBeVisible({ timeout: 20_000 });
        await expect
          .poll(() => page.evaluate(() => document.querySelector<HTMLCanvasElement>('[role="dialog"] canvas')?.width ?? 0), { timeout: 20_000 })
          .toBeGreaterThan(0);
      },
      docx: () =>
        expect
          .poll(() => page.evaluate(() =>
            Array.from(document.querySelectorAll('[role="dialog"] *')).some(el => el.shadowRoot?.querySelector('section.docx'))
          ), { timeout: 20_000 })
          .toBe(true),
      xlsx: () => expect(page.getByRole('dialog').locator('table')).toBeVisible({ timeout: 20_000 }),
    };
    const opened: string[] = [];
    for (const [ext, check] of Object.entries(drawn)) {
      const doc = docs.find(d => d.documentableId && new RegExp(`\\.${ext}$`, 'i').test(d.name));
      if (!doc) continue;
      await page.goto(`/dao/${doc.documentableId}`);
      await page.getByRole('tab', { name: /^Documents/ }).click();
      const name = doc.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      await page.getByRole('button', { name: new RegExp(`^(Aperçu : |Lire )${name}$`) }).first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await check();
      if (ext === 'xlsx') {
        // ExcelJS asks once, in a try/catch, whether it may build a function from text: refused, as it should be,
        // and the sheet is drawn all the same. Only that one refusal is expected.
        const probe = violations.findIndex(v => v.endsWith(':: script-src blocked eval'));
        if (probe >= 0) violations.splice(probe, 1);
      }
      opened.push(ext);
      await page.keyboard.press('Escape');
    }
    test.skip(opened.length === 0, 'no PDF, Word or Excel document on this stack');
    expect(violations).toEqual([]);
  });
});
