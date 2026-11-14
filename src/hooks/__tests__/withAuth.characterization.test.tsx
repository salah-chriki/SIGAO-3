/**
 * Characterization tests for withAuth + restoreSession on a hard load (perf/adr/0002, Phase 5).
 *
 * They pin down withAuth’s own logic: when a protected page mounts relative to the session start-up fetches,
 * and the redirects:
 * no token → /login, rejected token → /login, role not allowed → /unauthorized. The backend is faked at the
 * two boundaries the code uses (fetchFromApi for server actions, global fetch for browser calls), as in
 * stores/__tests__/session-startup.characterization.test.ts.
 *
 * In a real browser the page mounts later than these tests show: Next.js holds the commit until the in-flight
 * Server Action (the large `projects` load) finishes (SIGAO-API perf/diagnosis/s3-mount-probe.md). That timing comes
 * from the Server Action path, not from withAuth, and isn’t reproducible without the Next.js router.
 *
 * Since ADR 0002 the session start-up doesn’t load the project list at all; the first case pins that.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';

const backend = vi.hoisted(() => ({
  projectsGate: null as null | { promise: Promise<void>; release: () => void },
  validate: { status: 200, body: {} as unknown },
}));

vi.mock('@/lib/api', () => ({
  fetchFromApi: vi.fn(async (path: string) => {
    const p = path.split('?')[0];
    if (p === 'projects') {
      await backend.projectsGate?.promise;
      return [];
    }
    if (['directions', 'divisions', 'users', 'projectMasters', 'notifications/my-notifications'].includes(p)) return [];
    throw new Error(`Resource not found: ${path} (404)`);
  }),
}));
const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/x' }));

import { withAuth } from '../withAuth';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectStore } from '@/stores/project-store';

function gate() {
  let release!: () => void;
  const promise = new Promise<void>(r => {
    release = r;
  });
  return { promise, release };
}

const ADMIN = { id: 'u1', fullName: 'Admin', email: 'a@x', role: 'Admin' };

beforeEach(() => {
  window.__SIGAO_FLAGS__ = { SESSION_BOOTSTRAP: false } as never;
  backend.projectsGate = null;
  backend.validate = { status: 200, body: { valid: true, user: ADMIN } };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const path = String(url).split('/api/')[1]?.split('?')[0];
      if (path === 'auth/validate')
        return new Response(JSON.stringify(backend.validate.body), { status: backend.validate.status });
      if (path === 'auth/password-status')
        return new Response(JSON.stringify({ needsChange: false, isExpired: false }), { status: 200 });
      return new Response('{}', { status: 404 });
    })
  );
  useAuthStore.setState({
    user: null,
    token: 'header.eyJleHAiOjQxMDI0NDQ4MDB9.sig',
    isAuthenticated: false,
    allUsers: [],
  });
  useProjectStore.setState({ projects: [], _hydrated: false });
  router.replace.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete window.__SIGAO_FLAGS__;
});

const Page = () => <p>protected page</p>;

describe('withAuth on a hard load', () => {
  it('renders the page once the session is validated; the start-up never loads the project list', async () => {
    backend.projectsGate = gate();
    const Protected = withAuth(Page);
    render(<Protected />);
    expect(await screen.findByText('protected page')).toBeInTheDocument();
    await act(async () => backend.projectsGate!.release());
    await new Promise(r => setTimeout(r, 20));
    expect(useProjectStore.getState()._hydrated).toBe(false);
  });

  it('shows the skeleton, not the page, until validation returns', async () => {
    let releaseValidate!: () => void;
    const validateGate = new Promise<void>(r => {
      releaseValidate = r;
    });
    const realFetch = global.fetch as ReturnType<typeof vi.fn>;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).includes('auth/validate')) await validateGate;
        return realFetch(url, init);
      })
    );
    const Protected = withAuth(Page);
    render(<Protected />);
    await new Promise(r => setTimeout(r, 20));
    expect(screen.queryByText('protected page')).not.toBeInTheDocument();
    await act(async () => releaseValidate());
    expect(await screen.findByText('protected page')).toBeInTheDocument();
  });

  it('no token: redirects to /login and never mounts the page', async () => {
    useAuthStore.setState({ token: null });
    const Protected = withAuth(Page);
    render(<Protected />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
    expect(screen.queryByText('protected page')).not.toBeInTheDocument();
  });

  it('no token on a deep link: /login keeps the page to come back to', async () => {
    window.history.pushState({}, '', '/daos?phase=publication');
    useAuthStore.setState({ token: null });
    const Protected = withAuth(Page);
    render(<Protected />);
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/login?from=%2Fdaos%3Fphase%3Dpublication')
    );
    window.history.pushState({}, '', '/');
  });

  it('token rejected by the backend: redirects to /login', async () => {
    backend.validate = { status: 401, body: { message: 'Invalid token' } };
    const Protected = withAuth(Page);
    render(<Protected />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
    expect(screen.queryByText('protected page')).not.toBeInTheDocument();
  });

  it('role not allowed: redirects to /unauthorized and keeps the page unmounted', async () => {
    const Protected = withAuth(Page, ['ST']);
    render(<Protected />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/unauthorized'));
    expect(screen.queryByText('protected page')).not.toBeInTheDocument();
  });
});
