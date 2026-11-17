'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { User } from '@/lib/types';
import type { PasswordStatus } from '@/models/password';
import { getApiBaseUrl } from '@/lib/api-config';
import { useProjectStore } from './project-store';
import { useProjectMasterStore } from './project-master-store';
import { useNotificationStore } from './notification-store';
import { useAlertStore } from './alert-store';
import { useDirectionStore } from './direction-store';
import { useDivisionStore } from './division-store';
import { mutateApi } from '@/lib/api';
import { unwrap } from '@/lib/api-error';
import { passwordApiService } from '@/lib/password-api-service';
import { useLoadingStore } from './loading-store';
import { isTokenExpired } from '../lib/auth-utils';
import { isFlagOn } from '@/lib/feature-flags';
import { homeReadsDashboardProjects } from '@/lib/per-view-data';
import { getUsers } from '@/lib/data';
import { prefetchDashboardProjects } from '@/lib/dashboard-projects';
import { getSessionBootstrap, getStartupData, type StartupData, type StartupDataset } from '@/lib/session-bootstrap';
import { logger } from '@/lib/logger';
import { loginUrlFor } from '@/lib/return-path';
import type { LoginReason } from '@/lib/auth-copy';

const API_URL = getApiBaseUrl();

// perf/adr/0001 (SESSION_BOOTSTRAP): the start-up datasets come from one server action instead of six.
// Datasets whose store is already loaded aren't requested, as each store's own fetch guard would skip them.
function pendingStartupDatasets(): StartupDataset[] {
  // Not 'users': only the user admin pages read the list, and they load it themselves (the session's start-up used
  // to send every role its colleagues' emails, accesses and permissions). Nor 'projectMasters': the pages that pick a
  // project load them (useProjectMasterOptions); the full list was 2 MB for an Admin, on every page.
  const pending: StartupDataset[] = ['notifications'];
  if (!useDirectionStore.getState()._hydrated) pending.push('directions');
  if (!useDivisionStore.getState()._hydrated) pending.push('divisions');
  return pending;
}

// perf/adr/0002: the full project list is not a start-up dataset. The pages that read it (/reports,
// /projects-cadres/[id], /dao/new) load it themselves (hooks/use-projects-dataset); every other page fetches the
// data it shows. login() starts the role home's slim list (lib/dashboard-projects), because loading a list only
// after the dashboard mounts was slower (SM login 0.73 -> 1.28 s, perf/migration/step1-journeys-off-vs-on.md).

