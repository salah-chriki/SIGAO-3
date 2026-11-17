/**
 * Characterization of the project store’s data access (cleanup hotspot #9): what each action requests, its
 * caching flags, and how it reports failures. Failures are injected two ways: the error fetchFromApi really
 * throws today (one generic message for every status: BUGS-FOUND B12), and the status-carrying errors the
 * store’s code is written for, so both the actual and the intended branches are pinned.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backend, installFetchStub } from '@/test/characterization/fake-backend';

vi.mock('@/lib/api', async () => (await import('@/test/characterization/fake-backend')).apiMock());

import { useProjectStore } from '@/stores/project-store';
import { useAuthStore } from '@/stores/auth-store';

const GENERIC = () => new Error('A network error occurred. Please check the backend connection.');
const withStatus = (status: number, message: string) => Object.assign(new Error(message), { status });

const project = (id: string, stage = 'ELABORATION') => ({
  id,
  name: `Projet ${id}`,
  stage,
  dao: { lots: [], documents: [] },
  history: [],
});
const summary = (id: string) => ({
  id,
  name: `Projet ${id}`,
  initiatorId: 'st1',
  divisionId: 'd',
  directionId: 'dir',
  stage: 'TENDERING',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-02T00:00:00Z',
  dao: { estimatedBudget: 1, documentsCount: 0, lotsCount: 0 },
});

const store = () => useProjectStore.getState();
const reads = () => backend.calls.filter(c => c.method === 'GET').map(c => c.path);

beforeEach(() => {
  backend.reset();
  store().reset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('reads and their hydration flags', () => {
  it('fetchProjects: GET projects once, then served from the store until invalidated', async () => {
    backend.responses.projects = [project('p1')];
    await store().fetchProjects();
    await store().fetchProjects();
    expect(reads()).toEqual(['projects']);
    expect(store().projects.map(p => p.id)).toEqual(['p1']);
    expect(store()._hydrated).toBe(true);
  });

  it('fetchProjects: a preloaded promise is used instead of a request', async () => {
    await store().fetchProjects(Promise.resolve([project('pre')] as never));
    expect(reads()).toEqual([]);
    expect(store().projects.map(p => p.id)).toEqual(['pre']);
  });

  it('fetchProjects: a non-array answer leaves the store unhydrated; a failure is logged and swallowed', async () => {
    backend.responses.projects = { not: 'an array' };
    await store().fetchProjects();
    expect(store()._hydrated).toBe(false);
    backend.failWith.projects = GENERIC();
    await expect(store().fetchProjects()).resolves.toBeUndefined();
    expect(store()._hydrated).toBe(false);
    expect(store().projects).toEqual([]);
  });

  it('fetchProjectsForKpis and fetchRecentHistory: one request each, cached', async () => {
    backend.responses['projects/kpis'] = [
      { id: 'p1', stage: 'TENDERING', directionId: 'dir', estimatedBudget: 5, revisionsCount: 0 },
    ];
    backend.responses['projects/recent-history'] = [{ id: 'h1', action: 'X', userId: 'u', timestamp: '2026-01-01' }];
    await store().fetchProjectsForKpis();
    await store().fetchProjectsForKpis();
    await store().fetchRecentHistory();
    await store().fetchRecentHistory();
    expect(reads()).toEqual(['projects/kpis', 'projects/recent-history']);
    expect(store().projectsForKpis).toHaveLength(1);
    expect(store().recentHistory).toHaveLength(1);
  });

  it('fetchRecentHistory hydrates even when the answer is not an array', async () => {
    backend.responses['projects/recent-history'] = {};
    await store().fetchRecentHistory();
    expect(store()._recentHistoryHydrated).toBe(true);
    expect(store().recentHistory).toEqual({});
  });

  it('fetchSummary: validates and transforms, then caches', async () => {
    backend.responses['projects/summary'] = [summary('p1')];
    await store().fetchSummary();
    await store().fetchSummary();
    expect(reads()).toEqual(['projects/summary']);
    expect(store().summaryProjects[0].createdAt).toBeInstanceOf(Date);
    expect({
      loading: store()._summaryLoading,
      error: store()._summaryError,
      hydrated: store()._summaryHydrated,
    }).toEqual({ loading: false, error: null, hydrated: true });
  });

  it.each([
    ['the real failure (generic network error)', GENERIC()],
    ['a message containing fetch', new Error('Failed to fetch')],
    ['401', withStatus(401, 'Authentication required for projects/summary (401)')],
    ['403', withStatus(403, 'Access forbidden for projects/summary (403)')],
    ['404', new Error('Resource not found: projects/summary (404)')],
    ['500', new Error('Request failed with status 500')],
    ['anything else', new Error('Boom')],
  ])('fetchSummary error message for %s', async (_t, error) => {
    backend.failWith['projects/summary'] = error;
    await store().fetchSummary();
    expect({
      error: store()._summaryError,
      loading: store()._summaryLoading,
      hydrated: store()._summaryHydrated,
    }).toMatchSnapshot();
  });

  it('fetchSummary: an invalid item is reported with its index', async () => {
    backend.responses['projects/summary'] = [summary('p1'), { ...summary('p2'), projectMasterId: null }];
    await store().fetchSummary();
    expect(store()._summaryError).toBe('Invalid data format at index 1 - data does not match ProjectSummary interface');
  });

  it('fetchProjectActors: cached per project id; a failure is passed on', async () => {
    backend.responses['projects/p1/access'] = [{ id: 'u1' }];
    backend.responses['projects/p2/access'] = [{ id: 'u2' }];
    expect(await store().fetchProjectActors('p1')).toEqual([{ id: 'u1' }]);
    expect(await store().fetchProjectActors('p1')).toEqual([{ id: 'u1' }]);
    expect(await store().fetchProjectActors('p2')).toEqual([{ id: 'u2' }]);
    expect(reads()).toEqual(['projects/p1/access', 'projects/p2/access']);
    backend.failWith['projects/p3/access'] = GENERIC();
    await expect(store().fetchProjectActors('p3')).rejects.toBeDefined();
    expect(store()._projectActorsId).toBe('p2');
  });
});

describe('fetchProjectDetail (the detail page)', () => {
  it('stores the project and refreshes its copy in the list', async () => {
    useProjectStore.setState({ projects: [project('p1') as never, project('p2') as never] });
    backend.responses['projects/p1/full'] = project('p1', 'TENDERING');
    await store().fetchProjectDetail('p1');
    expect(reads()).toEqual(['projects/p1/full']);
    expect(store().detail).toEqual({ id: 'p1', project: project('p1', 'TENDERING') });
    expect(store().projects.map(p => p.stage)).toEqual(['TENDERING', 'ELABORATION']);
  });

  it.each([
    ['the real failure (generic network error)', GENERIC()],
    ['a status-403 error', withStatus(403, 'Access forbidden for projects/p1/full (403)')],
    ['a "(404)" error', new Error('Resource not found: projects/p1/full (404)')],
  ])('reports %s as', async (_t, error) => {
    backend.failWith['projects/p1/full'] = error;
    await store().fetchProjectDetail('p1');
    expect(store().detail).toMatchSnapshot();
  });

  it('an error after a loaded project keeps the project shown', async () => {
    backend.responses['projects/p1/full'] = project('p1');
    await store().fetchProjectDetail('p1');
    backend.failWith['projects/p1/full'] = GENERIC();
    await store().fetchProjectDetail('p1');
    expect(store().detail).toEqual({ id: 'p1', project: project('p1') });
  });

  it('a late answer for a project the user left is dropped', async () => {
    let release!: () => void;
    const { fetchFromApi } = await import('@/lib/api');
    (fetchFromApi as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(
      () =>
        new Promise(r => {
          release = () => r(project('p1'));
        })
    );
    backend.responses['projects/p2/full'] = project('p2');
    const first = store().fetchProjectDetail('p1');
    await store().fetchProjectDetail('p2');
    release();
    await first;
    expect(store().detail).toEqual({ id: 'p2', project: project('p2') });
  });
});

describe('writes', () => {
  it('updateProject: PATCH the whole project, invalidate every dataset, re-read only the detail', async () => {
    useProjectStore.setState({
      _hydrated: true,
      _summaryHydrated: true,
      _recentHistoryHydrated: true,
      _projectsForKpisHydrated: true,
    });
    backend.responses['projects/p1/full'] = project('p1', 'VALIDATION_CE');
    await store().updateProject(project('p1', 'VALIDATION_CE') as never);
    // the alert centre re-reads the moved dossier's alerts (from the browser, so it may land after the detail)
    await vi.waitFor(() => expect(backend.calls).toHaveLength(3));
    expect(backend.calls.map(c => `${c.method} ${c.path}`).sort()).toEqual([
      'GET alerts?top=6',
      'GET projects/p1/full',
      'PATCH projects/p1',
    ]);
    expect(backend.calls[0].body).toEqual(project('p1', 'VALIDATION_CE'));
    expect([
      store()._hydrated,
      store()._summaryHydrated,
      store()._recentHistoryHydrated,
      store()._projectsForKpisHydrated,
    ]).toEqual([false, false, false, false]);
  });

  it('updateProject: a failed PATCH is logged and re-thrown, nothing is invalidated', async () => {
    useProjectStore.setState({ _hydrated: true });
    backend.failWith['projects/p1'] = GENERIC();
    await expect(store().updateProject(project('p1') as never)).rejects.toThrow('Impossible de joindre le serveur');
    expect(store()._hydrated).toBe(true);
  });

  it('addProject: POST projects, returns what the API answered, marks the lists stale without re-reading them', async () => {
    backend.responses['POST projects'] = { id: 'new' };
    useProjectStore.setState({ _hydrated: true });
    expect(await store().addProject(project('x') as never)).toEqual({ id: 'new' });
    // the full list is not re-read (10 MB for an Admin of 5,000 dossiers): the pages that need it reload it
    await vi.waitFor(() => expect(backend.calls).toHaveLength(2));
    expect(backend.calls.map(c => `${c.method} ${c.path}`).sort()).toEqual(['GET alerts?top=6', 'POST projects']);
    expect(store()._hydrated).toBe(false);
  });

  it('addProject: a refused POST is re-thrown with a French message the form can show', async () => {
    backend.failWith.projects = withStatus(400, 'Project title is required'); // POST and GET share the path
    await expect(store().addProject(project('y') as never)).rejects.toThrow('Le titre est obligatoire.');
    expect(backend.calls.map(c => `${c.method} ${c.path}`)).toEqual(['POST projects']);
  });
});

describe('addProjectWithDocuments (bare fetch, not fetchFromApi)', () => {
  const file = (name = 'cps.pdf', size = 10) => new File(['x'.repeat(size)], name, { type: 'application/pdf' });

  it.each([
    ['no project', [undefined, [], []]],
    ['files not an array', [{}, 'x', []]],
    ['categories not an array', [{}, [], 'x']],
    ['counts differ', [{}, [file()], []]],
    ['a non-File entry', [{}, [{ name: 'fake' }], ['CPS']]],
  ])('rejects its input: %s', async (_t, args) => {
    const error = (await (store().addProjectWithDocuments as (...a: unknown[]) => Promise<unknown>)(...args).catch(
      e => e
    )) as Error;
    expect(error.message).toMatchSnapshot();
  });

  it('without a token: fails with the categorized message, without a request', async () => {
    const fetchStub = installFetchStub();
    useAuthStore.setState({ token: null } as never);
    const error = (await store()
      .addProjectWithDocuments({ name: 'P' } as never, [file()], ['CPS'])
      .catch(e => e)) as Error;
    expect({ message: error.message, name: error.name, requests: fetchStub.mock.calls.length }).toMatchSnapshot();
  });

  it('success: one multipart POST with the bearer token; the lists are marked stale, not re-read', async () => {
    const fetchStub = installFetchStub();
    useAuthStore.setState({ token: 'tok' } as never);
    backend.responses['/api/projects/with-documents'] = { id: 'p9' };
    fetchStub.mockImplementationOnce(async (url: RequestInfo | URL, init?: RequestInit) => {
      backend.calls.push({
        via: 'fetch',
        method: init?.method ?? 'GET',
        path: String(url),
        body: init?.body instanceof FormData ? [...init.body.keys()] : init?.body,
      });
      return new Response(JSON.stringify({ id: 'p9' }), { status: 201 });
    });
    const saved = await store().addProjectWithDocuments({ name: 'P', dao: { lots: [] } } as never, [file()], ['CPS']);
    const [url, init] = fetchStub.mock.calls[0] as [string, RequestInit];
    expect({
      saved,
      url,
      method: init.method,
      headers: init.headers,
      fields: backend.calls[0].body,
      then: backend.calls.slice(1).map(c => `${c.method} ${c.path}`),
    }).toMatchSnapshot();
  });

  it.each([
    ['400 with a message', 400, '{"message":"Données invalides"}'],
    ['500', 500, 'oops'],
    ['201 without an id', 201, '{}'],
  ])('failure: %s', async (_t, status, body) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const fetchStub = installFetchStub();
    useAuthStore.setState({ token: 'tok' } as never);
    fetchStub.mockImplementation(async () => new Response(body, { status }));
    const pending = store()
      .addProjectWithDocuments({ name: 'P', dao: { lots: [] } } as never, [file()], ['CPS'])
      .catch(e => e);
    await vi.runAllTimersAsync();
    const error = (await pending) as Error;
    expect({ message: error.message, name: error.name, attempts: fetchStub.mock.calls.length }).toMatchSnapshot();
  });
});
