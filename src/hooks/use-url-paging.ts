'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { clampPage, parsePaging, withPaging, type Paging } from '@/lib/pagination';

/**
 * The page and page size of a list, kept in the URL (?page=3&pageSize=50) so a refresh, the back button and a
 * shared link keep the position.
 * - `resetKey` stands for the list's filters: when it changes the list goes back to page 1, in the same render
 *   (so the new filters are fetched once, not first with the old page number).
 *   When the URL itself moved with the filters (Back to an earlier view, a link), its page is the right one: kept.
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

  // a value asked for, held until the URL shows it; dropped once the URL has moved: to the value (done) or
  // elsewhere (the back button)
  const [forced, setForced] = useState<{ paging: Paging; at: string; mode: 'push' | 'replace' } | null>(null);
  const held = forced && forced.at === search ? forced : null;
  if (forced && !held) setForced(null);
  const current = held ? held.paging : fromUrl;
  const issued = useRef('');

  const write = useCallback(
    (next: Paging, mode: 'push' | 'replace') => {
      if (withPaging(search, next) === search) return; // the URL already says it
      setForced({ paging: next, at: search, mode });
    },
    [search]
  );

  const [anchor, setAnchor] = useState({ key: resetKey, search });
  // the total still on screen when the filters changed: it counts the earlier list, so it can't judge the new page
  const [staleTotal, setStaleTotal] = useState<number | null>(null);
  const filtersChanged = resetKey !== anchor.key;
  const resets = filtersChanged && search === anchor.search;
  if (filtersChanged || search !== anchor.search) setAnchor({ key: resetKey, search });
  if (filtersChanged) {
    setStaleTotal(total ?? null);
    if (resets && current.page !== 1) write({ page: 1, pageSize: current.pageSize }, 'replace');
  } else if (staleTotal !== null && total !== staleTotal) setStaleTotal(null);
  const requested = resets ? 1 : current.page;
  const judged = total != null && !filtersChanged && total !== staleTotal;
  const page = judged ? clampPage(requested, total, current.pageSize) : requested;
  const pageSize = current.pageSize;
  if (page !== requested) write({ page, pageSize }, 'replace');

  useEffect(() => {
    issued.current = ''; // the URL moved: the same navigation may be asked for again
  }, [search]);

  // Ask the router for the held value. The timer is only a safety net for a router that never answers.
  useEffect(() => {
    if (!held) return;
    const query = withPaging(held.at, held.paging);
    const key = `${held.at}→${query}`;
    if (issued.current !== key) {
      issued.current = key; // this very navigation is on its way: not asked for twice
      router[held.mode](`${pathname}${query ? `?${query}` : ''}`, { scroll: false });
    }
    const timer = setTimeout(() => setForced(null), 15000);
    return () => clearTimeout(timer);
  }, [held, router, pathname]);

  const setPage = useCallback((next: number) => write({ page: next, pageSize }, 'push'), [write, pageSize]);
  const setPageSize = useCallback((next: number) => write({ page: 1, pageSize: next }, 'push'), [write]);

  const settled = held === null && !filtersChanged && page === requested;

  return { page, pageSize, setPage, setPageSize, settled };
}
