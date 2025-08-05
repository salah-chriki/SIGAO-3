import { create } from 'zustand';
import type { Division } from '@/lib/types';
import { getDivisions } from '@/lib/data';

interface DivisionState {
  divisions: Division[];
  fetchDivisions: () => Promise<void>;
  _hydrated: boolean;
}

export const useDivisionStore = create<DivisionState>((set, get) => ({
  divisions: [],
  _hydrated: false,
  fetchDivisions: async () => {
    if (get()._hydrated) return;
    try {
      const divisions = await getDivisions();
      set({ divisions, _hydrated: true });
    } catch (error) {
      console.error("Error in fetchDivisions:", error);
    }
  },
}));
