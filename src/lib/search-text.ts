/**
 * The one search rule of every list, filtered in the browser or on the server (SIGAO-API Utilities/SearchText.cs):
 * - case and accents are ignored ("electricite" finds "Électricité"), and so are the spaces around the input;
 * - the input is cut into words and an item matches when every word appears in at least one of its fields, in any
 *   order ("tanger route" finds "Route de Tanger"); a one-character word must be a whole word ("lot a");
 * - an empty input (or only spaces) matches everything.
 */

/** Lower-case, without accents, typographic apostrophes as plain ones, runs of spaces as one. */
export function normaliseSearchText(text: string | null | undefined): string {
  if (!text) return '';
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[‘’ʼ]/g, "'").toLowerCase().replace(/\s+/g, ' ').trim();
}

/** The words of a search input, normalised; empty when there is nothing to search for. */
export function searchWords(input: string | null | undefined): string[] {
  return normaliseSearchText(input).split(' ').filter(Boolean);
}

const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

function hasWholeWord(haystack: string, c: string): boolean {
  for (let i = haystack.indexOf(c); i !== -1; i = haystack.indexOf(c, i + 1)) {
    if (!isWordChar(haystack[i - 1]) && !isWordChar(haystack[i + 1])) return true;
  }
  return false;
}

/**
 * True when every word appears in one of the fields (no words: true). A one-character word must be a whole word of
 * the field ("Lot A" is not found by every text that contains an "a").
 */
export function matchesSearch(words: readonly string[], fields: readonly (string | null | undefined)[]): boolean {
  if (words.length === 0) return true;
  const haystack = normaliseSearchText(fields.filter(Boolean).join(' '));
  return words.every(w => (w.length === 1 ? hasWholeWord(haystack, w) : haystack.includes(w)));
}
