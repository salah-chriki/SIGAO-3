import { create } from 'zustand';
import type { Division } from '@/lib/types';
import { getDivisions } from '@/lib/data';

interface DivisionState {
  divisions: Division[];
  fetchDivisions: () => Promise<void>;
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
    }
  },
  reset: () => set(initialState)
}));
