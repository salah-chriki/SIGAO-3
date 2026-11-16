import { describe, expect, it } from 'vitest';
import { withoutSingleLot } from '../history-log';

describe('withoutSingleLot', () => {
  const one = [{ lotNumber: '1' }];

  it('drops the lot number when the AO has a single lot', () => {
    expect(withoutSingleLot('Le marché du lot 1 a été attribué à ACME.', one)).toBe('Le marché a été attribué à ACME.');
    expect(withoutSingleLot('Attribution du lot 1 corrigée : montant.', one)).toBe('Attribution corrigée : montant.');
    expect(withoutSingleLot('Le lot n°1 (Nettoyage) a été déclaré infructueux.', one)).toBe(
      'Le lot (Nettoyage) a été déclaré infructueux.'
    );
    expect(withoutSingleLot('Lot 1 : ACME', one)).toBe('ACME');
  });

  it('keeps other numbers and multi-lot comments as they are', () => {
    expect(withoutSingleLot('Le marché du lot 12 a été attribué.', one)).toBe('Le marché du lot 12 a été attribué.');
    const two = [{ lotNumber: '1' }, { lotNumber: '2' }];
    expect(withoutSingleLot('Le marché du lot 1 a été attribué.', two)).toBe('Le marché du lot 1 a été attribué.');
    expect(withoutSingleLot('Le marché du lot 1 a été attribué.', undefined)).toBe('Le marché du lot 1 a été attribué.');
  });
});
