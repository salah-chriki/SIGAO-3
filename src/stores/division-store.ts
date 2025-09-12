import { create } from 'zustand';
import type { Division } from '@/lib/types';
import { getDivisions } from '@/lib/data';

interface DivisionState {
  divisions: Division[];
  fetchDivisions: () => Promise<void>;
  retryFetch: () => Promise<void>;
  reset: () => void;
  _hydrated: boolean;
}

const initialState = {
    divisions: [],
    _hydrated: false,
};

export const useDivisionStore = create<DivisionState>((set, get) => ({
  ...initialState,
  fetchDivisions: async () => {
    if (get()._hydrated) return;
    try {
      const divisions = await getDivisions();
      set({ divisions, _hydrated: true });
    } catch (error) {
      console.error("Error in fetchDivisions:", error);
      // If it's an authentication error, don't mark as hydrated so it can retry later
      if (error instanceof Error && error.message.includes('401')) {
        console.warn("Authentication required for divisions. Will retry when authenticated.");
        return;
      }
      // For other errors, still mark as hydrated to prevent infinite retries
      set({ _hydrated: true });
    }
  },
  retryFetch: async () => {
    // Force a retry by resetting hydration status
    set({ _hydrated: false });
    await get().fetchDivisions();
  },
  reset: () => set(initialState)
}));
