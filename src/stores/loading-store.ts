import { create } from 'zustand';

interface LoadingState {
  isLoading: boolean;
  /** Set once sign-out starts and never cleared: the page is replaced by /login */
  isLoggingOut: boolean;
  startLoading: () => void;
  stopLoading: () => void;
  startLogout: () => void;
}

export const useLoadingStore = create<LoadingState>(set => ({
  isLoading: false,
  isLoggingOut: false,
  startLoading: () => set({ isLoading: true }),
  stopLoading: () => set({ isLoading: false }),
  startLogout: () => set({ isLoggingOut: true }),
}));
