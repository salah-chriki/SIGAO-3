'use client';

import { useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

export type SortDirection = 'asc' | 'desc';
export interface SortState {
  key: string;
  direction: SortDirection;
}

/** `?tri=lancement` / `?tri=-lancement` (the API's `sort` value), or null for the list's default order */
export function parseSort(value: string | null | undefined, keys: readonly string[]): SortState | null {
  const raw = value?.trim().toLowerCase();
  if (!raw) return null;
  const key = raw.replace(/^[-+]/, '');
  if (!keys.includes(key)) return null;
  return { key, direction: raw.startsWith('-') ? 'desc' : 'asc' };
}

export const sortParam = (sort: SortState | null) => (sort ? `${sort.direction === 'desc' ? '-' : ''}${sort.key}` : '');

/**
 * A list's column sort, kept in the URL (?tri=) like its filters and page: coming back from a dossier or sharing the
 * link keeps the order; Back restores the earlier one. It is not a filter (« Réinitialiser » leaves it alone). Changing it goes back to page 1, in
 * the same navigation. A header cycles: ascending → descending → the default order.
 */
export function useUrlSort(keys: readonly string[], param = 'tri') {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlQuery = searchParams?.toString() ?? '';
  const sort = parseSort(new URLSearchParams(urlQuery).get(param), keys);

  const setSort = useCallback(
    (next: SortState | null) => {
      const url = new URLSearchParams(urlQuery);
      const value = sortParam(next);
      if (value) url.set(param, value);
      else url.delete(param);
      url.delete('page');
      const query = url.toString();
      if (query === urlQuery) return;
      router.push(`${pathname}${query ? `?${query}` : ''}`, { scroll: false });
    },
    [router, pathname, urlQuery, param]
  );

  const toggle = useCallback(
    (key: string) => {
      if (sort?.key !== key) setSort({ key, direction: 'asc' });
      else if (sort.direction === 'asc') setSort({ key, direction: 'desc' });
      else setSort(null);
    },
    [sort, setSort]
  );

  return { sort, setSort, toggle };
}
