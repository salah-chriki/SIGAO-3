import type { Page } from '@playwright/test';
import { test, expect } from '../helpers/session';
import { expectNoNewA11yViolations } from '../helpers/a11y';

/**
 * « Consultation SIGAO », end to end in the real app:
 * - a participant (SM) goes through the questionnaire: validation stops a step and focuses the summary, a gap
 *   reported needs a point, a point with a screenshot is added, the summary lists everything, one click sends it,
 *   the confirmation gives a reference and « Mes contributions » shows it;
 * - a reviewer (Admin) finds the point, qualifies it, and the journal records it;
 * - a participant cannot open the review page;
 * - axe (WCAG 2.1 AA) on the questionnaire, its error state and the review page; no horizontal scroll at 375 px.
 *
 * The API limits each person to a few contributions an hour (Consultation:SubmissionsPerHour, 5 by default):
 * rerunning this file many times in a row as the same SM account ends in « Réessayez plus tard ».
 */

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

/** A choice in a question's fieldset (the legend names the group). */
async function choose(page: Page, question: RegExp, option: string) {
  await page.getByRole('group', { name: question }).getByLabel(option, { exact: true }).check();
}

const next = (page: Page) => page.getByRole('button', { name: /^(Suivant|Vérifier mes réponses)$/ }).click();
const stepTitle = (page: Page) => page.locator('main h2').first();

