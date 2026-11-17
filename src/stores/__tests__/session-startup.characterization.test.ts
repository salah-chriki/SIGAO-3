/**
 * Characterization tests for the session start-up data flow (login() and restoreSession()).
 *
 * They pin down what the stores contain after each path, for normal and failure cases, by faking the backend
 * at the two boundaries the code uses: fetchFromApi (server actions) and global fetch (browser calls).
 * They assert on resulting state only, not on how many requests were made or in what order, so they hold
 * for the current code and for the batched start-up of perf/adr/0001 alike.
 *
 * Written before ADR 0001 is implemented, and not to be edited while it is (perf/adr/0001, Phase 5).
 * Every case runs with the SESSION_BOOTSTRAP flag off and on (window.__SIGAO_FLAGS__); code without the flag
 * ignores it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Reply = { status: number; body: unknown } | 'network-error';

const backend = vi.hoisted(() => ({
  routes: new Map<string, Reply>(),
  requested: [] as string[],
}));

// The full project list is not a start-up dataset (perf/adr/0002): `projects` is served but never requested
// The bell reads the feed (latest notifications + counts), not every notification (SIGAO-API perf/round-4)
const DATASETS = [
  'directions',
  'divisions',
  'users',
  'projects',
  'projectMasters',
  'notifications/my-notifications/feed',
];

function reply(path: string): Reply {
  return backend.routes.get(path.split('?')[0]) ?? { status: 404, body: { message: 'not found' } };
}

// Server-action boundary. Mirrors the real fetchFromApi’s error messages, which the stores inspect.
vi.mock('@/lib/api', () => ({
  fetchFromApi: vi.fn(async (path: string) => {
    backend.requested.push(path.split('?')[0]);
    const r = reply(path);
    if (r === 'network-error') throw new Error('A network error occurred. Please check the backend connection.');
    if (r.status === 401) throw new Error(`Authentication required for ${path} (401)`);
    if (r.status === 404) throw new Error(`Resource not found: ${path} (404)`);
    if (r.status >= 400) throw new Error(`Request failed with status ${r.status}`);
    return r.body;
  }),
}));

vi.mock('next/navigation', () => ({ redirect: vi.fn() }));

import { useAuthStore } from '@/stores/auth-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { useProjectStore } from '@/stores/project-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useNotificationStore } from '@/stores/notification-store';

// Browser boundary: same fake backend, reached through the /api proxy
const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
  const path = String(url).replace(/^.*?\/api\//, '');
  backend.requested.push(path.split('?')[0]);
  const r = reply(path);
  if (r === 'network-error') throw new TypeError('Failed to fetch');
  return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json' } });
});

const jwt = (expInSeconds: number) =>
  `${btoa(JSON.stringify({ alg: 'HS256' }))}.${btoa(JSON.stringify({ sub: 'u-sm', exp: Math.floor(Date.now() / 1000) + expInSeconds }))}.sig`;

const fixtures = {
  user: { id: 'u-sm', fullName: 'Perf SM', email: 'sm@example.test', role: 'SM' },
  passwordOk: { needsChange: false, isExpired: false, daysUntilExpiration: 60 },
  passwordExpired: { needsChange: true, isExpired: true, daysUntilExpiration: 0 },
  directions: [{ id: 'dir-1', name: 'Direction 1', abbreviation: 'D1' }],
  divisions: [{ id: 'div-1', name: 'Division 1', abbreviation: 'DV1', directionId: 'dir-1' }],
  users: [
    { id: 'u-sm', fullName: 'Perf SM', role: 'SM' },
    { id: 'u-st', fullName: 'Perf ST', role: 'ST' },
  ],
  projects: [
    { id: 'p-1', title: 'Projet 1', history: [] },
    { id: 'p-2', title: 'Projet 2', history: [] },
  ],
  projectMasters: [{ id: 'pm-1', title: 'Cadre 1' }],
  notifications: [
    { id: 'n-1', isRead: false, message: 'a' },
    { id: 'n-2', isRead: true, message: 'b' },
  ],
};

function healthyBackend() {
  backend.routes.clear();
  backend.routes.set('auth/validate', { status: 200, body: { valid: true, user: fixtures.user } });
  backend.routes.set('auth/password-status', { status: 200, body: fixtures.passwordOk });
  backend.routes.set('auth/login', { status: 200, body: { user: fixtures.user, token: jwt(3600) } });
  backend.routes.set('directions', { status: 200, body: fixtures.directions });
  backend.routes.set('divisions', { status: 200, body: fixtures.divisions });
  backend.routes.set('users', { status: 200, body: fixtures.users });
  backend.routes.set('projects', { status: 200, body: fixtures.projects });
  backend.routes.set('projectMasters', { status: 200, body: fixtures.projectMasters });
  backend.routes.set('notifications/my-notifications/feed', {
    status: 200,
    body: { items: fixtures.notifications, total: fixtures.notifications.length, unreadCount: 1 },
  });
}

function resetStores() {
  useProjectStore.getState().reset();
  useProjectMasterStore.getState().reset();
  useNotificationStore.getState().reset();
  useDirectionStore.getState().reset();
  useDivisionStore.getState().reset();
  useAuthStore.getState().reset();
}

const state = () => {
  const auth = useAuthStore.getState();
  return {
    user: auth.user,
    token: auth.token,
    isAuthenticated: auth.isAuthenticated,
    allUsers: auth.allUsers,
    passwordStatus: auth.passwordStatus,
    directions: useDirectionStore.getState().directions,
    divisions: useDivisionStore.getState().divisions,
    projects: useProjectStore.getState().projects,
    projectMasters: useProjectMasterStore.getState().projectMasters,
    notifications: useNotificationStore.getState().notifications,
    unreadCount: useNotificationStore.getState().unreadCount,
  };
};

// The users list and the projects are served but never requested at start-up: only the pages that read them load
// them (the user admin pages; the project pickers, useProjectMasterOptions)
const loaded = {
  allUsers: [],
  directions: fixtures.directions,
  divisions: fixtures.divisions,
  projects: [],
  projectMasters: [],
  notifications: fixtures.notifications,
  unreadCount: 1,
};
const empty = {
  allUsers: [],
  directions: [],
  divisions: [],
  projects: [],
  projectMasters: [],
  notifications: [],
  unreadCount: 0,
};
const requestedDatasets = () => DATASETS.filter(d => backend.requested.includes(d));

const assignMock = vi.fn();

describe.each([
  { mode: 'SESSION_BOOTSTRAP off', flags: {} },
  { mode: 'SESSION_BOOTSTRAP on', flags: { SESSION_BOOTSTRAP: true } },
])('session start-up ($mode)', ({ flags }) => {
  beforeEach(() => {
    (window as unknown as { __SIGAO_FLAGS__?: object }).__SIGAO_FLAGS__ = flags;
    healthyBackend();
    backend.requested.length = 0;
    resetStores();
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, pathname: '/daos', assign: assignMock },
    });
    assignMock.mockClear();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('restoreSession()', () => {
    it('valid session: authenticates and fills every store', async () => {
      const token = jwt(3600);
      useAuthStore.setState({ token });
      await expect(useAuthStore.getState().restoreSession()).resolves.toBe(true);
      expect(backend.requested).not.toContain('users');
      expect(backend.requested).not.toContain('projectMasters');
      expect(state()).toEqual({
        user: fixtures.user,
        token,
        isAuthenticated: true,
        passwordStatus: fixtures.passwordOk,
        ...loaded,
      });
      expect(assignMock).not.toHaveBeenCalled();
    });

    it('no token: returns false and loads nothing', async () => {
      await expect(useAuthStore.getState().restoreSession()).resolves.toBe(false);
      expect(state()).toEqual({ user: null, token: null, isAuthenticated: false, passwordStatus: null, ...empty });
      // logging out also asks our own server to clear the HttpOnly session cookie
      expect(backend.requested.filter(r => r !== 'auth/logout')).toEqual([]);
    });

    it('expired token: logs out without calling the backend', async () => {
      useAuthStore.setState({ token: jwt(-60) });
      await expect(useAuthStore.getState().restoreSession()).resolves.toBe(false);
      expect(state()).toEqual({ user: null, token: null, isAuthenticated: false, passwordStatus: null, ...empty });
      // logging out also asks our own server to clear the HttpOnly session cookie
      expect(backend.requested.filter(r => r !== 'auth/logout')).toEqual([]);
    });

    it('token rejected by the backend: logs out and loads no data', async () => {
      backend.routes.set('auth/validate', { status: 401, body: { message: 'Invalid token' } });
      useAuthStore.setState({ token: jwt(3600) });
      await expect(useAuthStore.getState().restoreSession()).resolves.toBe(false);
      expect(state()).toEqual({ user: null, token: null, isAuthenticated: false, passwordStatus: null, ...empty });
      expect(requestedDatasets()).toEqual([]);
    });

    it('validate says the password has expired: redirects to /change-password, keeps the token, loads no data', async () => {
      backend.routes.set('auth/validate', { status: 401, body: { message: 'Password has expired' } });
      const token = jwt(3600);
      useAuthStore.setState({ token });
      await expect(useAuthStore.getState().restoreSession()).resolves.toBe(false);
      expect(assignMock).toHaveBeenCalledWith('/change-password');
      expect(state()).toEqual({ user: null, token, isAuthenticated: false, passwordStatus: null, ...empty });
      expect(requestedDatasets()).toEqual([]);
    });

    it('password must be changed: stores the status, redirects, loads no data', async () => {
      backend.routes.set('auth/password-status', { status: 200, body: fixtures.passwordExpired });
      const token = jwt(3600);
      useAuthStore.setState({ token });
      await expect(useAuthStore.getState().restoreSession()).resolves.toBe(true);
      expect(assignMock).toHaveBeenCalledWith('/change-password');
      expect(state()).toEqual({
        user: fixtures.user,
        token,
        isAuthenticated: true,
        passwordStatus: fixtures.passwordExpired,
        ...empty,
      });
      expect(requestedDatasets()).toEqual([]);
    });

    it('password-status fails: still loads every dataset, status stays null', async () => {
      backend.routes.set('auth/password-status', { status: 500, body: { message: 'boom' } });
      const token = jwt(3600);
      useAuthStore.setState({ token });
      await expect(useAuthStore.getState().restoreSession()).resolves.toBe(true);
      expect(state()).toEqual({ user: fixtures.user, token, isAuthenticated: true, passwordStatus: null, ...loaded });
    });

    it('one dataset fails: that store stays empty, the others are filled', async () => {
      backend.routes.set('directions', { status: 500, body: { message: 'timeout' } });
      const token = jwt(3600);
      useAuthStore.setState({ token });
      await expect(useAuthStore.getState().restoreSession()).resolves.toBe(true);
      expect(state()).toEqual({
        user: fixtures.user,
        token,
        isAuthenticated: true,
        passwordStatus: fixtures.passwordOk,
        ...loaded,
        directions: [],
      });
    });

    it('backend unreachable during validation: logs out', async () => {
      backend.routes.set('auth/validate', 'network-error');
      useAuthStore.setState({ token: jwt(3600) });
      await expect(useAuthStore.getState().restoreSession()).resolves.toBe(false);
      expect(state()).toEqual({ user: null, token: null, isAuthenticated: false, passwordStatus: null, ...empty });
    });
  });

  describe('login()', () => {
    it('valid credentials: stores the session, the token in localStorage, and fills every store', async () => {
      const result = await useAuthStore.getState().login({ email: 'sm@example.test', password: 'x' });
      const token = (backend.routes.get('auth/login') as { body: { token: string } }).body.token;
      expect(result).toEqual({ user: fixtures.user, token });
      expect(localStorage.getItem('token')).toBe(token);
      expect(state()).toEqual({
        user: fixtures.user,
        token,
        isAuthenticated: true,
        passwordStatus: fixtures.passwordOk,
        ...loaded,
      });
    });

    it('invalid credentials: throws the backend message and loads nothing', async () => {
      backend.routes.set('auth/login', { status: 401, body: { message: 'Identifiants invalides' } });
      await expect(useAuthStore.getState().login({ email: 'sm@example.test', password: 'bad' })).rejects.toThrow(
        'Identifiants invalides'
      );
      expect(state()).toEqual({ user: null, token: null, isAuthenticated: false, passwordStatus: null, ...empty });
      expect(requestedDatasets()).toEqual([]);
    });

    it('password must be changed: redirects, throws PASSWORD_EXPIRED_REDIRECT, loads no data', async () => {
      backend.routes.set('auth/password-status', { status: 200, body: fixtures.passwordExpired });
      await expect(useAuthStore.getState().login({ email: 'sm@example.test', password: 'x' })).rejects.toThrow(
        'PASSWORD_EXPIRED_REDIRECT'
      );
      expect(assignMock).toHaveBeenCalledWith('/change-password');
      expect(useAuthStore.getState().passwordStatus).toEqual(fixtures.passwordExpired);
      expect(requestedDatasets()).toEqual([]);
    });

    it('one dataset fails after login: that store stays empty, the others are filled', async () => {
      backend.routes.set('notifications/my-notifications/feed', { status: 500, body: { message: 'boom' } });
      await useAuthStore.getState().login({ email: 'sm@example.test', password: 'x' });
      expect(state()).toMatchObject({ isAuthenticated: true, ...loaded, notifications: [], unreadCount: 0 });
    });
  });
});
