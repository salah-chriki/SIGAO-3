import path from 'path';
import fs from 'fs';
import { expect, type Page } from '@playwright/test';

const PDF_FIXTURE_PATH = path.resolve(process.cwd(), 'e2e/fixtures/files/sample.pdf');

/** Document categories required at the ELABORATION stage. */
export type RequiredDocumentCategory = 'CPS' | 'RC' | 'Avis de l’appel d’offre';

/** Categories the upload helper can pick, including later-stage artifacts. */
export type UploadDocumentCategory = RequiredDocumentCategory | 'Accord du DG';

/**
 * Create a draft DAO via the UI (ST role flow).
 *
 * Fills the title, selects the first available project master (auto-fills the
 * launch date), fills the first lot's title and budget, saves, and waits for
 * the redirect to /dao/{id}. Returns the DAO id parsed from the URL.
 */
export async function createDraftDaoViaUi(
  page: Page,
  opts: { title?: string; lotTitle?: string; lotBudget?: string } = {},
): Promise<string> {
  const title = opts.title ?? `E2E ${Date.now()}`;
  const lotTitle = opts.lotTitle ?? 'Lot principal';
  const lotBudget = opts.lotBudget ?? '100000';

  await page.goto('/dao/new');

  await page.locator('#project-title').fill(title);

  await page.locator('#project-master').click();
  const firstOption = page.getByRole('option').first();
  await firstOption.waitFor({ state: 'visible' });
  await firstOption.click();

  await page.getByLabel(/Titre du lot/i).first().fill(lotTitle);
  await page.getByLabel(/Montant estimé/i).first().fill(lotBudget);

  const saveDraft = page.getByRole('button', { name: /Enregistrer en brouillon/i });
  await expect(saveDraft).toBeEnabled({ timeout: 10_000 });
  await saveDraft.click();

  // Wait for the redirect to /dao/{id} (not /dao/new).
  await expect(page).toHaveURL(/\/dao\/(?!new(?:$|\?|#))[^/?#]+/, { timeout: 20_000 });

  const match = page.url().match(/\/dao\/([^/?#]+)/);
  if (!match || match[1] === 'new') {
    throw new Error(`Could not parse DAO id from URL: ${page.url()}`);
  }
  return match[1];
}

/**
 * Upload one document through the dropzone UI:
 *   dropzone open → drop file → override category → "Téléverser tout" → toast.
 *
 * After a successful upload the row stays around with a disabled category
 * combobox. We click "Nettoyer" first so each call reuses index 0.
 */
export async function uploadDocumentViaUi(
  page: Page,
  opts: { fileName: string; category: UploadDocumentCategory },
): Promise<void> {
  // Open the "add" panel if it isn't already (button is a toggle).
  const dropzoneLabel = page.getByText(/Glissez-déposez ou cliquez pour téléverser/i);
  if (!(await dropzoneLabel.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: /Ajouter de nouveaux documents/i }).click();
    await expect(dropzoneLabel).toBeVisible();
  }

  // Clear any previously completed rows so the new pending row lands at #name-0.
  const nettoyer = page.getByRole('button', { name: /Nettoyer/i });
  if (await nettoyer.isVisible().catch(() => false)) {
    await nettoyer.click();
  }

  await page.locator('input[type="file"]').setInputFiles({
    name: opts.fileName,
    mimeType: 'application/pdf',
    buffer: fs.readFileSync(PDF_FIXTURE_PATH),
  });

  // Override the category via the Radix select on the new pending row.
  const nameInput = page.locator('#name-0');
  await expect(nameInput).toBeVisible();
  const row = nameInput.locator('xpath=ancestor::div[contains(@class,"grid")][1]');
  const categoryTrigger = row.getByRole('combobox').first();
  await expect(categoryTrigger).toBeEnabled();

  await categoryTrigger.click();
  await page.getByRole('option', { name: opts.category, exact: true }).click();
  await expect(categoryTrigger).toHaveText(new RegExp(escapeRegex(opts.category)));

  await page.getByRole('button', { name: /Téléverser tout/i }).click();
  await expect(page.getByText(/téléversé.*avec succès/i).first()).toBeVisible({
    timeout: 15_000,
  });
}

/**
 * Switch to the "Détails de l'Appel d'Offres" tab and click the Download
 * button for every document, then switch back to "Actions Contextuelles".
 *
 * Each successful download fires `markAsConsulted` in the document list which
 * lifts the consultation half of phase gating. The download event is consumed
 * by Playwright — nothing actually lands on disk.
 */
export async function consultAllDocumentsViaUi(page: Page): Promise<void> {
  await page.getByRole('tab', { name: /Détails de l'Appel d'Offres/i }).click();

  const downloadButtons = page.getByRole('button', { name: /^Télécharger / });
  await expect(downloadButtons.first()).toBeVisible({ timeout: 10_000 });

  const count = await downloadButtons.count();
  if (count === 0) {
    throw new Error('No download buttons found — documents may not be rendered yet');
  }

  for (let i = 0; i < count; i++) {
    const downloadPromise = page.waitForEvent('download');
    await downloadButtons.nth(i).click();
    const dl = await downloadPromise;
    await dl.delete().catch(() => undefined);
  }

  await page.getByRole('tab', { name: /Actions Contextuelles/i }).click();
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
