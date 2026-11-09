import path from 'path';
import fs from 'fs';
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../helpers/session';
import { createDraftDaoViaUi, consultAllDocumentsViaUi } from '../helpers/dao';
import { WCAG_TAGS } from '../helpers/a11y';

/**
 * "Documents du DAO" v2 (ux-audit phase 3), end to end on a stack with both flags on:
 *   API  DocumentManagement:DossierV2Enabled=true   web  NEXT_PUBLIC_DAO_DOCUMENTS_V2=1
 * Skipped when E2E_DAO_DOCUMENTS_V2=0 (v2 switched off).
 *
 * ST assembles the dossier slot by slot (Word + Excel files) → submits; SM reads by downloading → transmits;
 * CE reads each piece in the page preview, by keyboard → validates. axe (WCAG 2.1 A/AA) on the section: 0 violations.
 */
test.skip(process.env.E2E_DAO_DOCUMENTS_V2 === '0', 'v2 switched off on the API and the web app');

const SAMPLES = path.resolve(process.cwd(), 'e2e/fixtures/files/dossier-v2');
const file = (name: string, sample: string) => ({
  name,
  mimeType: sample.endsWith('.xlsx')
    ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  buffer: fs.readFileSync(path.join(SAMPLES, sample)),
});

async function expectNoAxeViolations(page: Page, section: Locator, label: string) {
  await page.waitForLoadState('networkidle').catch(() => {});
  const id = await section.getAttribute('data-testid');
  const results = await new AxeBuilder({ page }).include(`[data-testid="${id}"]`).withTags(WCAG_TAGS).analyze();
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`), label).toEqual([]);
}

async function addTo(page: Page, section: Locator, button: RegExp, files: ReturnType<typeof file>[]) {
  const chooser = page.waitForEvent('filechooser');
  await section.getByRole('button', { name: button }).click();
  await (await chooser).setFiles(files);
  for (const f of files) await expect(section.getByText(f.name, { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(section.getByRole('progressbar')).toHaveCount(0, { timeout: 20_000 });
}

test('Dossier v2: ST assembles, SM and CE read, CE validates', async ({ asRole }, testInfo) => {
  test.setTimeout(240_000);
  const shots = path.resolve(process.cwd(), '../ux-audit/screens/documents-v2');
  fs.mkdirSync(shots, { recursive: true });

  // ---------------- ST ----------------
  const { page: st } = await asRole('ST');
  const daoId = await test.step('ST creates a draft', () => createDraftDaoViaUi(st));
  const stSection = st.getByTestId('dao-documents-v2').first();

  await test.step('ST sees every required piece as missing', async () => {
    await expect(stSection.getByText('0 sur 4 pièces requises', { exact: false })).toBeVisible({ timeout: 20_000 });
    await expect(stSection.getByText('Manquant')).toHaveCount(4);
    await expectNoAxeViolations(st, stSection, 'ST empty dossier');
    await stSection.screenshot({ path: path.join(shots, 'st-empty.png') });
  });

  await test.step('ST fills each slot (Word) and adds a bordereau (Excel)', async () => {
    await addTo(st, stSection, /Ajouter l’avis/, [file('Avis_AO.docx', 'cps.docx')]);
    await addTo(st, stSection, /Ajouter le RC/, [file('RC_AO.docx', 'cps.docx')]);
    await addTo(st, stSection, /Ajouter le CPS/, [file('CPS_AO.docx', 'cps.docx')]);
    await expect(stSection.getByText(/Manque : Note de présentation\. Le DAO ne peut pas être soumis avant/)).toBeVisible();
    await addTo(st, stSection, /Ajouter la note/, [file('Note_de_presentation.docx', 'note.docx')]);
    await addTo(st, stSection, /Ajouter des documents/, [file('Bordereau_des_prix.xlsx', 'bordereau.xlsx')]);
    await expect(stSection.getByText('4 sur 4 pièces requises', { exact: false })).toBeVisible();
    await expect(stSection.getByText(/Le dossier est complet/)).toBeVisible();
    await expectNoAxeViolations(st, stSection, 'ST complete dossier');
    await stSection.screenshot({ path: path.join(shots, 'st-complete.png') });
  });

  await test.step('ST submits to the SM (server checks the pieces)', async () => {
    await st.getByRole('button', { name: /Soumettre pour validation/i }).click();
    await st.getByRole('dialog').getByRole('button', { name: 'Soumettre', exact: true }).click();
    await expect(st.getByText(/Validation SM/i).first()).toBeVisible({ timeout: 15_000 });
  });

  // ---------------- SM ----------------
  const { page: sm } = await asRole('SM');
  await test.step('SM reads by downloading, then transmits to the CE', async () => {
    await sm.goto(`/dao/${daoId}`);
    await consultAllDocumentsViaUi(sm);
    await sm.getByRole('button', { name: /Transmettre (à la|au) CE pour Validation/i }).click();
    await sm.locator('#dao-reference').fill(`V2/${Date.now().toString().slice(-6)}`);
    // the reference's uniqueness check runs after typing; the dialog refuses (and stays open) until it's done
    const dialog = sm.getByRole('dialog');
    await expect(async () => {
      await dialog.getByRole('button', { name: 'Transmettre au CE', exact: true }).click();
      await expect(dialog).toBeHidden({ timeout: 3_000 });
    }).toPass({ timeout: 20_000 });
    await expect(sm.getByRole('region', { name: 'Statut du dossier' })).toContainText('Validation CE', { timeout: 15_000 });
  });

  // ---------------- CE ----------------
  const { page: ce } = await asRole('CE');
  await ce.goto(`/dao/${daoId}`);
  await ce.getByRole('tab', { name: 'Dossier', exact: true }).click();
  const ceSection = ce.getByTestId('dao-documents-v2').first();

  await test.step('CE sees what is left to read; the optional Excel never blocks', async () => {
    await expect(ceSection.getByText('0 sur 4 documents lus')).toBeVisible({ timeout: 20_000 });
    await expect(ceSection.getByRole('button', { name: 'Lire Bordereau_des_prix.xlsx' })).toHaveCount(0);
    await expectNoAxeViolations(ce, ceSection, 'CE to read');
    await ceSection.screenshot({ path: path.join(shots, 'ce-to-read.png') });
  });

  await test.step('CE reads the CPS by keyboard: Word preview, read recorded, focus back on the row', async () => {
    const lire = ceSection.getByRole('button', { name: 'Lire CPS_AO.docx' });
    await lire.focus();
    await ce.keyboard.press('Enter');
    const dialog = ce.getByRole('dialog');
    await expect(dialog.locator('.docx-wrapper section').first()).toBeVisible({ timeout: 20_000 });
    await expect(dialog.getByText(/enregistré comme lu/)).toBeVisible();
    await expect(dialog.getByText('CAHIER DES PRESCRIPTIONS SPÉCIALES')).toBeVisible();
    await dialog.screenshot({ path: path.join(shots, 'ce-preview-word.png') });
    await ce.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(ce.locator(':focus')).toHaveAttribute('aria-label', /CPS_AO\.docx/);
    await expect(ceSection.getByText('1 sur 4 documents lus')).toBeVisible();
  });

  await test.step('CE opens the Excel bordereau: sheets as tabs, formatted amounts', async () => {
    await ceSection.getByRole('button', { name: 'Aperçu : Bordereau_des_prix.xlsx' }).click();
    const dialog = ce.getByRole('dialog');
    await expect(dialog.getByRole('tab')).toHaveCount(2, { timeout: 20_000 });
    // Lot 1's total, French notation (the thousands separator is a narrow no-break space)
    await expect(dialog.getByText(/^399\s300,00$/)).toBeVisible();
    await dialog.getByRole('tab', { name: /Lot 2/ }).click();
    await expect(dialog.getByText(/^466\s800,00$/)).toBeVisible();
    await dialog.screenshot({ path: path.join(shots, 'ce-preview-excel.png') });
    await ce.keyboard.press('Escape');
  });

  await test.step('CE reads the remaining pieces', async () => {
    for (const name of ['Avis_AO.docx', 'RC_AO.docx', 'Note_de_presentation.docx']) {
      await ceSection.getByRole('button', { name: `Lire ${name}` }).click();
      const dialog = ce.getByRole('dialog');
      await expect(dialog.getByText(/enregistré comme lu/)).toBeVisible({ timeout: 20_000 });
      await ce.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }
    await expect(ceSection.getByText('4 sur 4 documents lus')).toBeVisible();
    await expectNoAxeViolations(ce, ceSection, 'CE all read');
    await ceSection.screenshot({ path: path.join(shots, 'ce-all-read.png') });
  });

  await test.step('CE validates (server checks the reads)', async () => {
    await ce.getByRole('tab', { name: 'Action', exact: true }).click();
    await ce.getByRole('button', { name: /Valider l’appel d’offres/i }).click();
    await ce.getByRole('dialog').getByRole('button', { name: 'Valider l’appel d’offres', exact: true }).click();
    await expect(ce.getByRole('dialog')).toBeHidden({ timeout: 15_000 });
    await expect(ce.getByRole('region', { name: 'Statut du dossier' })).toContainText('Validation estimation SB', { timeout: 15_000 });
  });

  await test.step('mobile 375 px: the section fits, nothing inside it overflows', async () => {
    // (the DAO page itself overflows by a few px at 375: its phase cards, outside this component)
    await ce.setViewportSize({ width: 375, height: 812 });
    await ce.getByRole('tab', { name: 'Dossier', exact: true }).click();
    await expect(ceSection).toBeVisible();
    const overflow = await ceSection.evaluate(section => {
      const W = window.innerWidth;
      const box = section.getBoundingClientRect();
      const inner = [...section.querySelectorAll('*')].filter(el => el.getBoundingClientRect().right > W + 1);
      return { sectionRight: Math.round(box.right), inner: inner.length };
    });
    expect(overflow.sectionRight).toBeLessThanOrEqual(375);
    expect(overflow.inner).toBe(0);
    await ceSection.screenshot({ path: path.join(shots, 'ce-mobile.png') });
  });

  testInfo.annotations.push({ type: 'dao', description: daoId });
});
