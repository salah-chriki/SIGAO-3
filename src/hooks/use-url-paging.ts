'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { clampPage, parsePaging, withPaging, type Paging } from '@/lib/pagination';

// Next keeps useSearchParams in step with history.pushState / replaceState, so the URL can be written at once.
function writeUrl(paging: Paging, mode: 'push' | 'replace') {
  const query = withPaging(window.location.search, paging);
  const url = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
  if (mode === 'push') window.history.pushState(window.history.state, '', url);
  else window.history.replaceState(window.history.state, '', url);
}

/**
 * The page and page size of a list, kept in the URL (?page=3&pageSize=50) so a refresh, the back button and a
 * shared link keep the position.
 * - `resetKey` stands for the list's filters: when it changes the list goes back to page 1, in the same render
 *   (so the new filters are fetched once, not first with the old page number).
 * - `total`, once known, pulls an out-of-range page (?page=99) back to the last page.
 * Changing the page adds a history entry; the resets and the clamp replace the current one.
 */
export function useUrlPaging(resetKey: string, total?: number | null) {
  const searchParams = useSearchParams();
  const { page: urlPage, pageSize } = parsePaging(searchParams);

  const [anchor, setAnchor] = useState(resetKey);
  const requested = resetKey === anchor ? urlPage : 1;
  const page = total == null ? requested : clampPage(requested, total, pageSize);

  useEffect(() => {
    if (resetKey === anchor) return;
    setAnchor(resetKey);
    if (urlPage !== 1) writeUrl({ page: 1, pageSize }, 'replace');
  }, [resetKey, anchor, urlPage, pageSize]);

  useEffect(() => {
    if (page !== requested) writeUrl({ page, pageSize }, 'replace');
  }, [page, requested, pageSize]);

  const setPage = useCallback((next: number) => writeUrl({ page: next, pageSize }, 'push'), [pageSize]);
  const setPageSize = useCallback((next: number) => writeUrl({ page: 1, pageSize: next }, 'push'), []);

  return { page, pageSize, setPage, setPageSize };
}
