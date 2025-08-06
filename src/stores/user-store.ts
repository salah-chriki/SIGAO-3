
'use client';

import type { User } from '@/lib/types';
import { create } from 'zustand';
import { getApiBaseUrl } from '@/lib/api-config';

const API_URL = getApiBaseUrl();

interface UserState {
  currentUser: User | null;
  setCurrentUser: (user: User | null) => void;
  allUsers: User[];
  fetchUsers: () => Promise<void>;
  _hydrated: boolean;
}

const initialState = {
  currentUser: null,
  allUsers: [],
  _hydrated: false,
};

export const useUserStore = create<UserState>()(
    (set, get) => ({
      ...initialState,
      setCurrentUser: (user) => set({ currentUser: user }),
      fetchUsers: async () => {
        if(get()._hydrated) return;
        try {
          const response = await fetch(`${API_URL}/users`);
          if (!response.ok) {
            throw new Error('Failed to fetch users');
          }
          const users = await response.json();
          if (Array.isArray(users)) {
             set({ allUsers: users, _hydrated: true });
          }
        } catch (error) {
          console.error("Error in fetchUsers:", error);
        }
      },
    })
);
