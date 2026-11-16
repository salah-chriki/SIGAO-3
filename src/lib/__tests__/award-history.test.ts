import { describe, expect, it } from 'vitest';
import { awardDetails, judgementDetails } from '@/lib/award-history';
import { withoutSingleLot } from '@/components/shared/history-log';
import type { Bid, Lot } from '@/lib/types';

const nbsp = (s: string) => s.replace(/[  ]/g, ' ');

const bid = (over: Partial<Bid> = {}): Bid => ({
  id: 'b1',
  companyName: 'ACME',
  taxId: '001',
  amount: 1250000,
  executionTimeframe: '90 jours',
  observations: '',
  submissionDate: '2026-03-01',
  ...over,
});
const lot = (n: string, title = `Lot ${n}`): Lot => ({ lotNumber: n, title, description: '', estimatedBudget: 0 });

describe('awardDetails', () => {
  it('names the retained offer: company, ICE, amount and timeframe', () => {
    expect(nbsp(awardDetails(lot('2'), bid()))).toBe(
      'Le marché du lot 2 a été attribué à ACME (ICE 001) : offre de 1 250 000,00 MAD, délai 90 jours.'
    );
  });

  it('keeps the observations on their own line', () => {
    expect(awardDetails(lot('1'), bid({ observations: ' Variante ' }))).toMatch(/\nObservations : Variante$/);
  });

  it('still loses the lot number for a single-lot AO', () => {
    expect(withoutSingleLot(awardDetails(lot('1'), bid()), [lot('1')])).toMatch(/^Le marché a été attribué à ACME/);
  });
});

describe('judgementDetails', () => {
  it('lists each lot with its outcome, the total and the markets', () => {
    const text = nbsp(
      judgementDetails(
        [
          { lot: lot('1', 'Nettoyage'), bid: bid(), unsuccessful: false },
          { lot: lot('2', 'Gardiennage'), bid: bid({ companyName: 'BETA', taxId: '002', amount: 500000, executionTimeframe: '' }), unsuccessful: false },
          { lot: lot('3', 'Jardinage'), unsuccessful: true },
        ],
        2
      )
    );
    expect(text.split('\n')).toEqual([
      'Lot 1 (Nettoyage) : attribué à ACME (ICE 001) : offre de 1 250 000,00 MAD, délai 90 jours.',
      'Lot 2 (Gardiennage) : attribué à BETA (ICE 002) : offre de 500 000,00 MAD.',
      'Lot 3 (Jardinage) : infructueux.',
      'Montant total attribué : 1 750 000,00 MAD.',
      '2 marchés à contractualiser (un par attributaire).',
    ]);
  });

  it('reads without a lot number for a single lot', () => {
    expect(nbsp(judgementDetails([{ lot: lot('1'), bid: bid(), unsuccessful: false }], 1)).split('\n')).toEqual([
      'Attribué à ACME (ICE 001) : offre de 1 250 000,00 MAD, délai 90 jours.',
      '1 marché à contractualiser (un par attributaire).',
    ]);
  });
});
