import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../helpers/session';
import {
  consultAllDocumentsViaUi,
  createDraftDaoViaUi,
  uploadDocumentViaUi,
} from '../helpers/dao';

/**
 * Full DAO lifecycle journey through the UI — no API seeds, no shortcuts.
 *
 * One real user story drives the system from "create draft DAO" all the way
 * through to "Ordre de Service issued", across four role handoffs:
 *
 *   ST   creates the draft, uploads CPS + RC + Avis + Note de présentation, submits for validation
 *   SM   consults the documents, transmits to the CE
 *   CE   consults the documents, validates
 *   SB   consults the documents, validates the estimation (→ READY_FOR_PUBLICATION)
 *   SM   signs, uploads the DG agreement, publishes, transmits to the commission (→ TENDERING)
 *   SM   closes bidding (→ AWARDING)
 *   SM   awards the lot, passes to contractualization (→ CONTRACTING)
 *   SM   signs as titulaire
 *   ST   signs technically
 *   SM   approves the market
 *   SB   approves the budget engagement
 *   SM   notifies, confirms handover, confirms guarantee, issues OS
 *
 * The test is intentionally long. If it breaks, the failing `test.step()`
 * tells you exactly which stage transition regressed.
 */

/**
 * The button that confirms a dialog: the last one that is neither "Annuler" nor the close cross. The dialogs' own
 * labels say what they do ("Transmettre au CE", "Confirmer la remise"…) and change with the copy; their place does not.
 */
const primary = (dialog: Locator) =>
  dialog.getByRole('button').filter({ hasNotText: /^(Annuler|Fermer|Close)$/ }).last();

/** Clicks and waits for the server to have saved (a server action of the page): the page behind an open dialog is hidden, so it proves nothing. */
const clickAndSave = async (page: Page, button: Locator) => {
  const saved = page.waitForResponse(r => r.request().method() === 'POST' && /^\/dao\/[^/]+$/.test(new URL(r.url()).pathname));
  await button.click();
  expect((await saved).ok()).toBe(true);
};

