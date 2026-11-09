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
