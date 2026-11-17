import { create } from 'zustand';
import type { Division } from '@/lib/types';
import { getDivisions } from '@/lib/data';
import { logger } from '@/lib/logger';

interface DivisionState {
  divisions: Division[];
  // `preloaded` lets the batched session start-up hand in data it already fetched (perf/adr/0001)
  fetchDivisions: (preloaded?: Promise<Division[]>) => Promise<void>;
  retryFetch: () => Promise<void>;
  reset: () => void;
  _hydrated: boolean;
}

let loading: Promise<void> | null = null;

const initialState = {
  divisions: [],
  _hydrated: false,
};

export const useDivisionStore = create<DivisionState>((set, get) => ({
  ...initialState,
  fetchDivisions: preloaded => {
    if (get()._hydrated) return Promise.resolve();
    // a load on its way is shared: a page asking while the session start-up loads them used to ask a second time
    if (!preloaded && loading) return loading;
    const run = async () => {
      try {
        const divisions = await (preloaded ?? getDivisions());
        set({ divisions, _hydrated: true });
      } catch (error) {
        logger.error('Error in fetchDivisions:', error);
        // If it's an authentication error, don't mark as hydrated so it can retry later
        if (error instanceof Error && error.message.includes('401')) {
          logger.warn('Authentication required for divisions. Will retry when authenticated.');
          return;
        }
        // For other errors, still mark as hydrated to prevent infinite retries
        set({ _hydrated: true });
      }
    };
    loading = run().finally(() => {
      loading = null;
    });
    return loading;
  },
  retryFetch: async () => {
    // Force a retry by resetting hydration status
    set({ _hydrated: false });
    await get().fetchDivisions();
  },
  reset: () => set(initialState),
}));
