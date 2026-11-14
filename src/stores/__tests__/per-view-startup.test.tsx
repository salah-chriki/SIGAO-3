/**
 * Session start-up and the full project list (perf/adr/0002): neither restoreSession (a hard page load) nor login()
 * loads it; the pages that read it load it through useProjectsDataset. For the role dashboards login() starts their
 * slim list instead (lib/dashboard-projects), which the dashboard picks up when it mounts. The other start-up
 * datasets are pinned by session-startup.characterization.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';

const backend = vi.hoisted(() => ({ requested: [] as string[] }));
const ok: Record<string, unknown> = {
  'auth/validate': { valid: true, user: { id: 'u-sm', fullName: 'SM', email: 'sm@x', role: 'SM' } },
  'auth/password-status': { needsChange: false, isExpired: false, daysUntilExpiration: 60 },
  directions: [{ id: 'dir-1', name: 'D1', abbreviation: 'D1' }],
  divisions: [],
  users: [],
  projects: [{ id: 'p-1', title: 'Projet 1', history: [] }],
  'projects/dashboard-projects': [{ id: 'p-1', name: 'Projet 1', history: [] }],
  projectMasters: [],
  'notifications/my-notifications/feed': { items: [], total: 0, unreadCount: 0 },
};
const jwtFor = () =>
  `${btoa(JSON.stringify({ alg: 'HS256' }))}.${btoa(JSON.stringify({ sub: 'u-sm', exp: Math.floor(Date.now() / 1000) + 3600 }))}.sig`;
ok['auth/login'] = { user: (ok['auth/validate'] as { user: unknown }).user, token: jwtFor() };

vi.mock('@/lib/api', () => ({
  fetchFromApi: vi.fn(async (path: string) => {
    const p = path.split('?')[0];
    backend.requested.push(p);
    if (p in ok) return ok[p];
    throw new Error(`Resource not found: ${path} (404)`);
  }),
}));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));

import { useAuthStore } from '@/stores/auth-store';
import { useProjectStore } from '@/stores/project-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useProjectsDataset } from '@/hooks/use-projects-dataset';
import { takeDashboardProjects } from '@/lib/dashboard-projects';

const jwt = `${btoa(JSON.stringify({ alg: 'HS256' }))}.${btoa(JSON.stringify({ sub: 'u-sm', exp: Math.floor(Date.now() / 1000) + 3600 }))}.sig`;

beforeEach(() => {
  backend.requested = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: RequestInfo | URL) => {
      const p = String(url)
        .replace(/^.*?\/api\//, '')
        .split('?')[0];
      backend.requested.push(p);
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

describe.each([false, true])('start-up (SESSION_BOOTSTRAP %s)', bootstrap => {
  it('restoreSession loads the other datasets but not the project list', async () => {
    window.__SIGAO_FLAGS__ = { SESSION_BOOTSTRAP: bootstrap };
    expect(await useAuthStore.getState().restoreSession()).toBe(true);
    expect(useDirectionStore.getState().directions).toEqual(ok.directions);
    expect(useProjectStore.getState()._hydrated).toBe(false);
    expect(backend.requested).not.toContain('projects');
  });

  it('login() as SM skips the project list and starts the slim dashboard list, used once by the dashboard (step 4)', async () => {
    window.__SIGAO_FLAGS__ = { SESSION_BOOTSTRAP: bootstrap };
    useAuthStore.setState({ token: null });
    await useAuthStore.getState().login({ email: 'sm@x', password: 'x' } as never);
    expect(useProjectStore.getState()._hydrated).toBe(false);
    expect(backend.requested).not.toContain('projects');
    expect(backend.requested.filter(p => p === 'projects/dashboard-projects')).toHaveLength(1);

    // the dashboard takes that request instead of sending its own; the next visit sends a new one
    expect(await takeDashboardProjects()).toEqual(ok['projects/dashboard-projects']);
    expect(backend.requested.filter(p => p === 'projects/dashboard-projects')).toHaveLength(1);
    await takeDashboardProjects();
    expect(backend.requested.filter(p => p === 'projects/dashboard-projects')).toHaveLength(2);
  });

  it('login() as Admin skips the project list: its dashboard no longer reads it (step 2)', async () => {
    window.__SIGAO_FLAGS__ = { SESSION_BOOTSTRAP: bootstrap };
    useAuthStore.setState({ token: null });
    const admin = { id: 'u-admin', fullName: 'Admin', email: 'a@x', role: 'Admin' };
    ok['auth/login'] = { user: admin, token: jwtFor() };
    try {
      await useAuthStore.getState().login({ email: 'a@x', password: 'x' } as never);
    } finally {
      ok['auth/login'] = { user: (ok['auth/validate'] as { user: unknown }).user, token: jwtFor() };
    }
    expect(useProjectStore.getState()._hydrated).toBe(false);
    expect(backend.requested).not.toContain('projects');
    expect(backend.requested).not.toContain('projects/dashboard-projects');
  });

  it('a page using useProjectsDataset loads the project list itself', async () => {
    window.__SIGAO_FLAGS__ = { SESSION_BOOTSTRAP: bootstrap };
    await useAuthStore.getState().restoreSession();
    const Page = () => {
      useProjectsDataset();
      return null;
    };
    render(<Page />);
    await waitFor(() => expect(useProjectStore.getState().projects).toEqual(ok.projects));
  });
});
