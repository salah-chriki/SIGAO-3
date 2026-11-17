import { create } from 'zustand';
import type { Direction } from '@/lib/types';
import { getDirections } from '@/lib/data';
import { logger } from '@/lib/logger';

interface DirectionState {
  directions: Direction[];
  // `preloaded` lets the batched session start-up hand in data it already fetched (perf/adr/0001)
  fetchDirections: (preloaded?: Promise<Direction[]>) => Promise<void>;
  retryFetch: () => Promise<void>;
  reset: () => void;
  _hydrated: boolean;
}

let loading: Promise<void> | null = null;

const initialState = {
  directions: [],
  _hydrated: false,
};

export const useDirectionStore = create<DirectionState>((set, get) => ({
  ...initialState,
  fetchDirections: preloaded => {
    if (get()._hydrated) return Promise.resolve();
    // a load on its way is shared: a page asking while the session start-up loads them used to ask a second time
    if (!preloaded && loading) return loading;
    const run = async () => {
      try {
        const directions = await (preloaded ?? getDirections());
        set({ directions, _hydrated: true });
      } catch (error) {
        logger.error('Error in fetchDirections:', error);
        // If it's an authentication error, don't mark as hydrated so it can retry later
        if (error instanceof Error && error.message.includes('401')) {
          logger.warn('Authentication required for directions. Will retry when authenticated.');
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
    await get().fetchDirections();
  },
  reset: () => set(initialState),
}));
