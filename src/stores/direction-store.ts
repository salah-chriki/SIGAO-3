import { create } from 'zustand';
import type { Direction } from '@/lib/types';
import { getDirections } from '@/lib/data';

interface DirectionState {
  directions: Direction[];
  fetchDirections: () => Promise<void>;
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
    }
  },
  reset: () => set(initialState),
}));