test.describe('Consultation SIGAO', () => {
  test('a participant answers, adds a point with a screenshot and sends once; a reviewer qualifies it', async ({
    asRole,
  }, testInfo) => {
    const { page } = await asRole('SM');
    const posts: string[] = [];
    page.on('request', r => {
      if (r.method() === 'POST' && r.url().includes('/api/consultation/submissions')) posts.push(r.url());
    });

    await page.goto('/consultation');
    await expect(page.getByRole('heading', { level: 1, name: 'Consultation SIGAO' })).toBeVisible();
    await expect(stepTitle(page)).toHaveText('Avant de commencer');
    await expectNoNewA11yViolations(page, 'sm/consultation-intro', testInfo);
    await page.getByRole('button', { name: 'Commencer' }).click();

    // Profile: the role's service is preselected; an empty step is stopped, the summary takes focus
    await expect(stepTitle(page)).toHaveText('Votre profil');
    await expect(
      page.getByRole('group', { name: /Votre service/ }).getByLabel('Service des marchés (SM)')
    ).toBeChecked();
    await next(page);
    const summary = page.getByRole('alert').filter({ hasText: /champs? à corriger/ });
    await expect(summary).toBeFocused();
    await expect(page.getByLabel(/Votre fonction/)).toHaveAttribute('aria-invalid', 'true');
    await expectNoNewA11yViolations(page, 'sm/consultation-errors', testInfo);
    await page.getByLabel(/Votre fonction/).fill('Chef du service des marchés');
    await choose(page, /Avez-vous utilisé SIGAO/, 'Régulièrement');
    await next(page);

    // Circuit: the SM's stages and question; a partial match asks what is missing
    await expect(stepTitle(page)).toHaveText('Le circuit de validation');
    await expect(page.getByText('Prêt pour publication', { exact: true })).toBeVisible();
    await choose(page, /Ces étapes correspondent/, 'En partie');
    await page.getByLabel(/Quelles étapes manquent/).fill('Il manque le visa avant l’approbation.');
    await choose(page, /contrôles avant publication/, 'Oui');
    await choose(page, /hors SIGAO/, 'Non');
    await choose(page, /registre ou des bordereaux/, 'Non');
    await next(page);

    // Informations: a missing document needs a point
    await expect(stepTitle(page)).toHaveText('Informations et documents manquants');
    await choose(page, /informations à saisir/, 'Non');
    await choose(page, /types de documents/, 'Oui');
    await choose(page, /soumis au visa/, 'Je ne sais pas');
    await choose(page, /délai minimal/, '21 jours');
    await next(page);
    await expect(summary).toContainText('décrivez-le dans au moins un point');

    await page.getByRole('button', { name: 'Ajouter un point' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(/^Titre/).fill('Pas de modèle de PV d’ouverture des plis');
    await dialog.getByLabel(/Situation actuelle/).fill('Le PV est rédigé sous Word puis scanné.');
    await dialog.getByLabel(/Comportement attendu/).fill('Générer le PV depuis les offres saisies.');
    await dialog.getByRole('combobox', { name: /Étape concernée/ }).click();
    await page.getByRole('option', { name: 'Appel d’offres' }).click();
    await dialog.getByLabel('Ralentit le traitement').check();
    await dialog.getByLabel('Important', { exact: true }).check();
    await dialog.locator('input[type=file]').setInputFiles({ name: 'pv.png', mimeType: 'image/png', buffer: PNG });
    await expect(dialog.getByText('pv.png')).toBeVisible();
    await dialog.getByRole('button', { name: 'Ajouter ce point' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('1 point pour cette étape.')).toBeVisible();
    await next(page);

    // Documents du dossier: each rule SIGAO applies today is stated in its question, with « Je ne sais pas »
    await expect(stepTitle(page)).toHaveText('Documents du dossier');
    await expectNoNewA11yViolations(page, 'sm/consultation-documents', testInfo);
    await page.getByRole('group', { name: /présentes avant que le dossier soit soumis/ }).getByLabel('Note de présentation').check();
    await choose(page, /encore être ajoutée après la soumission/, 'Oui');
    await choose(page, /accord du DG avant la publication/, 'Oui');
    await page.getByRole('group', { name: /examine-t-il une par une/ }).getByLabel('Toutes les pièces').check();
    await choose(page, /conforme avec réserves/, 'Je ne sais pas');
    await choose(page, /motifs proposés pour une pièce non conforme/, 'Oui');
    await expect(
      page.getByRole('group', { name: /déposer une nouvelle version/ }).getByLabel(/Seulement la personne qui l’a déposée \(règle actuelle\)/)
    ).toBeVisible();
    await choose(page, /déposer une nouvelle version/, 'Toute personne du service qui prépare le dossier');
    await choose(page, /signées ou visées/, 'Sur le portail des marchés publics (signature électronique)');
    await choose(page, /fige ses documents/, 'Oui');
    await choose(page, /calendrier de conservation/, 'Je ne sais pas');
    await next(page);

    await expect(stepTitle(page)).toHaveText('Fonctionnalités manquantes');
    await next(page);
    await expect(stepTitle(page)).toHaveText('Suivi des DAO');
    await choose(page, /où en est un dossier/, 'Plutôt oui');
    await page
      .getByRole('group', { name: /contractualisation chez vous/ })
      .getByLabel('Je ne sais pas')
      .check();
    await choose(page, /Quel nom donnez-vous/, 'Appel d’offres');
    await choose(page, /prioritaire ou urgent/, 'Non');
    await page
      .getByRole('group', { name: /qui doit être alerté/ })
      .getByLabel('Le service qui détient le dossier')
      .check();
    await choose(page, /par e-mail/, 'Un résumé quotidien');
    await next(page);
    await expect(stepTitle(page)).toHaveText('Délais et goulets');
    await choose(page, /un dossier est « en retard »/, 'les deux');
    await choose(page, /renvoi pour correction/, 'continuer à courir');
    await next(page);
    await expect(stepTitle(page)).toHaveText('Ergonomie');
    await choose(page, /facile à utiliser/, 'Plutôt oui');
    await next(page);
    await expect(stepTitle(page)).toHaveText('Remarques finales');
    await choose(page, /recontacté/, 'Oui');
    await next(page);

    // Summary, then one send even on a double click
    await expect(stepTitle(page)).toHaveText('Récapitulatif avant envoi');
    await expect(page.getByText('Il manque le visa avant l’approbation.')).toBeVisible();
    await page.getByRole('button', { name: /Envoyer ma contribution/ }).dblclick();
    await expect(page.getByRole('heading', { name: 'Contribution reçue' })).toBeVisible();
    const reference = (await page.locator('dd.font-mono').first().innerText()).trim();
    expect(reference).toMatch(/^CONS-\d{4}-\d{4}$/);
    expect(posts).toHaveLength(1);
    await expect(page.getByRole('heading', { name: 'Mes contributions' })).toBeVisible();
    await expect(page.getByText(`${reference}-1`)).toBeVisible();

    // The participant may not open the review page
    await page.goto('/admin/consultation');
    await expect(page).toHaveURL(/\/unauthorized/);

    // The reviewer finds the point and qualifies it
    const review = (await asRole('ADMIN')).page;
    await review.goto(`/admin/consultation?q=${reference}`);
    await expect(review.getByRole('heading', { level: 1, name: 'Contributions à la consultation' })).toBeVisible();
    await expectNoNewA11yViolations(review, 'admin/consultation', testInfo);
    await review.getByRole('button', { name: 'Pas de modèle de PV d’ouverture des plis' }).click();
    const panel = review.getByRole('dialog');
    await expect(panel.getByText('Le PV est rédigé sous Word puis scanné.')).toBeVisible();
    // axe measures colours: wait until the panel has finished fading in
    await panel.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
    await expectNoNewA11yViolations(review, 'admin/consultation-panel', testInfo);
    await panel.getByRole('combobox', { name: 'Statut' }).click();
    await review.getByRole('option', { name: 'Retenu comme exigence' }).click();
    await panel.getByLabel(/N° d’exigence/).fill('EX-E2E');
    await panel.getByLabel(/Réponse au participant/).fill('Retenu pour la mise en production.');
    await panel.getByRole('button', { name: 'Enregistrer l’examen' }).click();
    await expect(panel.getByText(/Dernier examen le/)).toBeVisible();
    await panel.getByRole('button', { name: 'Fermer', exact: true }).first().click();
    await expect(review.getByRole('table')).toContainText('Retenu comme exigence');
    await expect(review.getByRole('table')).toContainText('EX-E2E');

    // The retained points as a brief for Claude Code: instructions, the requirement, no participant's name
    await review.getByRole('button', { name: 'Brief pour Claude Code' }).click();
    const briefDialog = review.getByRole('dialog');
    await expect(briefDialog.getByLabel('Exigences retenues à réaliser')).toBeChecked();
    const [download] = await Promise.all([
      review.waitForEvent('download'),
      briefDialog.getByRole('button', { name: 'Télécharger (.md)' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^sigao-exigences-claude-code-\d{4}-\d{2}-\d{2}\.md$/);
    const brief = await (await download.createReadStream())
      .toArray()
      .then(chunks => Buffer.concat(chunks).toString('utf8'));
    expect(brief).toContain('## Instructions for Claude Code');
    expect(brief).toContain('EX-E2E — Pas de modèle de PV d’ouverture des plis');
    expect(brief).toContain(`${reference}-1`);
    expect(brief).not.toContain('@sigao.test');

    // The participant sees the outcome and the note meant for them
    await page.goto('/consultation');
    const mine = page.locator('section').filter({ hasText: reference });
    await expect(mine).toContainText('Retenu comme exigence');
    await expect(mine).toContainText('Retenu pour la mise en production.');
  });

  test('no horizontal scroll at phone width on the questionnaire and the review page', async ({ asRole }) => {
    const { page } = await asRole('ADMIN');
    await page.setViewportSize({ width: 375, height: 812 });
    for (const path of ['/consultation', '/admin/consultation']) {
      await page.goto(path);
      await expect(page.locator('main h1')).toBeVisible();
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(width, path).toBeLessThanOrEqual(375);
    }
  });
});
