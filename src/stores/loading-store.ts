import { create } from 'zustand';

interface LoadingState {
  isLoading: boolean;
  /** Set once sign-out starts and never cleared: the page is replaced by /login */
  isLoggingOut: boolean;
  /** What the sign-out overlay says */
  logoutLabel: string;
  startLoading: () => void;
  stopLoading: () => void;
  startLogout: (label?: string) => void;
}

export const useLoadingStore = create<LoadingState>(set => ({
  isLoading: false,
  isLoggingOut: false,
  logoutLabel: 'Déconnexion en cours',
  startLoading: () => set({ isLoading: true }),
  stopLoading: () => set({ isLoading: false }),
  startLogout: (label = 'Déconnexion en cours') => set({ isLoggingOut: true, logoutLabel: label }),
}));
