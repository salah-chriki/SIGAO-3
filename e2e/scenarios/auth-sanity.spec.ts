import { test, expect } from '../helpers/session';
import type { TestRole } from '../fixtures/test-users';

/**
 * Authentication sanity smoke test.
 *
 * Independent check that each role’s stored session can reach a protected
 * page. Catches expired tokens, broken storage state, or auth regressions
 * before the full journey hits them and produces noisier failures.
 */
const ROLES: TestRole[] = ['ST', 'SM', 'CE', 'SB'];

test.describe('Authentication sanity', () => {
  for (const role of ROLES) {
    test(`${role} session reaches the dashboard`, async ({ asRole }) => {
      const { page } = await asRole(role);
      await page.goto('/dashboard');
      await expect(page).toHaveURL(/\/dashboard/);
      await expect(page.locator('body')).not.toContainText('Identifiants invalides');
    });
  }
});
