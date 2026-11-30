import { test, expect } from '../helpers/session';
import type { TestRole } from '../fixtures/test-users';
import { expectNoNewA11yViolations } from '../helpers/a11y';

/**
 * WCAG 2.1 AA (axe) on the pages each role uses every day, with real data and real colours, plus the states
 * that matter most: form errors and an open decision dialog. Fails on violations not in e2e/a11y-baseline.json.
 */
test.describe('Accessibility (axe, WCAG 2.1 AA)', () => {
  test('login page', async ({ page }, testInfo) => {
    await page.goto('/login');
    await expect(page.getByRole('button', { name: /Se connecter/ })).toBeVisible();
    await expectNoNewA11yViolations(page, 'public/login', testInfo);
  });

  const PAGES: { role: TestRole; path: string; key: string }[] = [
    { role: 'ST', path: '/dashboard', key: 'st/dashboard' },
    { role: 'ST', path: '/daos', key: 'st/daos' },
    { role: 'ST', path: '/projects-cadres', key: 'st/projects' },
    { role: 'ST', path: '/dao/new', key: 'st/dao-new' },
    { role: 'SM', path: '/dashboard', key: 'sm/dashboard' },
    { role: 'SM', path: '/daos', key: 'sm/daos' },
    { role: 'SM', path: '/overview', key: 'sm/overview' },
    { role: 'CE', path: '/dashboard', key: 'ce/dashboard' },
    { role: 'SB', path: '/dashboard', key: 'sb/dashboard' },
    { role: 'SOR', path: '/dashboard', key: 'sor/dashboard' },
    { role: 'TP', path: '/dashboard', key: 'tp/dashboard' },
    { role: 'ADMIN', path: '/dashboard', key: 'admin/dashboard' },
    { role: 'ADMIN', path: '/users', key: 'admin/users' },
    { role: 'ADMIN', path: '/reports', key: 'admin/reports' },
  ];

  for (const { role, path, key } of PAGES) {
    test(`${key}`, async ({ asRole }, testInfo) => {
      const { page } = await asRole(role);
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(path.replace(/\//g, '\\/')));
      await expect(page.locator('main').first()).toBeVisible();
      await expectNoNewA11yViolations(page, key, testInfo);
    });
  }

  test('st/dao-new with errors shown', async ({ asRole }, testInfo) => {
    const { page } = await asRole('ST');
    await page.goto('/dao/new');
    await page.getByRole('button', { name: /Soumettre pour validation/ }).click();
    await expect(page.getByRole('alert').filter({ hasText: /à corriger/ })).toBeFocused();
    await expectNoNewA11yViolations(page, 'st/dao-new/errors', testInfo);
  });

  test('a DAO detail page, first dossier of the SM list', async ({ asRole }, testInfo) => {
    const { page } = await asRole('SM');
    await page.goto('/daos');
    const firstDossier = page.locator('main a[href^="/dao/"]:visible').first();
    const empty = page.getByText('Aucun appel d’offres', { exact: true });
    await expect(firstDossier.or(empty).first()).toBeVisible();
    test.skip(await empty.isVisible(), 'no dossier visible to this SM user');
    await firstDossier.click();
    await expect(page).toHaveURL(/\/dao\/[^/]+$/);
    await expect(page.getByRole('tablist', { name: 'Rubriques du dossier' })).toBeVisible();
    await expectNoNewA11yViolations(page, 'sm/dao-detail', testInfo);
  });
});
