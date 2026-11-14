import { create } from 'zustand';
import { getAlerts } from '@/lib/data';
import type { Alert } from '@/lib/alerts';
import { logger } from '@/lib/logger';

/**
 * The alert centre's list, shared by the header button, the /alertes page and the dashboard digest so they never
 * disagree. The API computes it from the dossiers' state on each call.
 *
 * Freshness: background refreshes (focus, the 2-minute timer, a page mounting) are skipped when the list is under
 * FRESH_MS old. Anything that changes a dossier calls `invalidateAlerts()` (project-store.updateProject, document
 * uploads / replacements / deletions / readings): the list is then re-read at once, and again after any request
 * that was already on its way, since that one may have read the dossier before the change.
 */
interface AlertState {
  alerts: Alert[];
  /** False until the first answer: no view says "nothing to do" before it knows */
  loaded: boolean;
  /** The last refresh failed; the previous list, if any, is kept */
  error: boolean;
  loading: boolean;
  generatedAt?: string;
  /** Re-reads the list unless it is fresh. `force`: always (the panel or page being opened, "Actualiser"). */
  refresh: (options?: { force?: boolean }) => Promise<void>;
  reset: () => void;
}

const initialState = { alerts: [] as Alert[], loaded: false, error: false, loading: false, generatedAt: undefined };

const FRESH_MS = 30_000;
let inFlight: Promise<void> | null = null;
let fetchedAt = 0;
/** A change happened while a request was on its way: its answer may predate the change, read again after it */
let staleAfterCurrent = false;
/** Bumped by reset (sign-out): an answer for the previous session is dropped */
let generation = 0;

export const useAlertStore = create<AlertState>((set, get) => ({
  ...initialState,
  refresh: options => {
    if (inFlight) {
      if (options?.force) staleAfterCurrent = true;
      return inFlight;
    }
    if (!options?.force && Date.now() - fetchedAt < FRESH_MS) return Promise.resolve();
    const mine = generation;
    set({ loading: true });
    inFlight = getAlerts()
      .then(response => {
        if (mine !== generation) return;
        fetchedAt = Date.now();
        set({ alerts: response?.alerts ?? [], generatedAt: response?.generatedAt, loaded: true, error: false });
      })
      .catch(error => {
        if (mine !== generation) return;
        logger.error(error);
        set({ loaded: true, error: true });
      })
      .finally(() => {
        inFlight = null;
        if (mine !== generation) return;
        set({ loading: false });
        if (staleAfterCurrent) {
          staleAfterCurrent = false;
          void get().refresh({ force: true });
        }
      });
    return inFlight;
  },
  reset: () => {
    generation++;
    inFlight = null;
    fetchedAt = 0;
    staleAfterCurrent = false;
    set(initialState);
  },
}));

/** A dossier changed (workflow step, document, reading): its alerts may have too. Safe to call from anywhere. */
export function invalidateAlerts() {
  fetchedAt = 0;
  void useAlertStore.getState().refresh({ force: true });
}
