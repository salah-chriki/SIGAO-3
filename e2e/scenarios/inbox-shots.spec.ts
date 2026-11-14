import { test } from '../helpers/session';

/** Screenshots of the dashboard task inbox (desktop and phone) for a few roles. INBOX_SHOTS=<label>. */
const label = process.env.INBOX_SHOTS ?? 'current';
const dir = process.env.INBOX_SHOTS_DIR ?? 'test-results/inbox-shots';

for (const role of ['SM', 'ST', 'ADMIN'] as const) {
  for (const [name, viewport] of [
    ['desktop', { width: 1440, height: 900 }],
    ['phone', { width: 390, height: 844 }],
  ] as const) {
    test(`task inbox ${role} (${name})`, async ({ asRole }) => {
      const { page } = await asRole(role);
      await page.setViewportSize(viewport);
      await page.goto('/dashboard');
      const heading = page.getByRole('heading', { level: 2, name: /en attente/i }).first();
      await heading.waitFor({ timeout: 30_000 });
      await page.waitForTimeout(800);
      const card = page.locator('[aria-labelledby]').filter({ has: heading }).first();
      await card.screenshot({ path: `${dir}/${label}-${role}-${name}.png` });
    });
  }
}
