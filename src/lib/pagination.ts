// The rules every paged list shares: which page sizes exist, how the URL spells the page, and the arithmetic.

export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 20;
const MIN_PAGE_SIZE = PAGE_SIZE_OPTIONS[0];

export type Paging = { page: number; pageSize: number };

function positiveInt(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return n >= 1 ? n : null;
}

/** ?page=3&pageSize=50 → { page: 3, pageSize: 50 }. Anything invalid falls back to page 1 and the default size. */
export function parsePaging(params: { get(name: string): string | null }): Paging {
  const size = positiveInt(params.get('pageSize'));
  return {
    page: positiveInt(params.get('page')) ?? 1,
    pageSize: size !== null && (PAGE_SIZE_OPTIONS as readonly number[]).includes(size) ? size : DEFAULT_PAGE_SIZE,
  };
}

/** The query string for a page: the defaults (page 1, size 20) are left out and other parameters are kept. */
export function withPaging(search: string, { page, pageSize }: Paging): string {
  const params = new URLSearchParams(search);
  params.delete('page');
  params.delete('pageSize');
  if (page > 1) params.set('page', String(page));
  if (pageSize !== DEFAULT_PAGE_SIZE) params.set('pageSize', String(pageSize));
  return params.toString();
}

export const pageCount = (total: number, pageSize: number): number => Math.max(1, Math.ceil(total / pageSize));

export const clampPage = (page: number, total: number, pageSize: number): number =>
  Math.min(Math.max(page, 1), pageCount(total, pageSize));

/** "21–40 sur 143": the first and last row number of a page (0–0 when the list is empty) */
export function pageRange(page: number, pageSize: number, total: number): { from: number; to: number } {
  if (total === 0) return { from: 0, to: 0 };
  return { from: (page - 1) * pageSize + 1, to: Math.min(page * pageSize, total) };
}

/** One page of a list that is already in memory */
export const paginate = <T>(items: readonly T[], page: number, pageSize: number): T[] =>
  items.slice((page - 1) * pageSize, page * pageSize);

/** A list that fits the smallest page size has nothing to page through, so it shows no pager */
export const needsPager = (total: number): boolean => total > MIN_PAGE_SIZE;
