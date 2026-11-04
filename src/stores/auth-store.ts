'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { User } from '@/lib/types';
import type { PasswordStatus } from '@/models/password';
import { getApiBaseUrl } from '@/lib/api-config';
import { useProjectStore } from './project-store';
import { useProjectMasterStore } from './project-master-store';
import { useNotificationStore } from './notification-store';
import { useDirectionStore } from './direction-store';
import { useDivisionStore } from './division-store';
import { fetchFromApi } from '@/lib/api';
import { passwordApiService } from '@/lib/password-api-service';
import { useLoadingStore } from './loading-store';
import { isTokenExpired } from '../lib/auth-utils';
import { isFlagOn } from '@/lib/feature-flags';
import { dashboardReadsProjectList } from '@/lib/per-view-data';
import { getSessionBootstrap, getStartupData, type StartupData, type StartupDataset } from '@/lib/session-bootstrap';

const API_URL = getApiBaseUrl();

// perf/adr/0001 (SESSION_BOOTSTRAP): the start-up datasets come from one server action instead of six.
// Datasets whose store is already loaded aren't requested, as each store's own fetch guard would skip them.
function pendingStartupDatasets(origin: StartupOrigin): StartupDataset[] {
  const pending: StartupDataset[] = ['users', 'notifications'];
  if (!useDirectionStore.getState()._hydrated) pending.push('directions');
  if (!useDivisionStore.getState()._hydrated) pending.push('divisions');
  if (!useProjectStore.getState()._hydrated && projectsAtStartup(origin)) pending.push('projects');
  if (!useProjectMasterStore.getState()._hydrated) pending.push('projectMasters');
  return pending;
}

type StartupOrigin = 'login' | 'restore';

// perf/adr/0002 (PER_VIEW_DATA): on a hard page load (restore) the full project list is not a start-up dataset;
// the pages that read it load it themselves (hooks/use-projects-dataset), so a page that doesn't use it (/daos)
// isn't held back by it. login() still loads it when the dashboard it lands on reads it (the role dashboards,
// until step 4): loading it after the dashboard mounts was slower (SM login 0.73 -> 1.28 s,
// perf/migration/step1-journeys-off-vs-on.md). The Admin/Consultant dashboard doesn't read it since step 2.
function projectsAtStartup(origin: StartupOrigin): boolean {
  if (!isFlagOn('PER_VIEW_DATA')) return true;
  return origin === 'login' && dashboardReadsProjectList(useAuthStore.getState().user?.role);
}

function startupProjects(origin: StartupOrigin, fetchProjects: () => Promise<void>): Promise<void> {
  return projectsAtStartup(origin) ? fetchProjects() : Promise.resolve();
}

// Hands each dataset's outcome to its store's usual fetch, so success and error handling stay the stores' own
function applyStartupData(
  data: StartupData,
  fetchUsers: (preloaded?: Promise<User[]>) => Promise<void>,
  origin: StartupOrigin
) {
  const preloaded = <T>(name: StartupDataset): Promise<T> | undefined => {
    const outcome = data[name];
    if (!outcome) return undefined;
    const promise = outcome.ok ? Promise.resolve(outcome.data as T) : Promise.reject(new Error(outcome.error));
    promise.catch(() => {}); // the store handles the error; this only avoids an unhandled-rejection report
    return promise;
  };
  return Promise.all([
    useDirectionStore.getState().fetchDirections(preloaded('directions')),
    useDivisionStore.getState().fetchDivisions(preloaded('divisions')),
    fetchUsers(preloaded('users')),
    startupProjects(origin, () => useProjectStore.getState().fetchProjects(preloaded('projects'))),
    useProjectMasterStore.getState().fetchProjectMasters(preloaded('projectMasters')),
    useNotificationStore.getState().fetchNotifications(preloaded('notifications')),
  ]);
}

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  allUsers: User[]; // This will now serve as the 'users' array
  passwordStatus: PasswordStatus | null;
  login: (credentials: { email: string; password: string }) => Promise<{ user: User; token: string }>;
  logout: () => void;
  logoutAction: () => Promise<void>;
  /**
   * Validates the stored token, then loads the start-up datasets. `onReady` is called as soon as the user is
   * validated and the password check has passed, before the datasets: the app can render while they load.
   */
  restoreSession: (options?: { onReady?: () => void }) => Promise<boolean>;
  // `preloaded` lets the batched session start-up hand in data it already fetched (perf/adr/0001)
  fetchUsers: (preloaded?: Promise<User[]>) => Promise<void>; // Renamed from fetchAllUsers
  addUser: (userData: Partial<Omit<User, 'id' | 'createdAt' | 'updatedAt'>>) => Promise<User | null>;
  updateUser: (id: string, userData: Partial<Omit<User, 'id' | 'createdAt'>>) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;
  checkPasswordStatus: () => Promise<PasswordStatus | null>;
  handlePasswordExpiration: (passwordStatus: PasswordStatus) => void;
  reset: () => void;
}

