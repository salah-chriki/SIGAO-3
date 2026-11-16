import { formatMAD } from '@/lib/format-amount';
import type { Bid, Lot } from '@/lib/types';

/**
 * History comments for the award phase. They name the retained offer (company, ICE, amount, timeframe) so the
 * dossier's history reads on its own: who won each lot, for how much, and what the definitive judgement settled.
 * Lot numbers stay in the « du lot N » / « Lot N : » shapes that withoutSingleLot removes for a single-lot AO.
 */

function lotNumberOf(lot: Pick<Lot, 'lotNumber'>): string {
  return (lot.lotNumber ?? '').trim().replace(/^lot\s*/i, '') || '?';
}

/** « ACME (ICE 001) : offre de 1 250 000,00 MAD, délai 90 jours » */
export function offerText(bid: Pick<Bid, 'companyName' | 'taxId' | 'amount' | 'executionTimeframe'>): string {
  const company = bid.taxId ? `${bid.companyName} (ICE ${bid.taxId})` : bid.companyName;
  const terms = [`offre de ${formatMAD(bid.amount)}`, bid.executionTimeframe?.trim() && `délai ${bid.executionTimeframe.trim()}`]
    .filter(Boolean)
    .join(', ');
  return `${company} : ${terms}`;
}

/** Comment of a LOT_AWARDED entry. */
export function awardDetails(lot: Pick<Lot, 'lotNumber'>, bid: Pick<Bid, 'companyName' | 'taxId' | 'amount' | 'executionTimeframe' | 'observations'>): string {
  const observations = bid.observations?.trim();
  return (
    `Le marché du lot ${lotNumberOf(lot)} a été attribué à ${offerText(bid)}.` +
    (observations ? `\nObservations : ${observations}` : '')
  );
}

export type LotOutcome = { lot: Lot; bid?: Bid; unsuccessful: boolean };

/**
 * Comment of the DEFINITIVE_JUDGEMENT entry: one line per lot (awardee and offer, or infructueux), then the total
 * awarded and the number of markets created.
 */
export function judgementDetails(outcomes: LotOutcome[], marketCount: number): string {
  const single = outcomes.length === 1;
  const lines = outcomes.map(({ lot, bid, unsuccessful }) => {
    const outcome = bid && !unsuccessful ? `attribué à ${offerText(bid)}` : 'infructueux';
    // a single lot needs no lot number: « Attribué à ACME (ICE …) : offre de … »
    if (single) return `${outcome.charAt(0).toUpperCase()}${outcome.slice(1)}.`;
    const title = lot.title?.trim();
    return `Lot ${lotNumberOf(lot)}${title ? ` (${title})` : ''} : ${outcome}.`;
  });
  const awarded = outcomes.filter(o => o.bid && !o.unsuccessful);
  const total = awarded.reduce((sum, o) => sum + (o.bid?.amount ?? 0), 0);
  const summary = [
    awarded.length > 1 && `Montant total attribué : ${formatMAD(total)}.`,
    `${marketCount} marché${marketCount > 1 ? 's' : ''} à contractualiser (un par attributaire).`,
  ].filter(Boolean);
  return [...lines, ...summary].join('\n');
}
