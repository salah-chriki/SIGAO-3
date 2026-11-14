import { test } from '../helpers/session';

/** Screenshots of the notifications panel (desktop and phone) for a role with notifications. NOTIF_SHOTS=<label>. */
const label = process.env.NOTIF_SHOTS ?? 'current';

for (const [name, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['phone', { width: 390, height: 844 }],
] as const) {
  test(`notifications panel (${name})`, async ({ asRole }) => {
    const { page } = await asRole('SM');
    await page.setViewportSize(viewport);
    await page.goto('/dashboard');
    await page.getByRole('button', { name: /^Notifications/ }).click();
    await page.getByRole('dialog').waitFor();
    await page.getByText('Chargement des notifications…').waitFor({ state: 'detached' }).catch(() => {});
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${process.env.NOTIF_SHOTS_DIR ?? 'test-results/notif-shots'}/${label}-${name}.png` });
  });
}
