import { create } from 'zustand';
import type { Division } from '@/lib/types';

interface DivisionState {
  divisions: Division[];
  initializeDivisions: (divisions: Division[]) => void;
}

export const useDivisionStore = create<DivisionState>((set) => ({
  divisions: [],
  initializeDivisions: (divisions) => set({ divisions }),
}));
