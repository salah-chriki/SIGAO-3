'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { clampPage, parsePaging, withPaging, type Paging } from '@/lib/pagination';

/**
 * The page and page size of a list, kept in the URL (?page=3&pageSize=50) so a refresh, the back button and a
 * shared link keep the position.
 * - `resetKey` stands for the list's filters: when it changes the list goes back to page 1, in the same render
 *   (so the new filters are fetched once, not first with the old page number).
 * - `total`, once known, pulls an out-of-range page (?page=99) back to the last page.
 * Changing the page adds a history entry; the resets and the clamp replace the current one.
 *
 * The URL is written with the router (not history.pushState): the lists are fetched by server actions, and Next
 * queues router navigations and server actions together, while a bare history write can orphan one in flight.
 * The router answers a moment later, so the new value is also held here until the URL shows it (or moves on).
 * `settled` is false meanwhile, and in the render where a filter change or a clamp is still to be written to the
 * URL: a server action started during a router navigation can hang, so the list waits for the URL before it
 * fetches (useServerPage's `enabled`).
 */
export function useUrlPaging(resetKey: string, total?: number | null) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const fromUrl = parsePaging(searchParams);

  const [forced, setForced] = useState<{ paging: Paging; at: string } | null>(null);
  const latestSearch = useRef(search);
  const issued = useRef('');
  latestSearch.current = search;
  const current = forced && forced.at === search ? forced.paging : fromUrl;

  useEffect(() => {
    issued.current = ''; // the URL moved: the same navigation may be asked for again
  }, [search]);

  // A held value is dropped once the URL has moved: to the value (done) or elsewhere (the back button).
  // The timer is only a safety net for a router that never answers.
  useEffect(() => {
    if (!forced) return;
    if (forced.at !== search) {
      setForced(null);
      return;
    }
    const timer = setTimeout(() => setForced(null), 15000);
    return () => clearTimeout(timer);
  }, [forced, search]);

  const write = useCallback(
    (next: Paging, mode: 'push' | 'replace') => {
      const query = withPaging(latestSearch.current, next);
      if (query === latestSearch.current) return; // the URL already says it
      const key = `${latestSearch.current}→${query}`;
      if (issued.current === key) return; // this very navigation is already on its way
      issued.current = key;
      setForced({ paging: next, at: latestSearch.current });
      router[mode](`${pathname}${query ? `?${query}` : ''}`, { scroll: false });
    },
    [router, pathname]
  );

  const [anchor, setAnchor] = useState(resetKey);
  const requested = resetKey === anchor ? current.page : 1;
  const page = total == null ? requested : clampPage(requested, total, current.pageSize);
  const pageSize = current.pageSize;

  useEffect(() => {
    if (resetKey === anchor) return;
    setAnchor(resetKey);
    if (current.page !== 1) write({ page: 1, pageSize }, 'replace');
  }, [resetKey, anchor, current.page, pageSize, write]);

  useEffect(() => {
    if (page !== requested) write({ page, pageSize }, 'replace');
  }, [page, requested, pageSize, write]);

  const setPage = useCallback((next: number) => write({ page: next, pageSize }, 'push'), [write, pageSize]);
  const setPageSize = useCallback((next: number) => write({ page: 1, pageSize: next }, 'push'), [write]);

  const settled = forced === null && resetKey === anchor && page === requested;

  return { page, pageSize, setPage, setPageSize, settled };
}
