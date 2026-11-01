import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PAGE_SIZE,
  clampPage,
  needsPager,
  pageCount,
  pageRange,
  paginate,
  parsePaging,
  withPaging,
} from '../pagination';

const parse = (qs: string) => parsePaging(new URLSearchParams(qs));

describe('parsePaging', () => {
  it('defaults to page 1 and the default size', () => {
    expect(parse('')).toEqual({ page: 1, pageSize: DEFAULT_PAGE_SIZE });
  });

  it('reads the page and a listed size', () => {
    expect(parse('page=3&pageSize=50')).toEqual({ page: 3, pageSize: 50 });
  });

  it.each(['page=abc', 'page=0', 'page=-2', 'page=1.5', 'page='])('falls back to page 1 for %s', qs => {
    expect(parse(qs).page).toBe(1);
  });

  it.each(['pageSize=37', 'pageSize=0', 'pageSize=abc', 'pageSize=1000'])(
    'falls back to the default size for %s',
    qs => {
      expect(parse(qs).pageSize).toBe(DEFAULT_PAGE_SIZE);
    }
  );
});

describe('withPaging', () => {
  it('leaves the defaults out of the URL', () => {
    expect(withPaging('page=4&pageSize=50', { page: 1, pageSize: DEFAULT_PAGE_SIZE })).toBe('');
  });

  it('writes a page and a size that are not the defaults', () => {
    expect(withPaging('', { page: 3, pageSize: 50 })).toBe('page=3&pageSize=50');
  });

  it('keeps the other parameters', () => {
    expect(withPaging('tab=a&page=9', { page: 2, pageSize: DEFAULT_PAGE_SIZE })).toBe('tab=a&page=2');
  });
});

describe('page arithmetic', () => {
  it('counts at least one page', () => {
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(20, 20)).toBe(1);
    expect(pageCount(21, 20)).toBe(2);
  });

  it('clamps a page into 1..last', () => {
    expect(clampPage(99, 143, 20)).toBe(8);
    expect(clampPage(0, 143, 20)).toBe(1);
    expect(clampPage(3, 0, 20)).toBe(1);
  });

  it('gives the row range of a page', () => {
    expect(pageRange(2, 20, 143)).toEqual({ from: 21, to: 40 });
    expect(pageRange(8, 20, 143)).toEqual({ from: 141, to: 143 });
    expect(pageRange(1, 20, 0)).toEqual({ from: 0, to: 0 });
  });

  it('slices a list in memory', () => {
    const items = Array.from({ length: 45 }, (_, i) => i);
    expect(paginate(items, 3, 20)).toEqual([40, 41, 42, 43, 44]);
    expect(paginate(items, 9, 20)).toEqual([]);
  });

  it('shows a pager only above the smallest page size', () => {
    expect(needsPager(10)).toBe(false);
    expect(needsPager(11)).toBe(true);
  });
});
