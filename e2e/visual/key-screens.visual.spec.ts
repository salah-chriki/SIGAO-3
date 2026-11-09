import type { Page } from '@playwright/test';
import { test, expect } from '../helpers/session';
import type { TestRole } from '../fixtures/test-users';

/**
 * Visual regression on the key screens, at a phone width and a laptop width (toHaveScreenshot).
 * The design system (src/docs/design-system/Tokens.mdx) is what is under test: type scale, spacing, radii, colours,
 * badges, empty states. Data that changes between runs (dates, counts, user names, the list rows themselves) is
 * masked, so a diff means the look changed, not the data.
 *
 *   npx playwright test e2e/visual                       compare with the committed baselines
 *   npx playwright test e2e/visual --update-snapshots    record new baselines after an intended visual change
 *
 * Baselines are per OS (Playwright suffixes them with the platform): record them on the CI image.
 */

const WIDTHS = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'laptop', width: 1280, height: 800 },
] as const;

/** Freeze what moves: animations, caret, the Next.js dev bubble; wait for web fonts and skeletons. */
async function settle(page: Page) {
  await page.addStyleTag({
    content: 'nextjs-portal{display:none!important} *{animation:none!important;transition:none!important;caret-color:transparent!important}',
  });
  await page.evaluate(() => document.fonts.ready);
  await page
    .waitForFunction(() => !document.querySelector('[aria-busy="true"], .animate-pulse'), null, { timeout: 15_000 })
    .catch(() => undefined);
}

/** Regions whose content depends on the database or the clock. */
function volatile(page: Page) {
  return [
    page.locator('table tbody'),
    page.locator('time'),
    page.getByText(/il y a|Dernière activité|depuis le|Aujourd’hui/),
    page.locator('header [aria-label^="Menu du compte"]'),
    page.locator('header [aria-label^="Notifications"]'),
    page.locator('[data-testid="kpi-value"]'),
  ];
}

const SCREENS: { name: string; role: TestRole | null; path: string; setup?: (page: Page) => Promise<void> }[] = [
  { name: 'login', role: null, path: '/login' },
  { name: 'dashboard-st', role: 'ST', path: '/dashboard' },
  { name: 'daos', role: 'ST', path: '/daos' },
  {
    name: 'daos-empty',
    role: 'ST',
    path: '/daos',
    setup: async page => {
      await page.getByPlaceholder('Titre, référence…').fill('zzzz-aucun-résultat');
      await expect(page.getByText('Aucun résultat')).toBeVisible();
    },
  },
  {
    name: 'dao-new-errors',
    role: 'ST',
    path: '/dao/new',
    setup: async page => {
      await page.getByRole('button', { name: /Soumettre pour validation/ }).click();
      await expect(page.getByRole('alert').filter({ hasText: /à corriger/ })).toBeVisible();
    },
  },
  { name: 'projects', role: 'ST', path: '/projects-cadres' },
  { name: 'users', role: 'ADMIN', path: '/users' },
  { name: 'reports', role: 'ADMIN', path: '/reports' },
];

test.describe('Key screens look the same (design system)', () => {
  for (const screen of SCREENS) {
    for (const vp of WIDTHS) {
      test(`${screen.name} @ ${vp.name}`, async ({ asRole, browser }) => {
        const page = screen.role
          ? (await asRole(screen.role)).page
          : await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(screen.path);
        await page.waitForLoadState('networkidle').catch(() => undefined);
        await settle(page);
        if (screen.setup) await screen.setup(page);

        // The page must never scroll sideways (WCAG 1.4.10), whatever the data
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, 'horizontal overflow in px').toBeLessThanOrEqual(0);

        await expect(page).toHaveScreenshot(`${screen.name}-${vp.name}.png`, {
          fullPage: false,
          mask: volatile(page),
          maskColor: '#e5e7eb',
          maxDiffPixelRatio: 0.01,
        });
      });
    }
  }

  test('a DAO page @ laptop (first dossier of the SM list)', async ({ asRole }) => {
    const { page } = await asRole('SM');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/daos');
    const first = page.locator('a[href^="/dao/"]').first();
    test.skip(!(await first.count()), 'no dossier visible to this SM user');
    await first.click();
    await expect(page).toHaveURL(/\/dao\/[^/]+$/);
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await settle(page);
    await expect(page).toHaveScreenshot('dao-detail-laptop.png', {
      mask: [...volatile(page), page.locator('h1')],
      maskColor: '#e5e7eb',
      maxDiffPixelRatio: 0.01,
    });
  });
});
