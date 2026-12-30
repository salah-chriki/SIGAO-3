'use client';

import { useCallback } from 'react';
import { useSearchParams } from 'next/navigation';

// The view state of what is filtered, sorted or switched in the browser (tabs, a dashboard's filters): it lives in the
// URL like the server lists' filters (useUrlFilters), but is written with the browser's history, which Next follows
// without a server round trip.

/** How many entries of this page's history are view changes: what a page's own « Retour » must step over */
export const viewDepth = (): number => {
  const depth = (window.history.state as { viewDepth?: unknown } | null)?.viewDepth;
  return typeof depth === 'number' ? depth : 0;
};

/**
 * Sets (or, with null, removes) URL parameters, as a new history entry so Back restores the earlier view; `replace`
 * for a change that is only the next step of the last one (more letters in a search). Reads the current URL, so two
 * filters of one page never undo each other's writes. Nothing is written when the URL already says it.
 */
export function writeUrlParams(changes: Record<string, string | null>, mode: 'push' | 'replace' = 'push') {
  const url = new URL(window.location.href);
  for (const [name, value] of Object.entries(changes)) {
    if (value) url.searchParams.set(name, value);
    else url.searchParams.delete(name);
  }
  if (url.search === window.location.search) return;
  // A state of our own, not history.state: Next skips its useSearchParams sync when given its own internal state
  if (mode === 'push') window.history.pushState({ viewDepth: viewDepth() + 1 }, '', url);
  else window.history.replaceState({ viewDepth: viewDepth() }, '', url);
}

/**
 * One view choice kept in the URL (?onglet=regles). `allowed` lists the valid values: anything else in the URL falls
 * back to `fallback`, which is left out of the URL. `clear` names parameters that a change drops (a tab's selection).
 */
export function useUrlParam<T extends string = string>(
  name: string,
  fallback: T,
  { allowed, clear }: { allowed?: readonly T[]; clear?: readonly string[] } = {}
) {
  const raw = useSearchParams()?.get(name)?.trim() as T | undefined;
  const value = raw && (!allowed || allowed.includes(raw)) ? raw : fallback;
  const cleared = clear?.join(' ') ?? '';
  const setValue = useCallback(
    (next: T) =>
      writeUrlParams({
        ...Object.fromEntries(
          cleared
            .split(' ')
            .filter(Boolean)
            .map(key => [key, null])
        ),
        [name]: next === fallback ? null : next,
      }),
    [name, fallback, cleared]
  );
  return [value, setValue] as const;
}