test('Full DAO journey: ST draft → SM/CE/SB handoffs → Ordre de Service', async ({
  asRole,
}) => {
  // ~20 sequential UI steps across 4 roles. The global 60s per-test timeout
  // isn’t enough — bump to 3 minutes so we don’t race natural backend latency.
  test.setTimeout(180_000);

  // ============================================================
  // ST: create draft, upload required documents, submit
  // ============================================================
  const stSession = await asRole('ST');
  const stPage = stSession.page;

  await test.step('ST creates a draft DAO', async () => {
    const id = await createDraftDaoViaUi(stPage);
    expect(id).toBeTruthy();
  });

  const daoId = stPage.url().match(/\/dao\/([^/?#]+)/)![1];

  await test.step('ST uploads the CPS document', async () => {
    await uploadDocumentViaUi(stPage, { fileName: 'cps.pdf', category: 'CPS' });
  });

  await test.step('ST uploads the RC document', async () => {
    await uploadDocumentViaUi(stPage, { fileName: 'rc.pdf', category: 'RC' });
  });

  await test.step('ST uploads the Avis de l’appel d’offre document', async () => {
    await uploadDocumentViaUi(stPage, {
      fileName: 'avis.pdf',
      category: 'Avis de l’appel d’offre',
    });
  });

  await test.step('ST uploads the Note de présentation document', async () => {
    await uploadDocumentViaUi(stPage, { fileName: 'note.docx', category: 'Note de présentation' });
  });

  await test.step('ST submits the DAO for SM validation', async () => {
    await stPage.getByRole('button', { name: /Soumettre pour validation/i }).click();
    await primary(stPage.getByRole('dialog')).click();

    await expect(
      stPage.getByText(/EXAMEN_SM|Validation SM|Examen SM|En attente/i).first(),
    ).toBeVisible({ timeout: 15_000 });
  });

  // ============================================================
  // SM: consult, transmit to CE
  // ============================================================
  const smSession = await asRole('SM');
  const smPage = smSession.page;

  await test.step('SM opens the DAO and consults each required document', async () => {
    await smPage.goto(`/dao/${daoId}`);
    await consultAllDocumentsViaUi(smPage);
  });

  await test.step('SM transmits the DAO to the CE', async () => {
    await smPage
      .getByRole('button', { name: /Transmettre (à la|au) CE pour Validation/i })
      .click();
    await smPage.locator('#dao-reference').fill(`E2E/${Date.now().toString().slice(-4)}`);
    // The dialog checks that the reference is free before it accepts (a short request): a click made while that
    // check is running is answered « Vérification de la référence en cours », so click until the dialog closes.
    await expect(async () => {
      await primary(smPage.getByRole('dialog')).click();
      await expect(smPage.getByRole('dialog')).toBeHidden({ timeout: 3_000 });
    }).toPass({ timeout: 20_000 });

    // Fail fast if phase gating blocked the transition: the app toasts an
    // "Avertissement" and keeps the transmit button visible. Surfacing the
    // toast here pins the regression to the SM step instead of leaking into
    // the CE step.
    const gatingWarning = smPage.getByText(
      /Veuillez consulter|consulter tous les documents/i,
    );
    expect(
      await gatingWarning.isVisible().catch(() => false),
      'SM transmit was blocked by consultation gating — DAO did NOT advance to VALIDATION_CE.',
    ).toBe(false);

    await expect(
      smPage.getByRole('button', { name: /Transmettre (à la|au) CE pour Validation/i }),
    ).toBeHidden({ timeout: 15_000 });
  });

  // ============================================================
  // CE: consult, validate
  // ============================================================
  const ceSession = await asRole('CE');
  const cePage = ceSession.page;

  await test.step('CE opens the DAO and consults each required document', async () => {
    await cePage.goto(`/dao/${daoId}`);
    await consultAllDocumentsViaUi(cePage);
  });

  await test.step('CE validates the DAO', async () => {
    await cePage.getByRole('button', { name: /Valider l’appel d’offres/i }).click();
    await primary(cePage.getByRole('dialog')).click();

    await expect(
      cePage.getByRole('button', { name: /Valider l’appel d’offres/i }),
    ).toBeHidden({ timeout: 15_000 });
  });

  // ============================================================
  // SB: validate the estimation (VALIDATION_ESTIMATION_SB → READY_FOR_PUBLICATION)
  // ============================================================
  const sbSession = await asRole('SB');
  const sbPage = sbSession.page;

  await test.step('SB opens the DAO and consults each required document', async () => {
    await sbPage.goto(`/dao/${daoId}`);
    await consultAllDocumentsViaUi(sbPage);
  });

  await test.step('SB validates the estimation', async () => {
    const validate = sbPage.getByRole('button', { name: /Valider l’estimation/i });
    await expect(validate).toBeVisible({ timeout: 15_000 });
    await validate.click();

    const dialog = sbPage.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const confirm = primary(dialog);
    await expect(confirm).toBeEnabled({ timeout: 5_000 });
    await confirm.click();

    await expect(validate).toBeHidden({ timeout: 15_000 });
  });

  // ============================================================
  // SM (back): re-consult, sign, publish, transmit to commission → TENDERING
  // ============================================================
  await test.step('SM reopens the DAO and re-consults the documents', async () => {
    await smPage.goto(`/dao/${daoId}`);
    await consultAllDocumentsViaUi(smPage);
  });

  await test.step('SM signs the DAO', async () => {
    await smPage.getByRole('button', { name: /Signer l’Appel d’Offres/i }).click();
    await primary(smPage.getByRole('dialog')).click();
  });

  await test.step('SM uploads the DG agreement (required before publication)', async () => {
    await smPage.getByRole('tab', { name: /^Documents/ }).click();
    await uploadDocumentViaUi(smPage, { fileName: 'accord-dg.pdf', category: 'Accord du DG' });
    await smPage.getByRole('tab', { name: /^Action/ }).click();
  });

  await test.step('SM publishes the DAO', async () => {
    await smPage.getByRole('button', { name: /Publier l’Appel d’Offres/i }).click();
    await primary(smPage.getByRole('dialog')).click();
  });

  await test.step('SM transmits the DAO to the commission (stage → TENDERING)', async () => {
    await smPage.getByRole('button', { name: /Transmettre à la commission/i }).click();
    await primary(smPage.getByRole('dialog')).click();

    await expect(
      smPage.getByRole('button', { name: /Clôturer et Passer à l’Attribution/i }),
    ).toBeVisible({ timeout: 15_000 });
  });

  // ============================================================
  // SM: TENDERING → AWARDING → CONTRACTING
  // ============================================================
  await test.step('SM closes the bidding period (stage → AWARDING)', async () => {
    await smPage
      .getByRole('button', { name: /Clôturer et Passer à l’Attribution/i })
      .click();
    await primary(smPage.getByRole('dialog')).click();

    await expect(
      smPage.getByRole('button', { name: /Ajouter l’attributaire/i }).first(),
    ).toBeVisible({ timeout: 15_000 });
  });

  await test.step('SM awards the lot to a winning bidder', async () => {
    await smPage
      .getByRole('button', { name: /Ajouter l’attributaire/i })
      .first()
      .click();

    const dialog = smPage.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Scope all form interactions to the dialog so we don’t collide with
    // matching ids elsewhere in the page.
    await dialog.locator('#company-name').fill('Entreprise Test E2E');
    // ICE must be exactly 15 digits.
    await dialog.locator('#tax-id').fill('001234567000089');
    await dialog.locator('#bid-amount').fill('95000');
    await dialog.locator('#execution-timeframe').fill('60');
    // Bid amount stays below 1 000 000 MAD so visa is NOT required later.

    const submit = primary(dialog);
    await expect(submit).toBeEnabled({ timeout: 5_000 });
    await submit.click();

    // The dialog closes only after the PATCH + project-store refetch.
    await expect(dialog).toBeHidden({ timeout: 20_000 });

    // Anchor the badge assertion to the lot’s row.
    const lotRow = smPage.getByRole('row', { name: /Lot principal/i });
    await expect(lotRow.getByText(/Attribué/i)).toBeVisible({ timeout: 20_000 });
  });

  await test.step('SM passes the DAO to contractualization (stage → CONTRACTING)', async () => {
    const goContract = smPage.getByRole('button', {
      name: /Passer à la contractualisation/i,
    });
    await expect(goContract).toBeEnabled({ timeout: 10_000 });
    await goContract.click();

    const dialog = smPage.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const confirm = primary(dialog);
    await expect(confirm).toBeEnabled({ timeout: 5_000 });
    await confirm.click();

    // Progressive assertions: dialog gone → AWARDING button gone →
    // contracting card present → first per-market action button visible.
    await expect(dialog).toBeHidden({ timeout: 20_000 });
    await expect(
      smPage.getByRole('button', { name: /Passer à la contractualisation/i }),
    ).toBeHidden({ timeout: 15_000 });
    await expect(
      smPage.getByText(/Suivi de la contractualisation/i),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      smPage.getByRole('button', { name: /Enregistrer la signature du titulaire/i }).first(),
    ).toBeVisible({ timeout: 20_000 });
  });

  // ============================================================
  // CONTRACTING — sequential signature/approval chain.
  //
  // Order (each next button is frontend-gated on prior contract state):
  //   1. SM   Signature du titulaire        (signedByHolder)
  //   2. ST   Signature Technique           (signedByST)
  //   3. SM   Approbation Marché            (marketApproved)
  //   4. SB   Engagement Budgétaire         (budgetApproved)
  //      Visa is skipped — only required when total awarded ≥ 1 000 000 MAD.
  //   5. SM   Notification au Prestataire   (approvalNotified)
  //   6. SM   Remise du Marché              (prestataireSigned)
  //   7. SM   Dépôt Caution Définitive      (finalGuaranteeUrl)
  //   8. SM   Ordre de Service              (serviceOrderUrl, market → EXECUTION)
  // ============================================================

  await test.step('SM signs the market on behalf of the holder', async () => {
    await smPage
      .getByRole('button', { name: /Enregistrer la signature du titulaire/i })
      .first()
      .click();

    const dialog = smPage.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Market reference is required the first time the holder signs.
    await dialog
      .locator('#market-reference')
      .fill(`MA/E2E/${Date.now().toString().slice(-4)}`);

    // Same reference check as the DAO's: click until the dialog accepts and closes. (While a dialog is open the
    // page behind it is hidden from the accessibility tree, so "the button is hidden" alone proved nothing.)
    await expect(async () => {
      await primary(dialog).click();
      await expect(dialog).toBeHidden({ timeout: 3_000 });
    }).toPass({ timeout: 20_000 });

    await expect(
      smPage.getByRole('button', { name: /Enregistrer la signature du titulaire/i }),
    ).toBeHidden({ timeout: 20_000 });
  });

  const stContractSession = await asRole('ST');
  const stContractPage = stContractSession.page;

  await test.step('ST signs the contract technically', async () => {
    await stContractPage.goto(`/dao/${daoId}`);

    const stSignBtn = stContractPage.getByRole('button', { name: /^Signer$/i }).first();
    await expect(stSignBtn).toBeVisible({ timeout: 15_000 });
    await stSignBtn.click();

    const dialog = stContractPage.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Both the trigger and dialog-confirm are labelled "Signer" — use dialog
    // scope to pick the right one.
    const confirm = primary(dialog);
    await expect(confirm).toBeEnabled({ timeout: 5_000 });
    await clickAndSave(stContractPage, confirm);

    await expect(
      stContractPage.getByRole('button', { name: /^Signer$/i }),
    ).toBeHidden({ timeout: 20_000 });
  });

  await test.step('SM approves the market (marketApproved)', async () => {
    // Reload so the SM session sees the new signedByST state.
    await smPage.reload();

    const approve = smPage.getByRole('button', { name: /Approuver le Marché/i }).first();
    await expect(approve).toBeVisible({ timeout: 20_000 });
    await approve.click();

    const dialog = smPage.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const confirm = primary(dialog);
    await expect(confirm).toBeEnabled({ timeout: 5_000 });
    await clickAndSave(smPage, confirm);

    await expect(
      smPage.getByRole('button', { name: /Approuver le Marché/i }),
    ).toBeHidden({ timeout: 20_000 });
  });

  await test.step('SB approves the budget engagement', async () => {
    await sbPage.goto(`/dao/${daoId}`);

    const approve = sbPage.getByRole('button', { name: /^Approuver$/i }).first();
    await expect(approve).toBeVisible({ timeout: 15_000 });
    await approve.click();

    const dialog = sbPage.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const confirm = primary(dialog);
    await expect(confirm).toBeEnabled({ timeout: 5_000 });
    await clickAndSave(sbPage, confirm);

    await expect(
      sbPage.getByRole('button', { name: /^Approuver$/i }),
    ).toBeHidden({ timeout: 20_000 });
  });

  await test.step('SM notifies the holder of the approval', async () => {
    await smPage.reload();

    const notify = smPage.getByRole('button', { name: /Notifier l’Approbation/i }).first();
    await expect(notify).toBeVisible({ timeout: 20_000 });
    await notify.click();

    const dialog = smPage.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await clickAndSave(smPage, primary(dialog));

    await expect(
      smPage.getByRole('button', { name: /Notifier l’Approbation/i }),
    ).toBeHidden({ timeout: 20_000 });
  });

  await test.step('SM confirms the market handover to the holder', async () => {
    const handover = smPage.getByRole('button', { name: /Confirmer la remise|Remise du marché/i }).first();
    await expect(handover).toBeVisible({ timeout: 20_000 });
    await handover.click();

    const dialog = smPage.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await clickAndSave(smPage, primary(dialog));

    await expect(
      smPage.getByRole('button', { name: /Confirmer la remise|Remise du marché/i }),
    ).toBeHidden({ timeout: 20_000 });
  });

  await test.step('SM confirms the final guarantee deposit', async () => {
    const guarantee = smPage.getByRole('button', { name: /Confirmer le dépôt|Dépôt caution/i }).first();
    await expect(guarantee).toBeVisible({ timeout: 20_000 });
    await guarantee.click();

    const dialog = smPage.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await clickAndSave(smPage, primary(dialog));

    await expect(
      smPage.getByRole('button', { name: /Confirmer le dépôt|Dépôt caution/i }),
    ).toBeHidden({ timeout: 20_000 });
  });

  await test.step('SM issues the Ordre de Service', async () => {
    const os = smPage.getByRole('button', { name: /Émettre l’ordre de service/i }).first();
    await expect(os).toBeVisible({ timeout: 20_000 });
    await os.click();

    const dialog = smPage.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Both date pickers auto-fill to today on dialog open — confirm directly.
    const confirm = primary(dialog);
    await expect(confirm).toBeEnabled({ timeout: 5_000 });
    await clickAndSave(smPage, confirm);

    // OS issuance flips the market’s serviceOrderUrl. The project-level
    // dao.stage stays at CONTRACTING in the current app — only the market’s
    // own stage flips to EXECUTION — so we assert on the unambiguous signal:
    // the OS button is gone and the "Ordre de Service (SM)" checklist line
    // is now rendered as completed.
    await expect(
      smPage.getByRole('button', { name: /Émettre l’ordre de service/i }),
    ).toBeHidden({ timeout: 20_000 });

    await expect(
      smPage.getByText(/Ordre de Service \(SM\)/i),
    ).toBeVisible({ timeout: 20_000 });
  });
});