/** Clears the stored token and every store's data */
function clearClientSession() {
  localStorage.removeItem('token');
  useProjectStore.getState().reset();
  useProjectMasterStore.getState().reset();
  useNotificationStore.getState().reset();
  useDirectionStore.getState().reset();
  useDivisionStore.getState().reset();
  useAuthStore.getState().reset();
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      allUsers: [],
      passwordStatus: null,

      fetchUsers: async preloaded => {
        // Renamed from fetchAllUsers
        try {
          const users = await (preloaded ?? fetchFromApi<User[]>('users'));
          if (Array.isArray(users)) {
            set({ allUsers: users });
          }
        } catch (error) {
          console.error('Error fetching users:', error);
        }
      },

      addUser: async userData => {
        try {
          const response = await fetchFromApi('users', {
            method: 'POST',
            body: JSON.stringify(userData),
          });
          get().fetchUsers(); // Re-fetch users to update the store
          return response as User;
        } catch (error) {
          console.error('Error adding user:', error);
          return null;
        }
      },

      updateUser: async (id, userData) => {
        try {
          await fetchFromApi(`users/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(userData),
          });
          get().fetchUsers(); // Re-fetch users to update the store
        } catch (error) {
          console.error('Error updating user:', error);
        }
      },

      deleteUser: async id => {
        try {
          await fetchFromApi(`users/${id}`, {
            method: 'DELETE',
          });
          get().fetchUsers(); // Re-fetch users to update the store
        } catch (error) {
          console.error('Error deleting user:', error);
        }
      },

      checkPasswordStatus: async () => {
        const { token } = get();
        if (!token) return null;

        try {
          const passwordStatus = await passwordApiService.getPasswordStatus(token);
          set({ passwordStatus });
          return passwordStatus;
        } catch (error) {
          console.error('Failed to check password status:', error);
          return null;
        }
      },

      handlePasswordExpiration: (passwordStatus: PasswordStatus) => {
        if (passwordStatus.needsChange || passwordStatus.isExpired) {
          // Only redirect if not already on the change-password page
          if (window.location.pathname !== '/change-password') {
            window.location.assign('/change-password');
          }
        }
      },

      login: async credentials => {
        const response = await fetch(`${API_URL}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(credentials),
        });

        if (!response.ok) {
          const errorText = await response.text();
          try {
            const errorData = JSON.parse(errorText);
            throw new Error(errorData.message || 'Identifiants invalides');
          } catch (e) {
            throw new Error(errorText || 'Identifiants invalides');
          }
        }

        // `token` is a placeholder with the real token's expiry: the JWT itself is in an HttpOnly cookie that the
        // server set (src/app/api/auth/login/route.ts) and scripts cannot read
        const { user, token } = await response.json();

        localStorage.setItem('token', token);

        set({ user, token, isAuthenticated: true });

        // Check password status after successful authentication
        try {
          const passwordStatus = await passwordApiService.getPasswordStatus(token);
          set({ passwordStatus });

          // Handle password expiration redirect logic
          if (passwordStatus.needsChange || passwordStatus.isExpired) {
            get().handlePasswordExpiration(passwordStatus);
            // Return a special indicator that redirect has been handled
            throw new Error('PASSWORD_EXPIRED_REDIRECT');
          }
        } catch (error) {
          // If it's our special redirect error, rethrow it
          if (error instanceof Error && error.message === 'PASSWORD_EXPIRED_REDIRECT') {
            throw error;
          }
          console.warn('Failed to check password status:', error);
        }

        // Fetch user-specific and global data after login
        // Add a small delay to ensure cookie is set before making API calls
        await new Promise(resolve => setTimeout(resolve, 100));

        try {
          if (isFlagOn('SESSION_BOOTSTRAP')) {
            await applyStartupData(await getStartupData(pendingStartupDatasets('login')), get().fetchUsers, 'login');
          } else {
            // Independent fetches, run in parallel: each one is a round trip through a server action
            await Promise.all([
              useDirectionStore.getState().fetchDirections(),
              useDivisionStore.getState().fetchDivisions(),
              get().fetchUsers(),
              startupProjects('login', () => useProjectStore.getState().fetchProjects()),
              useProjectMasterStore.getState().fetchProjectMasters(),
              useNotificationStore.getState().fetchNotifications(),
            ]);
          }
        } catch (error) {
          console.warn('Some data fetching failed after login:', error);
        }

        // Return user and token for the login form to access
        return { user, token };
      },

      logout: () => {
        // The session cookie is HttpOnly: only the server can clear it
        void fetch('/api/auth/logout', { method: 'POST', credentials: 'include', keepalive: true }).catch(() => {});
        clearClientSession();
      },

      async logoutAction() {
        // Cover the page first: once the stores are cleared, the page under it falls back to its skeletons
        useLoadingStore.getState().startLogout();
        // Wait for the server to clear the cookie, or /login would still find a session and send the user back
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
        clearClientSession();
        // A full load leaves nothing of the signed-out session behind, and the overlay stays until /login paints
        window.location.replace('/login');
      },

      reset: () => {
        set({ user: null, token: null, isAuthenticated: false, allUsers: [], passwordStatus: null });
      },

      restoreSession: async options => {
        const { token } = get();
        if (!token) return false;

        // Check if token has expired before attempting to validate
        if (isTokenExpired(token)) {
          console.warn('Session token has expired. Logging out.');
          get().logout();
          return false;
        }

        if (isFlagOn('SESSION_BOOTSTRAP')) {
          // Same steps and decisions as below, from one server action (perf/adr/0001)
          let boot;
          try {
            boot = await getSessionBootstrap(token, pendingStartupDatasets('restore'));
          } catch (error) {
            console.error('Failed to restore session due to network error:', error);
            get().logout();
            return false;
          }
          const { validate } = boot;
          if (!validate) {
            console.error('Failed to restore session due to network error: backend unreachable');
            get().logout();
            return false;
          }
          if (validate.status < 200 || validate.status >= 300) {
            if (
              validate.status === 401 &&
              (validate.body as { message?: string } | null)?.message === 'Password has expired'
            ) {
              // Token is valid but password is expired, redirect to change password
              window.location.assign('/change-password');
              return false;
            }
            console.warn('Session token is invalid. Logging out.');
            get().logout();
            return false;
          }
          const validationResult = validate.body as { valid?: boolean; user?: User } | null;
          if (!validationResult?.valid) {
            console.warn('Session token is invalid. Logging out.');
            get().logout();
            return false;
          }
          set({ user: validationResult.user, isAuthenticated: true });

          if (boot.passwordStatus?.ok) {
            const passwordStatus = boot.passwordStatus.data;
            set({ passwordStatus });
            if (passwordStatus.needsChange || passwordStatus.isExpired) {
              get().handlePasswordExpiration(passwordStatus);
              return true;
            }
          } else {
            console.warn('Failed to check password status during session restore:', boot.passwordStatus?.error);
          }
          options?.onReady?.();

          try {
            await applyStartupData(boot.data ?? {}, get().fetchUsers, 'restore');
          } catch (error) {
            console.warn('Some data fetching failed during session restore:', error);
          }
          return true;
        }

        try {
          // Use the validate endpoint which also returns user data
          const response = await fetch(`${API_URL}/auth/validate`, {
            headers: { Authorization: `Bearer ${token}` },
          });

          if (!response.ok) {
            // Handle 401 responses which may indicate expired passwords
            if (response.status === 401) {
              try {
                const errorData = await response.json();
                if (errorData.message === 'Password has expired') {
                  // Token is valid but password is expired, redirect to change password
                  window.location.assign('/change-password');
                  return false;
                }
              } catch {
                // If we can't parse the error, treat as invalid token
              }
            }
            console.warn('Session token is invalid. Logging out.');
            get().logout();
            return false;
          }

          const validationResult = await response.json();

          // Check if token is valid
          if (!validationResult.valid) {
            console.warn('Session token is invalid. Logging out.');
            get().logout();
            return false;
          }

          const user = validationResult.user;
          set({ user, isAuthenticated: true });

          // Check password status during session restore
          try {
            const passwordStatus = await passwordApiService.getPasswordStatus(token);
            set({ passwordStatus });

            // Handle expired passwords during session restore
            if (passwordStatus.needsChange || passwordStatus.isExpired) {
              get().handlePasswordExpiration(passwordStatus);
              return true;
            }
          } catch (error) {
            console.warn('Failed to check password status during session restore:', error);
          }
          options?.onReady?.();

          // Fetch other data
          try {
            // Independent fetches, run in parallel: each one is a round trip through a server action
            await Promise.all([
              useDirectionStore.getState().fetchDirections(),
              useDivisionStore.getState().fetchDivisions(),
              get().fetchUsers(),
              startupProjects('restore', () => useProjectStore.getState().fetchProjects()),
              useProjectMasterStore.getState().fetchProjectMasters(),
              useNotificationStore.getState().fetchNotifications(),
            ]);
          } catch (error) {
            console.warn('Some data fetching failed during session restore:', error);
          }

          return true;
        } catch (error) {
          console.error('Failed to restore session due to network error:', error);
          get().logout(); // Clear invalid session
          return false;
        }
      },
    }),
    {
      name: 'auth-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: state => ({ token: state.token }), // Only persist the token
    }
  )
);
