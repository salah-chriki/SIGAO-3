import { create } from 'zustand';
import type { Direction } from '@/lib/types';
import { getDirections } from '@/lib/data';

interface DirectionState {
  directions: Direction[];
  fetchDirections: () => Promise<void>;
  retryFetch: () => Promise<void>;
  reset: () => void;
  _hydrated: boolean;
}

const initialState = {
  directions: [],
  _hydrated: false,
};

export const useDirectionStore = create<DirectionState>((set, get) => ({
  ...initialState,
  fetchDirections: async () => {
    if (get()._hydrated) return;
    try {
      const directions = await getDirections();
      set({ directions, _hydrated: true });
    } catch (error) {
      console.error("Error in fetchDirections:", error);
      // If it's an authentication error, don't mark as hydrated so it can retry later
      if (error instanceof Error && error.message.includes('401')) {
        console.warn("Authentication required for directions. Will retry when authenticated.");
        return;
      }
      // For other errors, still mark as hydrated to prevent infinite retries
      set({ _hydrated: true });
    }
  },
  retryFetch: async () => {
    // Force a retry by resetting hydration status
    set({ _hydrated: false });
    await get().fetchDirections();
  },
  reset: () => set(initialState),
}));