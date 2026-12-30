import path from 'path';
import fs from 'fs';
import { expect, type Page } from '@playwright/test';

const PDF_FIXTURE_PATH = path.resolve(process.cwd(), 'e2e/fixtures/files/sample.pdf');
const WORD_FIXTURE_PATH = path.resolve(process.cwd(), 'e2e/fixtures/files/dossier-v2/note.docx');

/** Document categories required at the ELABORATION stage (the Note de présentation too). */
export type RequiredDocumentCategory = 'CPS' | 'RC' | 'Avis de l’appel d’offre' | 'Note de présentation';

/** Categories the upload helper can pick, including later-stage artifacts. */
export type UploadDocumentCategory = RequiredDocumentCategory | 'Note de présentation' | 'Accord du DG';

/**
 * Create a draft DAO via the UI (ST role flow).
 *
 * Fills the title, selects the first available project master (auto-fills the
 * launch date), fills the first lot’s title and budget, saves, and waits for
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

/** "Documents du DAO": the add button of each slot of the dossier (empty slot). */
const ADD_LABEL: Record<UploadDocumentCategory, RegExp> = {
  CPS: /Ajouter le CPS/,
  RC: /Ajouter le RC/,
  'Avis de l’appel d’offre': /Ajouter l’avis/,
  'Note de présentation': /Ajouter la note/,
  // no slot while empty: added through the general button, the file name decides the category (guessCategory)
  'Accord du DG': /Ajouter des documents/,
};

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/**
 * Upload one document into its slot of the "Documents du DAO" section:
 * slot button → file chooser → the file is listed and the upload progress is gone.
 * A `.docx` fileName sends the Word sample, anything else the PDF sample.
 */
export async function uploadDocumentViaUi(
  page: Page,
  opts: { fileName: string; category: UploadDocumentCategory },
): Promise<void> {
  const section = page.getByTestId('dao-documents-v2').first();
  const isWord = opts.fileName.toLowerCase().endsWith('.docx');
  const sample = isWord ? WORD_FIXTURE_PATH : PDF_FIXTURE_PATH;

  const chooser = page.waitForEvent('filechooser');
  await section.getByRole('button', { name: ADD_LABEL[opts.category] }).click();
  await (await chooser).setFiles({
    name: opts.fileName,
    mimeType: isWord ? DOCX_MIME : 'application/pdf',
    buffer: fs.readFileSync(sample),
  });

  await expect(section.getByText(opts.fileName, { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(section.getByRole('progressbar')).toHaveCount(0, { timeout: 20_000 });
}

/**
 * Switch to the "Documents" tab and click the Download
 * button for every document, then switch back to "Action".
 *
 * Each successful download fires `markAsConsulted` in the document list which
 * lifts the consultation half of phase gating. The download event is consumed
 * by Playwright — nothing actually lands on disk.
 */
export async function consultAllDocumentsViaUi(page: Page): Promise<void> {
  await page.getByRole('tab', { name: /^Documents/ }).click();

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

  // per-version reviews (document versions, step 5): a validator decides on each piece before moving the DAO on.
  // The workflow specs approve everything; the review screens have their own spec (document-reviews.spec.ts).
  await approveAllDocumentsViaUi(page);

  // "Action", or "Action (à vous d’agir)" once the reads make it the user's turn
  await page.getByRole('tab', { name: /^Action/ }).click();
}

/** Decides « Conforme » on every piece the user may decide on (after reading it), in the Documents section. */
export async function approveAllDocumentsViaUi(page: Page): Promise<void> {
  const decide = page.getByRole('button', { name: /^Décider : / });
  // the reviews load after the documents: give the first button a moment, then work through them
  await decide.first().waitFor({ state: 'visible', timeout: 5_000 }).catch(() => undefined);
  while ((await decide.count()) > 0) {
    // follow this piece's own button: the total can still grow while the last reads are being recorded
    const name = (await decide.first().getAttribute('aria-label'))!;
    const button = page.getByRole('button', { name, exact: true });
    await button.click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: /^Conforme(?! avec)/ }).check();
    await dialog.getByRole('button', { name: /Enregistrer la décision/ }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });
    await expect(button).toHaveCount(0, { timeout: 10_000 });
  }
}
