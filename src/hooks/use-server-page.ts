'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PagedResult } from '@/lib/data';

/**
 * Loads one page of a list the server pages. `fetchPage` must change (useCallback) exactly when the page, the page
 * size or a filter does. While the next page loads the previous rows stay (`loading` is true), and the answer to a
 * request that a newer one superseded is dropped. `reload()` fetches the current page again (after an edit or a delete).
 * While `enabled` is false nothing is fetched (the URL is still catching up with the page, see useUrlPaging).
 */
export function useServerPage<T>(fetchPage: () => Promise<PagedResult<T>>, enabled = true) {
  const [result, setResult] = useState<PagedResult<T> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [reloads, setReloads] = useState(0);
  const latest = useRef(0);
  const fetched = useRef<{ fetchPage: unknown; reloads: number } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    // enabling again after the same page was fetched is not a reason to fetch it twice
    if (fetched.current?.fetchPage === fetchPage && fetched.current.reloads === reloads) return;
    fetched.current = { fetchPage, reloads };
    const id = ++latest.current;
    setLoading(true);
    fetchPage()
      .then(r => {
        if (id !== latest.current) return;
        setResult(r);
        setError(null);
      })
      .catch(e => {
        if (id === latest.current) setError(e);
      })
      .finally(() => {
        if (id === latest.current) setLoading(false);
      });
  }, [fetchPage, enabled, reloads]);

  const reload = useCallback(() => setReloads(n => n + 1), []);

  return { result, loading, error, reload };
}
