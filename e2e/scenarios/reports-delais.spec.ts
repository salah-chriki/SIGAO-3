import { test, expect } from '../helpers/session';
import { API_URL } from '../fixtures/test-users';

/**
 * /reports/delais reads its own rows (GET /projects/delay-report, perf/adr/0002) instead of the global project list.
 * The dossiers it links to must be the ones that endpoint returns for the viewer, in the same order.
 */
test.describe('Milestone delay report', () => {
  test('is for Admin and Consultant only', async ({ asRole }) => {
    const { page } = await asRole('ST');
    await page.goto('/reports/delais');
    await expect(page.getByRole('heading', { name: 'Accès non autorisé' })).toBeVisible();
  });

  for (const role of ['ADMIN'] as const) {
    test(`${role}: the report lists the dossiers of /projects/delay-report`, async ({ asRole }) => {
      const { page, context } = await asRole(role);
      const token = (await context.cookies()).find(c => c.name === 'token')?.value;
      expect(token).toBeTruthy();
      const response = await page.request.get(`${API_URL}/projects/delay-report`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(response.ok()).toBe(true);
      const ids = ((await response.json()) as { id: string }[]).map(r => r.id);

      const errors: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto('/reports/delais');
      await expect(page.getByRole('heading', { name: 'Rapport sur les délais des jalons' })).toBeVisible();

      const links = page.locator('table a[href^="/dao/"]');
      if (ids.length === 0) {
        await expect(page.getByText('Aucun appel d’offres n’a encore de date de lancement.')).toBeVisible();
      } else {
        await expect(links.first()).toBeVisible();
        const shown = (await links.evaluateAll(as => as.map(a => a.getAttribute('href')!.replace('/dao/', ''))))
          .filter((id, i, all) => all.indexOf(id) === i);
        // the first page, in the endpoint's order (newest first)
        expect(shown).toEqual(ids.slice(0, shown.length));
      }
      expect(errors).toEqual([]);
    });
  }
});
