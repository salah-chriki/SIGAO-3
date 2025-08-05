
'use client';

import type { User } from '@/lib/types';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { getApiBaseUrl } from '@/lib/api-config';
import { getUsers } from '@/lib/data';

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
        if(get().allUsers.length > 0) return;
        try {
          const users = await getUsers();
          if (Array.isArray(users)) {
             set({ allUsers: users });
          }
        } catch (error) {
          console.error("Error in fetchAllUsers:", error);
        }
      },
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
