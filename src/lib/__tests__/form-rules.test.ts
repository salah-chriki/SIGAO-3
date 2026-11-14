import { describe, expect, it } from 'vitest';
import { amountError, parseAmount } from '@/lib/format-amount';
import { getDaoFormErrors, toModelLots, amountToFormText, type DaoFormValues } from '@/lib/dao-form';
import { apiErrorMessage, ApiError, unwrap } from '@/lib/api-error';
import { categorizeError } from '@/lib/error-handling';
import { dateFieldError, fromInputDate, toInputDate } from '@/components/ui/date-field';
import { newPasswordErrors } from '@/components/ui/password-input';

describe('parseAmount: amounts as users type them', () => {
  it.each([
    ['1 250 000,50', 1250000.5],
    ['1 250 000,50', 1250000.5], // pasted from a formatted amount
    ['1 250 000,50 MAD', 1250000.5],
    ['1250000.50', 1250000.5],
    ['1.250.000,50', 1250000.5],
    ['1,250,000.50', 1250000.5],
    ['12,5', 12.5],
    ['500000', 500000],
  ])('%s → %d', (text, value) => expect(parseAmount(text)).toBe(value));

  it.each(['', 'abc', '12,5,3x', '1e9', '--5'])('%s is not an amount', text => expect(parseAmount(text)).toBeNaN());
});

describe('amountError', () => {
  it('accepts a positive amount with at most 2 decimals', () => expect(amountError('1 250 000,50')).toBeUndefined());
  it('says what is wrong', () => {
    expect(amountError('')).toBe('Saisissez le montant.');
    expect(amountError('abc')).toMatch(/en chiffres/);
    expect(amountError('0')).toMatch(/supérieur à 0/);
    expect(amountError('-3')).toMatch(/supérieur à 0/);
    expect(amountError('1,234')).toMatch(/2 décimales/);
  });
});

describe('DAO form rules (same as the API, DaoInputRules.cs)', () => {
  const valid: DaoFormValues = {
    title: 'Rénovation',
    description: '',
    lots: [{ lotNumber: '1', title: 'Lot A', description: '', estimatedBudget: '1 000,50' }],
    projectMasterId: 'pm-1',
    launchDate: new Date(2026, 0, 15),
    priority: 'Moyenne',
    nature: 'Travaux',
    passationMode: 'AO',
  };

  it('a complete form has no error', () => expect(getDaoFormErrors(valid)).toEqual({}));

  it('lists the errors by field id, in screen order', () => {
    const errors = getDaoFormErrors({
      ...valid,
      title: '   ',
      projectMasterId: undefined,
      lots: [{ lotNumber: '1', title: '', description: '', estimatedBudget: '0' }],
      launchDate: undefined,
    });
    expect(Object.keys(errors)).toEqual(['project-title', 'project-master', 'lot-title-0', 'lot-budget-0', 'launch-date']);
  });

  it('sends trimmed text and the amount as a number', () => {
    expect(toModelLots([{ id: 'l1', lotNumber: '1', title: ' A ', description: ' d ', estimatedBudget: '1 250,5' }])).toEqual([
      { id: 'l1', lotNumber: '1', title: 'A', description: 'd', estimatedBudget: 1250.5 },
    ]);
  });

  it('a saved amount comes back editable and is read the same', () => {
    expect(amountToFormText(1250000.5)).toBe('1250000,5');
    expect(parseAmount(amountToFormText(1250000.5))).toBe(1250000.5);
  });
});

describe('API refusals in French', () => {
  it('translates the known English messages', () => {
    expect(apiErrorMessage(409, 'User with this email already exists')).toBe(
      'Un utilisateur utilise déjà cette adresse email.'
    );
    expect(apiErrorMessage(400, 'Password must be at least 8 characters long')).toBe(
      'Le mot de passe doit contenir au moins 8 caractères.'
    );
  });
  it('shows a French reason as is, and falls back on the status otherwise', () => {
    expect(apiErrorMessage(400, 'Le DAO doit comporter au moins un lot.')).toBe('Le DAO doit comporter au moins un lot.');
    expect(apiErrorMessage(400, 'Object reference not set')).toMatch(/Vérifiez les champs/);
    expect(apiErrorMessage(500, 'stack trace…')).toMatch(/Le serveur a rencontré une erreur/);
    expect(apiErrorMessage(0)).toMatch(/Impossible de joindre le serveur/);
  });
  it('unwrap throws an ApiError that categorizeError keeps as is', () => {
    expect(unwrap({ ok: true, data: 1 })).toBe(1);
    let caught: unknown;
    try {
      unwrap({ ok: false, status: 409, serverMessage: 'User with this email already exists' });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ApiError);
    // "invalid"/"admin" keyword rules must not replace the message
    expect(categorizeError(caught).userMessage).toBe('Un utilisateur utilise déjà cette adresse email.');
  });
});

describe('date and password fields', () => {
  it('reads and writes the date input as a local calendar day', () => {
    expect(toInputDate(new Date(2026, 10, 10, 23, 30))).toBe('2026-11-10');
    expect(fromInputDate('2026-11-10')).toEqual(new Date(2026, 10, 10));
    expect(fromInputDate('')).toBeUndefined();
  });
  it('dateFieldError checks the bounds by day', () => {
    const today = new Date(2026, 10, 10, 9);
    expect(dateFieldError(new Date(2026, 10, 10, 18), { max: today })).toBeUndefined();
    expect(dateFieldError(new Date(2026, 10, 11), { max: today })).toMatch(/ne peut pas dépasser le 10\/11\/2026/);
    expect(dateFieldError(undefined)).toMatch(/Saisissez/);
  });
  it('newPasswordErrors uses the API minimum', () => {
    expect(newPasswordErrors('short', 'short').password).toMatch(/au moins 8/);
    expect(newPasswordErrors('Longenough1!', 'different').confirmation).toMatch(/ne correspondent pas/);
    expect(newPasswordErrors('Longenough1!', 'Longenough1!')).toEqual({});
  });
  it('newPasswordErrors names the API complexity rules that are missing', () => {
    expect(newPasswordErrors('longenough', 'longenough').password).toBe(
      'Le mot de passe doit contenir une majuscule, un chiffre et un caractère spécial.'
    );
    // as on the server (.NET char.IsUpper / IsLetterOrDigit): an accented capital is upper case, a space is special
    expect(newPasswordErrors('Élan 2026x', 'Élan 2026x')).toEqual({});
  });
});
