import { create } from 'zustand';
import type { Direction } from '@/lib/types';
import { getApiBaseUrl } from '@/lib/api-config';
import { getDirections } from '@/lib/data';

const API_URL = getApiBaseUrl();

interface DirectionState {
  directions: Direction[];
  fetchDirections: () => Promise<void>;
  _hydrated: boolean;
}

export const useDirectionStore = create<DirectionState>((set, get) => ({
  directions: [],
  _hydrated: false,
  fetchDirections: async () => {
    if (get()._hydrated) return;
    try {
      const directions = await getDirections();
      set({ directions, _hydrated: true });
    } catch (error) {
      console.error("Error in fetchDirections:", error);
    }
  },
}));
