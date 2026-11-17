import { useEffect } from 'react';
import { create } from 'zustand';
import { getAlerts } from '@/lib/data';
import { visibleAlerts, type Alert } from '@/lib/alerts';
import { logger } from '@/lib/logger';

/**
 * The header button shows the 6 most urgent alerts and the dashboard digest 4: only those are downloaded, with the
 * count of all of them (GET alerts?top=). The whole list (4.5 MB for an Admin of 5,000 dossiers, on every page) is
 * read only while a page that lists every alert is open (useFullAlertList: /alertes).
 */
export const HEADER_ALERTS = 6;
let fullListViewers = 0;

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
  /** The most urgent first: all of them while /alertes is open, else the first HEADER_ALERTS */
  alerts: Alert[];
  /** Visible alerts (not info) in all, and the critical ones among them, whatever `alerts` holds */
  total: number;
  criticalCount: number;
  /** `alerts` is the whole list */
  complete: boolean;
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

const initialState = {
  alerts: [] as Alert[],
  total: 0,
  criticalCount: 0,
  complete: false,
  loaded: false,
  error: false,
  loading: false,
  generatedAt: undefined,
};

const FRESH_MS = 30_000;
let inFlight: Promise<void> | null = null;
/** The request on its way reads the whole list */
let inFlightFull = false;
let fetchedAt = 0;
/** A change happened while a request was on its way: its answer may predate the change, read again after it */
let staleAfterCurrent = false;
/** Bumped by reset (sign-out): an answer for the previous session is dropped */
let generation = 0;

export const useAlertStore = create<AlertState>((set, get) => ({
  ...initialState,
  refresh: options => {
    const full = fullListViewers > 0;
    if (inFlight) {
      if (options?.force || (full && !inFlightFull)) staleAfterCurrent = true;
      return inFlight;
    }
    if (!options?.force && Date.now() - fetchedAt < FRESH_MS && (!full || get().complete)) return Promise.resolve();
    const mine = generation;
    set({ loading: true });
    inFlightFull = full;
    inFlight = getAlerts(undefined, full ? undefined : HEADER_ALERTS)
      .then(response => {
        if (mine !== generation) return;
        fetchedAt = Date.now();
        const alerts = response?.alerts ?? [];
        const visible = visibleAlerts(alerts);
        set({
          alerts,
          // an older API sends neither: the list is then whole
          total: response?.total ?? visible.length,
          criticalCount: response?.criticalCount ?? visible.filter(a => a.severity === 'critical').length,
          complete: full || response?.total == null,
          generatedAt: response?.generatedAt,
          loaded: true,
          error: false,
        });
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

/** For a page that lists every alert: the store reads the whole list while it is mounted, and at once. */
export function useFullAlertList() {
  useEffect(() => {
    fullListViewers++;
    // not forced: refresh() reads the whole list unless it already has it, and a header request on its way is read
    // again whole after it; forcing asked a second time when the whole list was already on its way
    void useAlertStore.getState().refresh();
    return () => {
      fullListViewers--;
    };
  }, []);
}

/** A dossier changed (workflow step, document, reading): its alerts may have too. Safe to call from anywhere. */
export function invalidateAlerts() {
  fetchedAt = 0;
  void useAlertStore.getState().refresh({ force: true });
}
