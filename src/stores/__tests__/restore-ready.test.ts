/**
 * restoreSession’s `onReady`: the app is released as soon as the user is validated and the password check has
 * passed, while the start-up datasets keep loading. And the full project list is requested once even when a page
 * asks for it while the start-up is still loading it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const backend = vi.hoisted(() => ({
  requested: [] as string[],
  // Held paths answer only when the test releases them
  held: new Map<string, () => void>(),
  holdPaths: new Set<string>(),
}));
const ok: Record<string, unknown> = {
  'auth/validate': { valid: true, user: { id: 'u-sm', fullName: 'SM', email: 'sm@x', role: 'SM' } },
  'auth/password-status': { needsChange: false, isExpired: false, daysUntilExpiration: 60 },
  directions: [{ id: 'dir-1', name: 'D1', abbreviation: 'D1' }],
  divisions: [],
  users: [],
  projects: [{ id: 'p-1', title: 'Projet 1', history: [] }],
  projectMasters: [],
  'notifications/my-notifications/feed': { items: [], total: 0, unreadCount: 0 },
};

vi.mock('@/lib/api', () => ({
  fetchFromApi: vi.fn(async (path: string) => {
    const p = path.split('?')[0];
    backend.requested.push(p);
    if (backend.holdPaths.has(p)) await new Promise<void>(resolve => backend.held.set(p, resolve));
    if (p in ok) return ok[p];
    throw new Error(`Resource not found: ${path} (404)`);
  }),
}));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));

import { useAuthStore } from '@/stores/auth-store';
import { useProjectStore } from '@/stores/project-store';
import { useDirectionStore } from '@/stores/direction-store';

const jwt = `${btoa(JSON.stringify({ alg: 'HS256' }))}.${btoa(JSON.stringify({ sub: 'u-sm', exp: Math.floor(Date.now() / 1000) + 3600 }))}.sig`;
const flush = () => new Promise(r => setTimeout(r, 0));

beforeEach(() => {
  backend.requested = [];
  backend.held.clear();
  backend.holdPaths.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: RequestInfo | URL) => {
      const p = String(url)
        .replace(/^.*?\/api\//, '')
        .split('?')[0];
      backend.requested.push(p);
      // the start-up datasets come from the browser (lib/data getFromBrowser): they can be held here too
      if (backend.holdPaths.has(p)) await new Promise<void>(resolve => backend.held.set(p, resolve));
      return new Response(JSON.stringify(ok[p] ?? {}), {
        status: p in ok ? 200 : 404,
        headers: { 'Content-Type': 'application/json' },
      });
    })
  );
  useProjectStore.getState().reset();
  useDirectionStore.getState().reset();
  useAuthStore.getState().reset();
  useAuthStore.setState({ token: jwt });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete window.__SIGAO_FLAGS__;
});

describe('restoreSession onReady', () => {
  it('fires once the user is validated, before the start-up datasets have loaded', async () => {
    backend.holdPaths.add('directions');
    const onReady = vi.fn(() => {
      expect(useAuthStore.getState().user?.id).toBe('u-sm');
      expect(useAuthStore.getState().isAuthenticated).toBe(true);
    });

    const restored = useAuthStore.getState().restoreSession({ onReady });
    await vi.waitFor(() => expect(backend.held.has('directions')).toBe(true));
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(useDirectionStore.getState()._hydrated).toBe(false);

    backend.held.get('directions')!();
    expect(await restored).toBe(true);
    expect(useDirectionStore.getState().directions).toEqual(ok.directions);
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('fires with SESSION_BOOTSTRAP on too, once the user is set', async () => {
    window.__SIGAO_FLAGS__ = { SESSION_BOOTSTRAP: true };
    const onReady = vi.fn(() => expect(useAuthStore.getState().isAuthenticated).toBe(true));
    expect(await useAuthStore.getState().restoreSession({ onReady })).toBe(true);
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('does not fire when the password must be changed', async () => {
    const original = ok['auth/password-status'];
    ok['auth/password-status'] = { needsChange: true, isExpired: false, daysUntilExpiration: 0 };
    const handle = vi.fn();
    useAuthStore.setState({ handlePasswordExpiration: handle });
    const onReady = vi.fn();
    try {
      await useAuthStore.getState().restoreSession({ onReady });
    } finally {
      ok['auth/password-status'] = original;
    }
    expect(onReady).not.toHaveBeenCalled();
  });

  it('does not fire for an invalid session', async () => {
    useAuthStore.setState({ token: null });
    const onReady = vi.fn();
    expect(await useAuthStore.getState().restoreSession({ onReady })).toBe(false);
    expect(onReady).not.toHaveBeenCalled();
  });
});

describe('fetchProjects while a request is in flight', () => {
  it('waits for that request instead of starting a second one', async () => {
    backend.holdPaths.add('projects');
    const first = useProjectStore.getState().fetchProjects();
    await vi.waitFor(() => expect(backend.held.has('projects')).toBe(true));
    const second = useProjectStore.getState().fetchProjects();
    await flush();

    backend.held.get('projects')!();
    await Promise.all([first, second]);
    expect(backend.requested.filter(p => p === 'projects')).toHaveLength(1);
    expect(useProjectStore.getState().projects).toEqual(ok.projects);
  });

  it('starts a new request after a failed one', async () => {
    const original = ok.projects;
    delete ok.projects;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await useProjectStore.getState().fetchProjects();
    } finally {
      ok.projects = original;
    }
    expect(useProjectStore.getState()._hydrated).toBe(false);

    await useProjectStore.getState().fetchProjects();
    expect(backend.requested.filter(p => p === 'projects')).toHaveLength(2);
    expect(useProjectStore.getState().projects).toEqual(ok.projects);
  });
});
