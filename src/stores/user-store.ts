
'use client';

import type { User } from '@/lib/types';
import { create } from 'zustand';
import { getApiBaseUrl } from '@/lib/api-config';
import { getUsers } from '@/lib/data';

const API_URL = getApiBaseUrl();

interface UserState {
  allUsers: User[];
  fetchAllUsers: () => Promise<void>;
  reset: () => void;
}

const initialState = {
  allUsers: [],
};

export const useUserStore = create<UserState>()(
    (set, get) => ({
      ...initialState,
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
      reset: () => {
        set(initialState);
      }
    })
);
