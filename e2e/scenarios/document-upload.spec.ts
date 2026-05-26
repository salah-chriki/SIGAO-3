import path from 'path';
import fs from 'fs';
import { test, expect } from '../helpers/session';
import { createDraftDaoViaUi } from '../helpers/dao';

/**
 * Document upload UI smoke test.
 *
 * Independent check that the upload component itself works end-to-end:
 * dropzone → pending row → category auto-detect → category override →
 * "Téléverser tout" → success toast.
 *
 * The full journey spec uses the upload helper to push fixed categories
 * through; this test specifically exercises the *auto-detect* heuristic
 * (filename containing "cps" → preset category "CPS") so it can catch
 * regressions in that path independently.
 */
test.describe('Document upload UI', () => {
  test('ST uploads a document and overrides its detected category', async ({ asRole }) => {
    const { page } = await asRole('ST');

    // ST creates a DAO in ELABORATION (only stage where ST can upload).
    await createDraftDaoViaUi(page);

    await page.getByRole('button', { name: /Ajouter de nouveaux documents/i }).click();

    // Filename "cps-document.pdf" should trigger the auto-detect to preset "CPS".
    const pdfPath = path.resolve(process.cwd(), 'e2e/fixtures/files/sample.pdf');
    await page.locator('input[type="file"]').setInputFiles({
      name: 'cps-document.pdf',
      mimeType: 'application/pdf',
      buffer: fs.readFileSync(pdfPath),
    });

    // Pending-upload row appears with name input #name-0 prefilled.
    const nameInput = page.locator('#name-0');
    await expect(nameInput).toBeVisible();
    await expect(nameInput).toHaveValue(/cps-document/i);

    // Walk up to the row's grid wrapper and grab the first combobox (category).
    const row = nameInput.locator('xpath=ancestor::div[contains(@class,"grid")][1]');
    const categoryTrigger = row.getByRole('combobox').first();
    await expect(categoryTrigger).toBeVisible();
    await expect(categoryTrigger).toHaveText(/CPS/); // auto-detected

    // Manually override to "RC".
    await categoryTrigger.click();
    await page.getByRole('option', { name: 'RC', exact: true }).click();
    await expect(categoryTrigger).toHaveText(/RC/);

    await page.getByRole('button', { name: /Téléverser tout/i }).click();

    await expect(page.getByText(/téléversé.*avec succès/i).first()).toBeVisible({
      timeout: 15_000,
    });
  });
});
