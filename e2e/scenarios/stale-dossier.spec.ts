import { test, expect } from '../helpers/session';
import { createDraftDaoViaUi, uploadDocumentViaUi } from '../helpers/dao';

/**
 * Two people (or two tabs) on the same dossier: the one who saves second must not overwrite the first.
 *
 * The page holds the dossier as it read it. The dossier is then changed behind its back, the way another user's
 * save would, and the ST submits from the now outdated screen. Expected: the API refuses (409 STALE_DOSSIER), the
 * page says so in French, nothing is overwritten, the screen is refreshed, and the same action then succeeds.
 */
test('a decision made from an outdated screen is refused, explained, and can be redone', async ({ asRole }) => {
  test.setTimeout(120_000);
  const { page } = await asRole('ST');

  const id = await createDraftDaoViaUi(page, { title: `E2E concurrence ${Date.now()}` });
  await uploadDocumentViaUi(page, { fileName: 'cps.pdf', category: 'CPS' });
  await uploadDocumentViaUi(page, { fileName: 'rc.pdf', category: 'RC' });
  await uploadDocumentViaUi(page, { fileName: 'avis.pdf', category: 'Avis de l’appel d’offre' });
  await uploadDocumentViaUi(page, { fileName: 'note.docx', category: 'Note de présentation' });

  // Someone else saves the dossier (same session cookie, another "tab"): the screen above is now outdated
  const read = await page.request.get(`/api/projects/${id}/full`);
  expect(read.ok()).toBe(true);
  const dossier = await read.json();
  expect(typeof dossier.rowVersion).toBe('string');
  const elsewhere = await page.request.patch(`/api/projects/${id}`, {
    data: { ...dossier, dao: { ...dossier.dao, description: 'Modifié depuis un autre poste' }, history: [] },
  });
  expect(elsewhere.status()).toBe(204);

  await page.getByRole('button', { name: /Soumettre pour validation/i }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Soumettre au Service Marché$/ }).click();

  // refused and explained; the other save is intact and the dossier has not moved
  await expect(page.getByText(/modifié entre-temps/i).first()).toBeVisible({ timeout: 15_000 });
  const after = await (await page.request.get(`/api/projects/${id}/full`)).json();
  expect(after.dao.stage).toBe('ELABORATION');
  expect(after.dao.description).toBe('Modifié depuis un autre poste');

  // the dossier was re-read after the refusal: the same action, made knowingly this time, goes through
  const dialog = page.getByRole('dialog');
  if (await dialog.isVisible().catch(() => false)) {
    const cancel = dialog.getByRole('button', { name: /Annuler|Fermer/i }).first();
    if (await cancel.isVisible().catch(() => false)) await cancel.click();
  }
  await page.getByRole('button', { name: /Soumettre pour validation/i }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Soumettre au Service Marché$/ }).click();
  await expect
    .poll(async () => (await (await page.request.get(`/api/projects/${id}/full`)).json()).dao.stage, { timeout: 20_000 })
    .toBe('VALIDATION_SM');
  // (The draft form keeps what this user typed, so this second, deliberate submit applies the form's own values:
  // the protection is that the first one was refused and explained, not that the form is reset.)
});
