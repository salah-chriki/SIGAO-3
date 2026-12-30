import { test, expect } from '../helpers/session';
import { API_URL } from '../fixtures/test-users';

/**
 * The list filters, end to end (UI → URL → API → SQL Server → rows):
 * - the search ignores case, accents and the spaces around it, and every word must match;
 * - the filters live in the URL, so a reload or the back button keeps them;
 * - a division can only be chosen within the selected direction, and a new direction clears it;
 * - "Réinitialiser" clears everything; an empty result says it is filtered and offers the reset.
 */
const SHOTS = 'test-results/list-filters';

async function resultCount(page: import('@playwright/test').Page): Promise<number> {
  // the count line reads "12 résultats", or nothing when the list's empty state says there is none
  // nor is there a count while the page is still a skeleton
  await expect(page.locator('main [aria-busy="true"]').filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Recherche…' })).toHaveCount(0);
  const count = page.getByRole('status').filter({ hasText: /^\d+ résultats?$/ });
  if ((await count.count()) === 0) return 0;
  return Number(((await count.first().textContent()) ?? '').match(/\d+/)![0]);
}

test.describe('List filters', () => {
  test('/daos: accent-insensitive search kept in the URL, reset clears it', async ({ asRole }) => {
    const { page } = await asRole('ADMIN');
    await page.goto('/daos');
    const search = page.getByLabel('Recherche', { exact: true });

    await search.fill('etude');
    await expect(page).toHaveURL(/[?&]q=etude/);
    const plain = await resultCount(page);

    await search.fill('  ÉTUDE  ');
    await expect(page).toHaveURL(/[?&]q=%C3%89TUDE/);
    expect(await resultCount(page)).toBe(plain);

    await page.reload();
    await expect(page.getByLabel('Recherche', { exact: true })).toHaveValue('ÉTUDE');
    expect(await resultCount(page)).toBe(plain);
    await page.screenshot({ path: `${SHOTS}/daos-search.png`, fullPage: true });

    await page.getByLabel('Recherche', { exact: true }).fill('zzz-nothing-matches');
    const empty = page.getByRole('status').filter({ hasText: 'Aucun appel d’offres ne correspond' });
    await expect(empty).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/daos-no-match.png`, fullPage: true });
    await empty.getByRole('button', { name: 'Réinitialiser les filtres' }).click();
    await expect(page).toHaveURL(/\/daos$/);
    await expect(page.getByLabel('Recherche', { exact: true })).toHaveValue('');
  });

  test('/daos: follow-up filters narrow the list, add up, and come back from the URL', async ({ asRole }) => {
    const { page, context } = await asRole('ADMIN');
    // The counts are checked against the API itself (same token as the app), the controls through the UI
    const token = (await context.cookies()).find(c => c.name === 'token')?.value;
    expect(token).toBeTruthy();
    const total = async (query: string) => {
      const response = await page.request.get(`${API_URL}/projects/summary?pageSize=1&${query}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(response.ok()).toBe(true);
      return ((await response.json()) as { total: number }).total;
    };
    const sum = async (queries: string[]) => (await Promise.all(queries.map(total))).reduce((a, b) => a + b, 0);

    // a phase is the union of its stages; each filter narrows, and they add up
    const all = await total('stage=all');
    const preparation = await total('stage=PHASE_PREPARATION');
    expect(preparation).toBe(
      await sum(
        ['ELABORATION', 'EXAMEN_SM', 'VALIDATION_CE', 'VALIDATION_ESTIMATION_SB', 'READY_FOR_PUBLICATION'].map(
          s => `stage=${s}`
        )
      )
    );
    expect(await total('stage=PHASE_PASSATION')).toBe(
      await sum(['TENDERING', 'AWARDING', 'CONTRACTING'].map(s => `stage=${s}`))
    );
    const sm = await total('waitingFor=SM');
    expect(sm).toBeLessThanOrEqual(all);
    const smLate = await total('waitingFor=SM&situation=late');
    expect(smLate).toBeLessThanOrEqual(sm);
    expect(await total('situation=correction')).toBeLessThanOrEqual(await total('stage=ELABORATION'));

    // the controls write the URL, and the list shows what the API counts
    await page.goto('/daos');
    const pick = async (label: string, option: string | RegExp) => {
      await page.getByRole('combobox', { name: label }).click();
      await page.getByRole('option', { name: option }).click();
    };
    await pick('Étape', /^Préparation/);
    await expect(page).toHaveURL(/[?&]etape=PHASE_PREPARATION/);
    await expect.poll(() => resultCount(page)).toBe(preparation);
    await pick('Étape', 'Toutes les étapes');

    // one « Chez » filter: the holder (?chez=); the Admin has no « Vous (à traiter) » of its own
    const smHeld = await total('holder=SM');
    const smHeldLate = await total('holder=SM&situation=late');
    await pick('Chez', /^Service des marchés/);
    await expect(page).toHaveURL(/[?&]chez=SM/);
    await expect.poll(() => resultCount(page)).toBe(smHeld);
    // the situation is under « Plus de filtres »
    await page.getByRole('button', { name: 'Plus de filtres' }).click();
    await pick('Situation', 'Lancement en retard');
    await expect(page).toHaveURL(/[?&]situation=late/);
    await expect(page).toHaveURL(/[?&]chez=SM/); // added to the previous filter, not instead of it
    await expect.poll(() => resultCount(page)).toBe(smHeldLate);
    await page.screenshot({ path: `${SHOTS}/daos-follow-up.png`, fullPage: true });

    // « Plus de filtres » opens by itself when the URL holds one of its filters
    await page.goto('/daos?mode=AO');
    await expect(page.getByRole('combobox', { name: 'Mode de passation' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Plus de filtres' })).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/daos-more-filters.png`, fullPage: true });
  });

  test('/users: the account status filter keeps the rows in that state', async ({ asRole }) => {
    const { page, context } = await asRole('ADMIN');
    const token = (await context.cookies()).find(c => c.name === 'token')?.value;
    const total = async (status: string) => {
      const response = await page.request.get(`${API_URL}/users/page?pageSize=1&status=${status}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(response.ok()).toBe(true);
      return ((await response.json()) as { total: number }).total;
    };
    const active = await total('active');
    expect(active).toBeGreaterThan(0); // the signed-in admin at least

    await page.goto('/users');
    await page.getByRole('combobox', { name: 'Statut du compte' }).click();
    await page.getByRole('option', { name: 'Actif' }).click();
    await expect(page).toHaveURL(/[?&]statut=active/);
    await expect.poll(() => resultCount(page)).toBe(active);
    // an active account shows no state badge
    await expect(page.getByRole('table').getByText(/^(Désactivé|Verrouillé)$/)).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/users-status.png`, fullPage: true });
  });

  test('/users: the division list follows the direction, and a new direction clears the division', async ({
    asRole,
  }) => {
    const { page } = await asRole('ADMIN');
    await page.goto('/users');
    const directionBox = page.getByRole('combobox', { name: 'Direction' });
    const divisionBox = page.getByRole('combobox', { name: 'Division' });
    const optionCount = async () => {
      // wait for a real division, not only « Toutes les divisions »: the list can open before the divisions load
      await expect(
        page
          .getByRole('option')
          .filter({ hasNotText: /^Toutes les/ })
          .first()
      ).toBeVisible();
      const n = await page
        .getByRole('option')
        .filter({ hasNotText: /^Toutes les/ })
        .count();
      await page.keyboard.press('Escape');
      return n;
    };

    await divisionBox.click();
    const allDivisions = await optionCount();

    await directionBox.click();
    await page.getByRole('option', { name: 'DAF', exact: true }).click();
    await expect(page).toHaveURL(/[?&]direction=dir-daf/);
    await divisionBox.click();
    const dafDivisions = await optionCount();
    expect(dafDivisions).toBeGreaterThan(0);
    expect(dafDivisions).toBeLessThan(allDivisions);

    await divisionBox.click();
    await page
      .getByRole('option')
      .filter({ hasNotText: /^Toutes les/ })
      .first()
      .click();
    await expect(page).toHaveURL(/[?&]division=/);
    await page.screenshot({ path: `${SHOTS}/users-direction-division.png`, fullPage: true });

    // another direction: the DAF division no longer applies and is cleared in the same navigation
    await directionBox.click();
    await page
      .getByRole('option')
      .filter({ hasNotText: /^Toutes les|^DAF$/ })
      .first()
      .click();
    await expect(page).not.toHaveURL(/[?&]division=/);
    await expect(divisionBox).toHaveText('Toutes les divisions');

    await page
      .getByRole('button', { name: /Réinitialiser/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/users$/);
  });

  test('/users: role and search come back after a reload; the email is searchable', async ({ asRole }) => {
    const { page } = await asRole('ADMIN');
    await page.goto('/users');

    await page.getByRole('combobox', { name: 'Rôle' }).click();
    await page.getByRole('option', { name: /^ST/ }).first().click();
    await expect(page).toHaveURL(/[?&]role=ST/);
    await page.getByLabel('Recherche', { exact: true }).fill('@sigao.test');
    await expect(page).toHaveURL(/[?&]q=%40sigao.test/);
    const count = await resultCount(page);
    expect(count).toBeGreaterThan(0);

    await page.reload();
    await expect(page.getByLabel('Recherche', { exact: true })).toHaveValue('@sigao.test');
    expect(await resultCount(page)).toBe(count);
    await page.screenshot({ path: `${SHOTS}/users.png`, fullPage: true });
  });

  test('/projects-cadres: priority filter kept in the URL', async ({ asRole }) => {
    const { page } = await asRole('ADMIN');
    await page.goto('/projects-cadres?priorite=Moyenne');
    await expect(page.getByRole('combobox', { name: 'Priorité' })).toHaveText('Moyenne');
    await resultCount(page);
    await page.screenshot({ path: `${SHOTS}/projects.png`, fullPage: true });
  });

  test('/reports/delais: "En retard" filter kept in the URL', async ({ asRole }) => {
    const { page } = await asRole('ADMIN');
    await page.goto('/reports/delais?statut=retard');
    await expect(page.getByRole('combobox', { name: 'Avec un jalon' })).toHaveText('En retard');
    await resultCount(page);
    await page.screenshot({ path: `${SHOTS}/delais.png`, fullPage: true });
  });
  test('/overview: filters in the URL, and every count opens /daos with as many dossiers', async ({ asRole }) => {
    const { page } = await asRole('ADMIN');
    await page.goto('/overview');
    const table = page.getByRole('table');
    await expect(table.locator('tfoot')).toBeVisible();

    // a division's stage count opens /daos filtered the same way: the list has that many rows
    const stageLink = table.locator('tbody a[href*="etape="]').first();
    const expected = Number(((await stageLink.getAttribute('aria-label')) ?? '').match(/^\d+/)![0]);
    await stageLink.click();
    await expect(page).toHaveURL(/\/daos\?.*etape=/);
    expect(await resultCount(page)).toBe(expected);

    // the phase filter goes to the URL and keeps only its stages as columns; its total opens /daos' phase filter
    await page.goto('/overview');
    await expect(table.locator('tfoot')).toBeVisible();
    await page.getByLabel('Phase').click();
    await page.getByRole('option', { name: 'Passation du marché' }).click();
    await expect(page).toHaveURL(/phase=passation/);
    await expect(table.locator('thead tr').nth(1).locator('th')).toHaveCount(3);
    await page.screenshot({ path: `${SHOTS}/overview-phase.png`, fullPage: true });
    const totalLink = table.locator('tfoot a').first();
    if ((await totalLink.count()) > 0) {
      const total = Number(((await totalLink.getAttribute('aria-label')) ?? '').match(/^\d+/)![0]);
      await totalLink.click();
      await expect(page).toHaveURL(/etape=PHASE_PASSATION/);
      expect(await resultCount(page)).toBe(total);
    }

    // a reload keeps the filter; Réinitialiser clears it
    await page.goto('/overview?phase=passation');
    await expect(page.getByLabel('Phase')).toHaveText('Passation du marché');
    await page
      .getByRole('button', { name: /Réinitialiser/ })
      .first()
      .click();
    await expect(page).not.toHaveURL(/phase=/);
  });
});
