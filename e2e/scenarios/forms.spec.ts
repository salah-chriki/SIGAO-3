import { test, expect } from '../helpers/session';

/**
 * Form fields, end to end in the real app:
 * - every field looks the same: a Select trigger is not grey like a read-only field (CSS :read-only matches
 *   buttons), only a real read-only input is;
 * - an incomplete form shows the error summary, focuses it, marks each field invalid, and sends nothing;
 * - an amount typed the French way ("1 250 000,50") is read right (the total), a bad one is refused on the field;
 * - date fields are typed date inputs with a label; password fields have their show/hide button and autocomplete.
 */
const SHOTS = 'test-results/forms';

const bg = (loc: import('@playwright/test').Locator) => loc.evaluate(el => getComputedStyle(el).backgroundColor);

test.describe('Form fields', () => {
  test('/dao/new: consistent fields, error summary, French amounts, nothing sent while invalid', async ({ asRole }) => {
    const { page } = await asRole('ST');
    const writes: string[] = [];
    page.on('request', r => {
      if (r.method() !== 'GET' && /\/api\/projects/.test(r.url())) writes.push(`${r.method()} ${r.url()}`);
    });
    await page.goto('/dao/new');
    await expect(page.getByRole('heading', { name: /Créer un dossier d’appel d’offres/ })).toBeVisible();

    // Same surface for an input and a Select trigger; the read-only Direction is the grey one
    const title = page.getByLabel(/Titre de l’appel d’offres/);
    const priority = page.getByRole('combobox', { name: 'Priorité' });
    const direction = page.getByLabel('Direction');
    expect(await bg(priority)).toBe(await bg(title));
    expect(await bg(direction)).not.toBe(await bg(title));

    // Dates are typed date inputs with their label
    await expect(page.getByLabel(/Date prévue pour le lancement/)).toHaveAttribute('type', 'date');

    // Save with nothing filled: summary focused, fields invalid, no request
    await page.getByRole('button', { name: 'Enregistrer en brouillon' }).click();
    const summary = page.getByRole('alert').filter({ hasText: /champs à corriger/ });
    await expect(summary).toBeFocused();
    await expect(title).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel(/Montant estimé/)).toHaveAttribute('aria-invalid', 'true');
    await page.screenshot({ path: `${SHOTS}/dao-new-errors.png`, fullPage: true });

    // A summary link takes the user to the field
    await summary.getByRole('link', { name: /titre de l’appel d’offres/i }).click();
    await expect(title).toBeFocused();

    // French amount: read right in the total; a word is refused on the field
    const amount = page.getByLabel(/Montant estimé/);
    await amount.fill('1 250 000,50');
    await expect(page.getByText(/Montant total estimé/).locator('..')).toContainText('1 250 000,50 MAD');
    await amount.fill('beaucoup');
    await expect(page.locator('#lot-budget-0-error')).toContainText('en chiffres, par exemple');

    // Filling the title clears its error live
    await title.fill('Essai formulaire');
    await expect(title).toHaveAttribute('aria-invalid', 'false');

    expect(writes).toEqual([]);
  });

  test('/users/manage: password fields, inline errors, nothing sent while invalid', async ({ asRole }) => {
    const { page } = await asRole('ADMIN');
    const writes: string[] = [];
    page.on('request', r => {
      if (r.method() !== 'GET' && /\/api\/users/.test(r.url())) writes.push(`${r.method()} ${r.url()}`);
    });
    await page.goto('/users/manage');
    await expect(page.getByRole('heading', { name: 'Créer un utilisateur' })).toBeVisible();

    const password = page.getByLabel(/^Mot de passe/);
    await expect(password).toHaveAttribute('autocomplete', 'new-password');
    await page.getByRole('button', { name: 'Afficher le mot de passe' }).first().click();
    await expect(password).toHaveAttribute('type', 'text');

    await page.getByLabel(/Nom complet/).fill('A');
    await page.getByLabel(/^Email/).fill('pas-une-adresse');
    await password.fill('court');
    await page.getByRole('button', { name: 'Créer l’utilisateur' }).click();

    await expect(page.getByRole('alert').filter({ hasText: /champs à corriger/ })).toBeFocused();
    await expect(page.getByText('Le nom complet doit contenir au moins 2 caractères.').first()).toBeVisible();
    await expect(page.getByText(/au moins 8 caractères/).first()).toBeVisible();
    await expect(page.getByText(/adresse email valide/).first()).toBeVisible();
    // the access and permission checkboxes are named groups
    await expect(page.getByRole('group', { name: 'Permissions' })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/user-errors.png`, fullPage: true });
    expect(writes).toEqual([]);
  });
});
