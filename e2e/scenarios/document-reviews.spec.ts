import path from 'path';
import fs from 'fs';
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../helpers/session';
import { approveAllDocumentsViaUi, createDraftDaoViaUi } from '../helpers/dao';
import { WCAG_TAGS } from '../helpers/a11y';

/**
 * Per-version reviews (document versions, step 5), end to end: the SM reads the dossier, rejects the CPS with a motif
 * (« Transmettre » waits, « Retourner » is the way), the ST sees the motif, replaces the file and answers, the SM
 * finds version 2 « en attente d'examen » and approves it. Badges carry an icon and a label, never colour alone;
 * axe (WCAG 2.1 A/AA) finds nothing on the section and the dialogs.
 */
test.skip(process.env.E2E_DAO_DOCUMENTS_V2 === '0', 'v2 switched off on the API and the web app');

const SAMPLES = path.resolve(process.cwd(), 'e2e/fixtures/files/dossier-v2');
const docx = (name: string) => ({
  name,
  mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  buffer: fs.readFileSync(path.join(SAMPLES, 'cps.docx')),
});
const shots = path.resolve(process.cwd(), process.env.E2E_SHOTS_DIR ?? '../ux-audit/screens/document-reviews');

async function axe(page: Page, target: string, label: string) {
  const results = await new AxeBuilder({ page }).include(target).withTags(WCAG_TAGS).analyze();
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`), label).toEqual([]);
}

async function add(page: Page, section: Locator, button: RegExp, name: string) {
  const chooser = page.waitForEvent('filechooser');
  await section.getByRole('button', { name: button }).click();
  await (await chooser).setFiles([docx(name)]);
  await expect(section.getByText(name, { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(section.getByRole('progressbar')).toHaveCount(0, { timeout: 20_000 });
}

async function downloadAll(page: Page, section: Locator) {
  const buttons = section.getByRole('button', { name: /^Télécharger / });
  for (let i = 0; i < (await buttons.count()); i++) {
    const download = page.waitForEvent('download');
    await buttons.nth(i).click();
    await (await download).delete().catch(() => undefined);
  }
}

test('Reviews: the SM rejects the CPS, the ST answers with version 2, the SM approves it', async ({ asRole }) => {
  test.setTimeout(240_000);
  fs.mkdirSync(shots, { recursive: true });

  const { page: st } = await asRole('ST');
  const daoId = await createDraftDaoViaUi(st);
  const stSection = st.getByTestId('dao-documents-v2').first();
  await add(st, stSection, /Ajouter l’avis/, 'Avis.docx');
  await add(st, stSection, /Ajouter le RC/, 'RC.docx');
  await add(st, stSection, /Ajouter le CPS/, 'CPS.docx');
  await add(st, stSection, /Ajouter la note/, 'Note.docx');
  await st.getByRole('button', { name: /Soumettre pour validation/i }).click();
  await st.getByRole('dialog').getByRole('button', { name: 'Soumettre au Service Marché', exact: true }).click();
  await expect(st.getByText(/Examen SM|Validation SM/i).first()).toBeVisible({ timeout: 15_000 });

  const { page: sm } = await asRole('SM');
  await sm.goto(`/dao/${daoId}`);
  await sm.getByRole('tab', { name: /^Documents/ }).click();
  const smSection = sm.getByTestId('dao-documents-v2').first();

  await test.step('SM: every piece « en attente d’examen » until read and decided', async () => {
    await expect(smSection.getByText('En attente d’examen')).toHaveCount(4, { timeout: 20_000 });
    await expect(smSection.getByText(/0 sur 4 pièces examinées/)).toBeVisible();
    await expect(smSection.getByRole('button', { name: /^Décider : / })).toHaveCount(0); // nothing read yet
    await downloadAll(sm, smSection);
    await expect(smSection.getByRole('button', { name: /^Décider : / })).toHaveCount(4, { timeout: 15_000 });
    await axe(sm, '[data-testid="dao-documents-v2"]', 'SM pending');
    await smSection.screenshot({ path: path.join(shots, 'sm-pending.png') });
  });

  await test.step('SM rejects the CPS with a motif, approves the rest', async () => {
    await smSection.getByRole('button', { name: 'Décider : CPS.docx' }).click();
    const dialog = sm.getByRole('dialog');
    await dialog.getByRole('radio', { name: /^Non conforme/ }).check();
    await dialog.getByRole('textbox', { name: /^Motif/ }).fill('Le délai d’exécution du lot 1 manque.');
    await dialog.getByRole('textbox', { name: /Référence/ }).fill('CPS, art. 5');
    await axe(sm, '[role="dialog"]', 'decision dialog');
    await dialog.screenshot({ path: path.join(shots, 'sm-decision-dialog.png') });
    await dialog.getByRole('button', { name: /Enregistrer la décision/ }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });
    await approveAllDocumentsViaUi(sm);
    await expect(smSection.getByText('Non conforme', { exact: true })).toBeVisible();
    await expect(smSection.getByText('Conforme', { exact: true })).toHaveCount(3);
    await expect(smSection.getByText(/renvoyez le dossier pour correction/).first()).toBeVisible();
    await axe(sm, '[data-testid="dao-documents-v2"]', 'SM decided');
    await smSection.screenshot({ path: path.join(shots, 'sm-decided.png') });
  });

  await test.step('SM: « Transmettre » waits, « Retourner » sends the dossier back', async () => {
    await sm.getByRole('tab', { name: /^Action/ }).click();
    await expect(sm.getByRole('button', { name: /Transmettre au CE pour validation/i })).toBeDisabled();
    await sm.screenshot({ path: path.join(shots, 'sm-action-blocked.png'), fullPage: false });
    await sm.getByRole('button', { name: /Retourner au ST pour corrections/ }).click();
    const dialog = sm.getByRole('dialog');
    await dialog.getByRole('textbox').first().fill('Voir le motif sur le CPS.');
    await dialog.getByRole('button', { name: 'Retourner au ST', exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(sm.getByText(/Élaboration/).first()).toBeVisible({ timeout: 15_000 });
  });

  await test.step('ST sees the motif, replaces the CPS and answers', async () => {
    await st.goto(`/dao/${daoId}`);
    await st.getByRole('tab', { name: /^Documents/ }).click();
    const section = st.getByTestId('dao-documents-v2').first();
    await expect(section.getByText('Le délai d’exécution du lot 1 manque.')).toBeVisible({ timeout: 20_000 });
    await expect(section.getByText(/Déposez une nouvelle version/)).toBeVisible();
    await section.screenshot({ path: path.join(shots, 'st-motif.png') });

    // the next version is uploaded from the point itself, no menu to find
    const chooser = st.waitForEvent('filechooser');
    await section.getByRole('button', { name: 'Déposer une nouvelle version', exact: true }).click();
    await (await chooser).setFiles([docx('CPS_v2.docx')]);
    await expect(section.getByText('Version 2')).toBeVisible({ timeout: 20_000 });
    await section.getByRole('button', { name: 'Répondre' }).click();
    await section.getByRole('textbox', { name: /Ce qui a été corrigé/ }).fill('Délai ajouté à l’article 5.');
    await section.getByRole('button', { name: /Enregistrer la réponse/ }).click();
    await expect(section.getByText('Le délai d’exécution du lot 1 manque.')).toHaveCount(0, { timeout: 10_000 });
    await axe(st, '[data-testid="dao-documents-v2"]', 'ST answered');

    await st.getByRole('tab', { name: /^Action/ }).click();
    await st.getByRole('button', { name: /Soumettre pour validation/i }).click();
    await st.getByRole('dialog').getByRole('button', { name: 'Soumettre au Service Marché', exact: true }).click();
    await expect(st.getByText(/Examen SM|Validation SM/i).first()).toBeVisible({ timeout: 15_000 });
  });

  await test.step('SM: version 2 starts « en attente », the others keep « Conforme »; history lists both versions', async () => {
    await sm.goto(`/dao/${daoId}`);
    await sm.getByRole('tab', { name: /^Documents/ }).click();
    await expect(smSection.getByText('En attente d’examen')).toHaveCount(1, { timeout: 20_000 });
    await expect(smSection.getByText('Conforme', { exact: true })).toHaveCount(3);

    await smSection.getByRole('button', { name: 'Historique de CPS.docx' }).click();
    const dialog = sm.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Versions' })).toBeVisible({ timeout: 15_000 });
    await expect(dialog.getByText(/^Version 1/).first()).toBeVisible({ timeout: 15_000 });
    await expect(dialog.getByText('Remplacée', { exact: true })).toBeVisible();
    // folded: proof for a dispute, noise otherwise
    await dialog.getByText('Empreinte SHA-256').first().click();
    await expect(dialog.getByText(/^[0-9A-F]{64}$/i).first()).toBeVisible();
    await axe(sm, '[role="dialog"]', 'versions');
    await dialog.screenshot({ path: path.join(shots, 'sm-versions.png') });
    await sm.keyboard.press('Escape');

    await downloadAll(sm, smSection);
    await approveAllDocumentsViaUi(sm);
    await expect(smSection.getByText(/4 sur 4 pièces examinées/)).toBeVisible();
    await sm.getByRole('tab', { name: /^Action/ }).click();
    await expect(sm.getByRole('button', { name: /Transmettre au CE pour validation/i })).toBeEnabled();
  });
});

test('Archive: a closed dossier shows its archive, the manifest and an intact check', async ({ asRole }) => {
  const projectId = process.env.E2E_ARCHIVED_DAO_ID;
  test.skip(!projectId, 'set E2E_ARCHIVED_DAO_ID to a dossier past contractualisation');
  fs.mkdirSync(shots, { recursive: true });
  const { page } = await asRole('ADMIN');
  await page.goto(`/dao/${projectId}`);
  await page.getByRole('tab', { name: /^Documents/ }).click();
  const archive = page.getByRole('region', { name: /Dossier archivé/ });
  await expect(archive).toBeVisible({ timeout: 20_000 });
  await expect(archive.getByText(/SHA-256 : [0-9A-F]{64}/)).toBeVisible();
  await archive.getByRole('button', { name: /Vérifier l’intégrité/ }).click();
  await expect(archive.getByText(/Intègre|problème/)).toBeVisible({ timeout: 20_000 });
  await axe(page, '[aria-labelledby="dao-archive-title"]', 'archive panel');
  await archive.screenshot({ path: path.join(shots, 'archive-panel.png') });
  const download = page.waitForEvent('download');
  await archive.getByRole('button', { name: /Manifeste/ }).click();
  expect((await download).suggestedFilename()).toMatch(/^sigao-archive-.*\.json$/);
});
