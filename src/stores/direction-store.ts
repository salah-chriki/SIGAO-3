import { create } from 'zustand';
import type { Direction } from '@/lib/types';

interface DirectionState {
  directions: Direction[];
  initializeDirections: (directions: Direction[]) => void;
}

export const useDirectionStore = create<DirectionState>((set) => ({
  directions: [],
  initializeDirections: (directions) => set({ directions }),
}));
