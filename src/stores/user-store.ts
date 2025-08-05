
'use client';

import type { User } from '@/lib/types';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { getApiBaseUrl } from '@/lib/api-config';

const API_URL = getApiBaseUrl();

interface UserState {
  currentUser: User | null;
  allUsers: User[];
  setCurrentUser: (user: User | null) => void;
  fetchAllUsers: () => Promise<void>;
  _hasHydrated: boolean;
  setHasHydrated: (hydrated: boolean) => void;
}

export const useUserStore = create<UserState>()(
  persist(
    (set, get) => ({
      currentUser: null,
      allUsers: [],
      _hasHydrated: false,
      setHasHydrated: (hydrated) => set({ _hasHydrated: hydrated }),
      setCurrentUser: (user) => set({ currentUser: user }),
      fetchAllUsers: async () => {
        // This function will be called on-demand now
        try {
          const response = await fetch(`${API_URL}/users`);
          if (!response.ok) {
            throw new Error(`Failed to fetch users: ${response.statusText}`);
          }
          const users = await response.json();
          if (Array.isArray(users)) {
             set({ allUsers: users });
          }
        } catch (error) {
          console.error("Error in fetchAllUsers:", error);
        }
      },
      rehydrate: () => {
        // This is a manual way to trigger rehydration if needed.
        // The persist middleware handles most of this automatically.
        // You can add more complex rehydration logic here if necessary.
      }
    }),
    {
      name: 'sigao-user-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ currentUser: state.currentUser }),
       onRehydrateStorage: () => (state) => {
        if (state) {
          state.setHasHydrated(true);
        }
      }
    }
  )
);
