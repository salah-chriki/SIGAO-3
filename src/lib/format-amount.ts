/**
 * The one money format of the app: French grouping, always 2 decimals (so amounts line up in a column and a
 * "16 500 001,5" never appears next to a "34 500 002,25").
 *   formatAmount(16500001.5)  → "16 500 001,50"
 *   formatMAD(60000003)       → "60 000 003,00 MAD"
 */
const AMOUNT_FORMAT = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatAmount(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return AMOUNT_FORMAT.format(value);
}

export function formatMAD(value: number | null | undefined): string {
  const amount = formatAmount(value);
  return amount === '—' ? amount : `${amount} MAD`;
}

/**
 * An amount as typed by a user, in French or in plain notation, to a number (NaN when it is not an amount):
 *   "1 250 000,50" → 1250000.5   "1250000.50" → 1250000.5   "1.250.000,50" → 1250000.5   "12,5" → 12.5
 * parseFloat read "1 250 000" as 1 and "12,5" as 12: amounts typed the French way were saved wrong.
 */
export function parseAmount(text: string | number | null | undefined): number {
  if (typeof text === 'number') return text;
  const s = normalizeAmount(text);
  return s === null ? NaN : Number(s);
}

/** The typed amount in plain notation ("1250000.5"), or null when it is not an amount. */
function normalizeAmount(text: string | null | undefined): string | null {
  if (!text) return null;
  // spaces of any kind (typed, non-breaking, narrow non-breaking from a pasted formatted amount) and the unit
  let s = text.replace(/[\s\u00a0\u202f]/g, '').replace(/(MAD|DH|DHS)$/i, '');
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    // both: the last one is the decimal separator, the other groups thousands
    const decimal = lastComma > lastDot ? ',' : '.';
    const grouping = decimal === ',' ? '.' : ',';
    s = s.split(grouping).join('').replace(decimal, '.');
  } else if (lastComma >= 0) {
    s = s.match(/,/g)!.length > 1 ? s.split(',').join('') : s.replace(',', '.');
  } else if (lastDot >= 0 && s.match(/\./g)!.length > 1) {
    s = s.split('.').join('');
  }
  return /^-?\d+(\.\d+)?$/.test(s) ? s : null;
}

/** The largest amount the database holds (decimal(18,4)), with a margin. */
export const MAX_AMOUNT = 99_999_999_999_999;

/**
 * The error for an amount field, or undefined. `label` names the field in the message ("le montant estimé").
 */
export function amountError(text: string, { label = 'le montant', required = true } = {}): string | undefined {
  if (!text.trim()) return required ? `Saisissez ${label}.` : undefined;
  const normalized = normalizeAmount(text);
  if (normalized === null) return `Saisissez ${label} en chiffres, par exemple 1 250 000,50.`;
  const value = Number(normalized);
  if (value <= 0) return `${capitalize(label)} doit être supérieur à 0.`;
  if (value > MAX_AMOUNT) return `${capitalize(label)} est trop élevé.`;
  if ((normalized.split('.')[1] ?? '').length > 2) return `${capitalize(label)} ne peut pas avoir plus de 2 décimales.`;
  return undefined;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
