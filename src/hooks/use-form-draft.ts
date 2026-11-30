'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { useHasHydrated } from '@/hooks/use-has-hydrated';
import { loadDraft, removeDraft, saveDraft, type StoredDraft } from '@/lib/form-drafts';

export interface UseFormDraftOptions<T> {
  /** Stable id of the form, e.g. "dao-new" or `dao-edit:${projectId}`. */
  formId: string;
  /** The form's current values (plain data: strings, numbers, booleans, dates, arrays, objects). */
  value: T;
  /** Bump when the shape of `value` changes. */
  version?: number;
  /**
   * Whether the form is open and filled with its starting values. Turning it on looks for a saved draft; keep it on
   * while submitting (a page form stays on; a dialog form is on while the dialog is open).
   */
  enabled?: boolean;
  /** A value not worth keeping (nothing typed yet). Defaults to "equal to the first value seen". */
  isEmpty?: (value: T) => boolean;
  /** Wait this long after the last change before saving. */
  debounceMs?: number;
}

export interface FormDraft<T> {
  /** A draft found when the form opened, waiting for the user to restore or discard it. */
  pending: StoredDraft<T> | null;
  /** Take the pending draft (the caller puts `pending.value` back into its state). */
  restore: () => T | undefined;
  /** Drop the pending draft and start fresh. */
  discard: () => void;
  /** Time of the last save, for "Brouillon enregistré à 14:32". */
  savedAt: number | null;
  /** Call after a successful submit, or when the user cancels on purpose. */
  clear: () => void;
}

/**
 * Saves a form to this browser as the user types, and offers it back when the form opens again.
 * Nothing is restored silently: the user chooses (the form may have changed on the server meanwhile).
 */
export function useFormDraft<T>({
  formId,
  value,
  version = 1,
  enabled = true,
  isEmpty,
  debounceMs = 800,
}: UseFormDraftOptions<T>): FormDraft<T> {
  const userId = useAuthStore(state => state.user?.id);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const initial = useRef<string | null>(null);
  const latest = useRef(value);

  // Look for a draft each time the form opens (for a dialog: each time `enabled` turns on), once the page has
  // hydrated (the server has no storage). `decided`: no saving over a pending draft until the user has chosen.
  const hydrated = useHasHydrated();
  const openKey =
    hydrated && userId && enabled
      ? `${userId}
${formId}
${version}`
      : null;
  const [draft, setDraft] = useState<{ key: string | null; pending: StoredDraft<T> | null; decided: boolean }>({
    key: null,
    pending: null,
    decided: false,
  });
  if (draft.key !== openKey) {
    const found = openKey !== null && userId ? loadDraft<T>(userId, formId, version) : null;
    setDraft({ key: openKey, pending: found, decided: openKey !== null && !found });
  }
  const { pending, decided } = draft;

  useEffect(() => {
    latest.current = value;
  });

  useEffect(() => {
    initial.current = null;
  }, [userId, formId, version, enabled]);

  const worthSaving = useCallback(
    (v: T) => {
      const serialised = JSON.stringify(v);
      if (initial.current === null) initial.current = serialised;
      return isEmpty ? !isEmpty(v) : serialised !== initial.current;
    },
    [isEmpty]
  );

  const flush = useCallback(() => {
    if (!userId || !enabled || !decided) return;
    if (!worthSaving(latest.current)) return;
    if (saveDraft(userId, formId, latest.current, version)) setSavedAt(Date.now());
  }, [userId, enabled, decided, formId, version, worthSaving]);

  // Debounced save on every change
  useEffect(() => {
    if (!userId || !enabled) return;
    worthSaving(value); // records the initial value on first run
    const timer = setTimeout(flush, debounceMs);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(value), userId, enabled, debounceMs, flush]);

  // Save right away when the tab is hidden or closed: no debounce to lose
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [flush]);

  const restore = useCallback(() => {
    const value = pending?.value;
    initial.current = null; // the restored value becomes the new baseline
    setDraft(d => ({ ...d, pending: null, decided: true }));
    return value;
  }, [pending]);

  const discard = useCallback(() => {
    if (userId) removeDraft(userId, formId);
    setDraft(d => ({ ...d, pending: null, decided: true }));
  }, [userId, formId]);

  const clear = useCallback(() => {
    if (userId) removeDraft(userId, formId);
    initial.current = JSON.stringify(latest.current);
    setSavedAt(null);
    setDraft(d => ({ ...d, pending: null }));
  }, [userId, formId]);

  return { pending, restore, discard, savedAt, clear };
}
