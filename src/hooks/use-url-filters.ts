'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { writeUrlParams } from '@/hooks/use-url-param';

/** "No filter" for a select; a text filter's "no filter" is the empty string */
export const ANY = 'all';

export interface UrlFilterSpec<K extends string> {
  /** Each filter's URL parameter (French, like ?vue=etapes): { search: 'q', directionId: 'direction' } */
  params: Record<K, string>;
  /** The free-text filters: debounced, empty when unset. The others are selects: applied at once, 'all' when unset. */
  text?: readonly NoInfer<K>[];
  /** Debounce of the text filters, in ms */
  delay?: number;
  /**
   * The list is filtered in the browser, not by the server: the URL is written with the browser's history, without a
   * navigation, and several such filters can share a page.
   */
  local?: boolean;
}

export type Filters<K extends string> = Record<K, string>;

/**
 * A list's filters, kept in the URL (?q=&direction=…) like its page number: coming back from a detail page, a refresh
 * or a shared link shows the same filtered list.
 * - `values` is what the inputs show; `applied` is what the URL says, the filters the list is fetched / filtered with.
 *   A select is applied at once; a text input is written to the URL `delay` ms after the last keystroke.
 * - `setFilters` changes several filters in one navigation (a direction and the division that depends on it).
 * - Each change is a history entry, so Back restores the earlier filters; typing on in a search box replaces the entry
 *   its first letters made, so one search is one step back.
 * - Each write also drops ?page=, in the same navigation, so the paging hook never resets the page against a URL that
 *   hasn't caught up yet.
 * - A value from the URL is used as it is: when it names something the user can't choose (a direction outside their
 *   scope), the server simply returns nothing for it and the "Réinitialiser" button clears it.
 */
const NO_TEXT: readonly never[] = [];

/** `params` and `text` must be stable (module constants): they key the memoised values the list fetches with. */
export function useUrlFilters<K extends string>({
  params: paramNames,
  text = NO_TEXT,
  delay = 300,
  local = false,
}: UrlFilterSpec<K>) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlQuery = searchParams?.toString() ?? '';

  const keys = useMemo(() => Object.keys(paramNames) as K[], [paramNames]);
  const isText = useCallback((key: K) => (text as readonly string[]).includes(key), [text]);
  const empty = useCallback((key: K) => (isText(key) ? '' : ANY), [isText]);

  const applied = useMemo(() => {
    const url = new URLSearchParams(urlQuery);
    return Object.fromEntries(keys.map(k => [k, url.get(paramNames[k])?.trim() || empty(k)])) as Filters<K>;
  }, [urlQuery, keys, paramNames, empty]);

  const [values, setValues] = useState<Filters<K>>(applied);
  // The last filters this page wrote: when the URL comes back with them, it's our own write arriving, and the search
  // box may already hold more keystrokes, so it's left alone. Any other change (back, forward, a link) wins.
  const written = useRef(JSON.stringify(applied));
  useEffect(() => {
    const value = JSON.stringify(applied);
    if (value === written.current) return;
    written.current = value;
    setValues(applied);
  }, [applied]);

  // The query left by the last write that only changed a text filter: the next letters replace that entry
  const typed = useRef<string | null>(null);

  const write = useCallback(
    (next: Filters<K>, typing = false) => {
      const url = new URLSearchParams(urlQuery);
      const normalised = { ...next };
      for (const key of keys) {
        const value = next[key].trim();
        normalised[key] = value || empty(key);
        if (value && value !== ANY) url.set(paramNames[key], value);
        else url.delete(paramNames[key]);
      }
      url.delete('page');
      written.current = JSON.stringify(normalised);
      const query = url.toString();
      if (query === urlQuery) return;
      const mode = typing && typed.current === urlQuery ? 'replace' : 'push';
      typed.current = typing ? query : null;
      if (local) {
        const changes = keys.map(key => [paramNames[key], url.get(paramNames[key])] as const);
        writeUrlParams({ ...Object.fromEntries(changes), page: null }, mode);
      } else {
        router[mode](`${pathname}${query ? `?${query}` : ''}`, { scroll: false });
      }
    },
    [router, pathname, urlQuery, keys, paramNames, empty, local]
  );

  const setFilters = useCallback(
    (changes: Partial<Filters<K>>) => {
      const next = { ...values, ...changes } as Filters<K>;
      setValues(next);
      // the selects apply at once, with the text filters as the URL has them; the text inputs wait for the pause below
      const onlyText = (Object.keys(changes) as K[]).every(isText);
      if (!onlyText) {
        const withAppliedText = { ...next };
        for (const key of keys) if (isText(key) && !(key in changes)) withAppliedText[key] = applied[key];
        write(withAppliedText);
      }
    },
    [values, applied, keys, isText, write]
  );

  const setFilter = useCallback(
    (key: K, value: string) => setFilters({ [key]: value } as Partial<Filters<K>>),
    [setFilters]
  );

  // The text inputs reach the URL after a pause in typing
  const pendingText = keys.some(k => isText(k) && values[k].trim() !== applied[k]);
  useEffect(() => {
    if (!pendingText) return;
    const timer = setTimeout(() => {
      const next = { ...applied };
      for (const key of keys) if (isText(key)) next[key] = values[key];
      write(next, true);
    }, delay);
    return () => clearTimeout(timer);
  }, [pendingText, values, applied, keys, isText, write, delay]);

  const reset = useCallback(() => {
    const cleared = Object.fromEntries(keys.map(k => [k, empty(k)])) as Filters<K>;
    setValues(cleared);
    write(cleared);
  }, [keys, empty, write]);

  /** How many filters narrow the list (inputs included, so the reset button shows from the first keystroke) */
  const activeCount = keys.filter(k => {
    const value = isText(k) ? values[k].trim() : applied[k];
    return value !== '' && value !== ANY;
  }).length;

  /** A stable key of the applied filters, for the paging hook's reset */
  const appliedKey = JSON.stringify(applied);

  return { values, applied, appliedKey, setFilter, setFilters, reset, activeCount, isFiltered: activeCount > 0 };
}
