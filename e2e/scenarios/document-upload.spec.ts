import path from 'path';
import fs from 'fs';
import { test, expect } from '../helpers/session';
import { createDraftDaoViaUi } from '../helpers/dao';

/**
 * Document upload UI smoke test ("Documents du DAO").
 *
 * Independent check that the upload path works end-to-end through the general "Ajouter des documents" button:
 * file chooser → category detected from the file name (guessCategory: "cps" → CPS) → the file lands in its slot
 * and the required-pieces counter moves. The full journey spec fills each slot through its own button instead.
 */
test.describe('Document upload UI', () => {
  test('ST adds a file and its category is detected from the name', async ({ asRole }) => {
    const { page } = await asRole('ST');

    // ST creates a DAO in ELABORATION (only stage where ST can upload).
    await createDraftDaoViaUi(page);
    const section = page.getByTestId('dao-documents-v2').first();
    await expect(section.getByText('0 sur 4 pièces requises', { exact: false })).toBeVisible({ timeout: 20_000 });

    const chooser = page.waitForEvent('filechooser');
    await section.getByRole('button', { name: /Ajouter des documents/i }).click();
    await (await chooser).setFiles({
      name: 'cps-document.pdf',
      mimeType: 'application/pdf',
      buffer: fs.readFileSync(path.resolve(process.cwd(), 'e2e/fixtures/files/sample.pdf')),
    });

    await expect(section.getByText('cps-document.pdf', { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(section.getByRole('progressbar')).toHaveCount(0, { timeout: 20_000 });
    // detected as CPS: one of the four required pieces is now there, the other three are still missing
    await expect(section.getByText('1 sur 4 pièces requises', { exact: false })).toBeVisible();
    await expect(section.getByText('Manquant')).toHaveCount(3);
  });
});
