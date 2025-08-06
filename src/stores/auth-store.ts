
'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { User } from '@/lib/types';
import { getApiBaseUrl } from '@/lib/api-config';
import { useProjectStore } from './project-store';
import { useProjectMasterStore } from './project-master-store';
import { useNotificationStore } from './notification-store';
import { useUserStore } from './user-store';
import { useDirectionStore } from './direction-store';
import { useDivisionStore } from './division-store';

const API_URL = getApiBaseUrl();

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (credentials: { email: string; password: string }) => Promise<{user: User, token: string}>;
  logout: () => void;
  restoreSession: () => Promise<boolean>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,

      login: async (credentials) => {
        const response = await fetch(`${API_URL}/Auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(credentials),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.message || 'Identifiants invalides');
        }

        const { user, token } = await response.json();
        set({ user, token, isAuthenticated: true });

        // Fetch user-specific and global data after login
        await useDirectionStore.getState().fetchDirections();
        await useDivisionStore.getState().fetchDivisions();
        if (user.role === 'Admin') {
          await useUserStore.getState().fetchAllUsers();
        }
        await useProjectStore.getState().fetchProjects();
        await useProjectMasterStore.getState().fetchProjectMasters();
        await useNotificationStore.getState().fetchNotifications(user.id);
        return { user, token };
      },

      logout: () => {
        // Clear all stores on logout
        useProjectStore.getState().reset();
        useProjectMasterStore.getState().reset();
        useNotificationStore.getState().reset();
        useUserStore.getState().reset();
        set({ user: null, token: null, isAuthenticated: false });
      },

      restoreSession: async () => {
        const { token } = get();
        if (!token) return false;

        try {
          const response = await fetch(`${API_URL}/api/users/me`, {
            headers: { 'Authorization': `Bearer ${token}` },
          });

          if (!response.ok) {
            throw new Error('Session invalide');
          }

          const user = await response.json();
          set({ user, isAuthenticated: true });

          // Fetch other data
          await useDirectionStore.getState().fetchDirections();
          await useDivisionStore.getState().fetchDivisions();
          if (user.role === 'Admin') {
            await useUserStore.getState().fetchAllUsers();
          }
          await useProjectStore.getState().fetchProjects();
          await useProjectMasterStore.getState().fetchProjectMasters();
          await useNotificationStore.getState().fetchNotifications(user.id);

          return true;
        } catch (error) {
          console.error("Échec de la restauration de la session:", error);
          get().logout(); // Clear invalid session
          return false;
        }
      },
    }),
    {
      name: 'auth-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ token: state.token }), // Only persist the token
    }
  )
);
