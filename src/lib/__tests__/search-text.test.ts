// The search rule every list shares; SIGAO-API tests/.../SearchTextTests.cs checks the same cases on the server.
import { describe, expect, it } from 'vitest';
import { matchesSearch, normaliseSearchText, searchWords } from '../search-text';

const fields = ['Route de Tanger — réseau d’eau', 'ao-12/2026', null, 'Électricité'];

describe('search rule', () => {
  it.each([
    ['electricite', true],
    ['ÉLECTRICITÉ', true],
    ['  tanger   route ', true],
    ['route casablanca', false],
    ["d'eau", true],
    ['d’eau', true],
    ['AO-12/2026', true],
    ['', true],
    ['   ', true],
    ['xyz', false],
  ])('%j → %s', (input, expected) => {
    expect(matchesSearch(searchWords(input), fields)).toBe(expected);
  });

  it.each([
    ['liste a', 'Liste A', true],
    ['liste a', 'Liste B — Programme froid', false],
    ['lot 2', 'Lot 2 : chambres', true],
    ['lot 2', 'Lot 12', false],
    ['12', 'Lot 12', true],
  ])('a one-character word is a whole word: %j in %j → %s', (input, field, expected) => {
    expect(matchesSearch(searchWords(input), [field])).toBe(expected);
  });

  it('a word never spans two fields', () => {
    expect(matchesSearch(searchWords('ab'), ['a', 'b'])).toBe(false);
  });

  it('normalises case, accents, apostrophes and spaces', () => {
    expect(normaliseSearchText('  Élevée\td’eau   X ')).toBe("elevee d'eau x");
  });
});
