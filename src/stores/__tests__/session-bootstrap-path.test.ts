/**
 * Checks which start-up path runs (perf/adr/0001): with SESSION_BOOTSTRAP on, restoreSession() and login()
 * use one batched server action; with it off, they don't. Behaviour of both paths is pinned by
 * session-startup.characterization.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api', () => ({ fetchFromApi: vi.fn(async () => []) }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/lib/session-bootstrap', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/session-bootstrap')>();
  return {
    ...actual,
    getSessionBootstrap: vi.fn(actual.getSessionBootstrap),
    getStartupData: vi.fn(actual.getStartupData),
  };
});

import { getSessionBootstrap, getStartupData } from '@/lib/session-bootstrap';
import { fetchFromApi } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { useProjectStore } from '@/stores/project-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useNotificationStore } from '@/stores/notification-store';

const token = `${btoa('{}')}.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.sig`;
const user = { id: 'u', role: 'SM' };

function json(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  [
    useProjectStore,
    useProjectMasterStore,
    useNotificationStore,
    useDirectionStore,
    useDivisionStore,
    useAuthStore,
  ].forEach(s => s.getState().reset());
  vi.mocked(getSessionBootstrap).mockClear();
  vi.mocked(getStartupData).mockClear();
  vi.mocked(fetchFromApi).mockClear();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: RequestInfo | URL) => {
      const u = String(url);
      if (u.endsWith('/auth/validate')) return json({ valid: true, user });
      if (u.endsWith('/auth/password-status')) return json({ needsChange: false, isExpired: false });
      if (u.endsWith('/auth/login')) return json({ user, token });
      return json([]);
    })
  );
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete (window as { __SIGAO_FLAGS__?: object }).__SIGAO_FLAGS__;
});

describe('start-up path selection', () => {
  it('flag on: restoreSession() makes one batched call with every dataset', async () => {
    window.__SIGAO_FLAGS__ = { SESSION_BOOTSTRAP: true };
    useAuthStore.setState({ token });
    await useAuthStore.getState().restoreSession();
    expect(getSessionBootstrap).toHaveBeenCalledTimes(1);
    expect(vi.mocked(getSessionBootstrap).mock.calls[0][1].sort()).toEqual([
      'directions',
      'divisions',
      'notifications',
      'projectMasters',
      'projects',
      'users',
    ]);
  });

  it('flag on: datasets whose store is already loaded are not requested again', async () => {
    window.__SIGAO_FLAGS__ = { SESSION_BOOTSTRAP: true };
    useDirectionStore.setState({ _hydrated: true });
    useProjectStore.setState({ _hydrated: true });
    useAuthStore.setState({ token });
    await useAuthStore.getState().restoreSession();
    expect(vi.mocked(getSessionBootstrap).mock.calls[0][1].sort()).toEqual([
      'divisions',
      'notifications',
      'projectMasters',
      'users',
    ]);
  });

  it('flag on: login() loads the datasets with one batched call', async () => {
    window.__SIGAO_FLAGS__ = { SESSION_BOOTSTRAP: true };
    await useAuthStore.getState().login({ email: 'a@example.test', password: 'x' });
    expect(getStartupData).toHaveBeenCalledTimes(1);
    expect(getSessionBootstrap).not.toHaveBeenCalled();
  });

  it('flag off: neither batched call is used', async () => {
    window.__SIGAO_FLAGS__ = { SESSION_BOOTSTRAP: false };
    useAuthStore.setState({ token });
    await useAuthStore.getState().restoreSession();
    await useAuthStore.getState().login({ email: 'a@example.test', password: 'x' });
    expect(getSessionBootstrap).not.toHaveBeenCalled();
    expect(getStartupData).not.toHaveBeenCalled();
  });
});