// Hands each dataset's outcome to its store's usual fetch, so success and error handling stay the stores' own
function applyStartupData(data: StartupData, fetchUsers: (preloaded?: Promise<User[]>) => Promise<void>) {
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
    // the users list is not a start-up dataset any more (pendingStartupDatasets): only applied when sent
    data.users ? fetchUsers(preloaded('users')) : undefined,
    data.projectMasters ? useProjectMasterStore.getState().fetchProjectMasters(preloaded('projectMasters')) : undefined,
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
  /**
   * Signs out with the page covered, then loads /login in full. `reason` sets the banner there (signed out,
   * password changed, session expired); the overlay says what is happening meanwhile.
   */
  logoutAction: (reason?: LoginReason) => Promise<void>;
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
  useAlertStore.getState().reset();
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
          const users = await (preloaded ?? getUsers());
          if (Array.isArray(users)) {
            set({ allUsers: users });
          }
        } catch (error) {
          logger.error('Error fetching users:', error);
        }
      },

      // The writes throw an ApiError (French message) when the API refuses them. They used to log and return, so
      // the user form said "Utilisateur créé" and left the page when the e-mail was already taken.
      addUser: async userData => {
        const created = unwrap(await mutateApi<User>('users', { method: 'POST', body: JSON.stringify(userData) }));
        get().fetchUsers(); // Re-fetch users to update the store
        return created;
      },

      updateUser: async (id, userData) => {
        unwrap(await mutateApi(`users/${id}`, { method: 'PATCH', body: JSON.stringify(userData) }));
        get().fetchUsers(); // Re-fetch users to update the store
      },

      deleteUser: async id => {
        unwrap(await mutateApi(`users/${id}`, { method: 'DELETE' }));
        get().fetchUsers(); // Re-fetch users to update the store
      },

      checkPasswordStatus: async () => {
        const { token } = get();
        if (!token) return null;

        try {
          const passwordStatus = await passwordApiService.getPasswordStatus(token);
          set({ passwordStatus });
          return passwordStatus;
        } catch (error) {
          logger.error('Failed to check password status:', error);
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
          let serverMessage = errorText;
          try {
            serverMessage = JSON.parse(errorText).message || '';
          } catch {
            // not JSON: keep the text
          }
          // The status travels with the error so the sign-in form can say what went wrong (lib/login-error.ts)
          throw Object.assign(new Error(serverMessage || 'Identifiants invalides'), { status: response.status });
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
          logger.warn('Failed to check password status:', error);
        }

        // Fetch user-specific and global data after login
        // Add a small delay to ensure cookie is set before making API calls
        await new Promise(resolve => setTimeout(resolve, 100));

        // In flight while the start-up datasets load; the dashboard picks it up when it mounts
        if (homeReadsDashboardProjects(user?.role)) prefetchDashboardProjects();

        try {
          if (isFlagOn('SESSION_BOOTSTRAP')) {
            await applyStartupData(await getStartupData(pendingStartupDatasets()), get().fetchUsers);
          } else {
            // Independent fetches, run in parallel: each one is a round trip through a server action
            await Promise.all([
              useDirectionStore.getState().fetchDirections(),
              useDivisionStore.getState().fetchDivisions(),
              useNotificationStore.getState().fetchNotifications(),
            ]);
          }
        } catch (error) {
          logger.warn('Some data fetching failed after login:', error);
        }

        // Return user and token for the login form to access
        return { user, token };
      },

      logout: () => {
        // The session cookie is HttpOnly: only the server can clear it
        void fetch('/api/auth/logout', { method: 'POST', credentials: 'include', keepalive: true }).catch(() => {});
        clearClientSession();
      },

      async logoutAction(reason = 'signed-out') {
        // Cover the page first: once the stores are cleared, the page under it falls back to its skeletons
        useLoadingStore
          .getState()
          .startLogout(reason === 'signed-out' ? 'Déconnexion en cours' : 'Redirection vers la page de connexion');
        // Wait for the server to clear the cookie, or /login would still find a session and send the user back
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
        clearClientSession();
        // A full load leaves nothing of the signed-out session behind, and the overlay stays until /login paints
        window.location.replace(loginUrlFor('', reason));
      },

      reset: () => {
        set({ user: null, token: null, isAuthenticated: false, allUsers: [], passwordStatus: null });
      },

      restoreSession: async options => {
        const { token } = get();
        if (!token) return false;

        // Check if token has expired before attempting to validate
        if (isTokenExpired(token)) {
          logger.warn('Session token has expired. Logging out.');
          get().logout();
          return false;
        }

        if (isFlagOn('SESSION_BOOTSTRAP')) {
          // Same steps and decisions as below, from one server action (perf/adr/0001)
          let boot;
          try {
            boot = await getSessionBootstrap(token, pendingStartupDatasets());
          } catch (error) {
            logger.error('Failed to restore session due to network error:', error);
            get().logout();
            return false;
          }
          const { validate } = boot;
          if (!validate) {
            logger.error('Failed to restore session due to network error: backend unreachable');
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
            logger.warn('Session token is invalid. Logging out.');
            get().logout();
            return false;
          }
          const validationResult = validate.body as { valid?: boolean; user?: User } | null;
          if (!validationResult?.valid) {
            logger.warn('Session token is invalid. Logging out.');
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
            logger.warn('Failed to check password status during session restore:', boot.passwordStatus?.error);
          }
          options?.onReady?.();

          try {
            await applyStartupData(boot.data ?? {}, get().fetchUsers);
          } catch (error) {
            logger.warn('Some data fetching failed during session restore:', error);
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
            logger.warn('Session token is invalid. Logging out.');
            get().logout();
            return false;
          }

          const validationResult = await response.json();

          // Check if token is valid
          if (!validationResult.valid) {
            logger.warn('Session token is invalid. Logging out.');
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
            logger.warn('Failed to check password status during session restore:', error);
          }
          options?.onReady?.();

          // Fetch other data
          try {
            // Independent fetches, run in parallel: each one is a round trip through a server action
            await Promise.all([
              useDirectionStore.getState().fetchDirections(),
              useDivisionStore.getState().fetchDivisions(),
              useNotificationStore.getState().fetchNotifications(),
            ]);
          } catch (error) {
            logger.warn('Some data fetching failed during session restore:', error);
          }

          return true;
        } catch (error) {
          logger.error('Failed to restore session due to network error:', error);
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
