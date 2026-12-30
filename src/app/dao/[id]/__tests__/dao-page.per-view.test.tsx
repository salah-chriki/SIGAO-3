/**
 * /dao/[id] (perf/adr/0002 step 3): the page fetches only its project from
 * GET /projects/{id}/full. Same expectations as the characterization (role views, header, not found, mutation),
 * plus what the new path adds: no full-list request, 403 shown as access denied, retry on errors, no stale result
 * when the user switches project, and the list’s copy kept fresh for the next page.
 *
 * That /full returns the same Project as the list’s element is checked against the API by
 * SIGAO-API perf/scripts/compare_project_full.py.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { detailBackend as backend, detailProject, resetDetailStores, viewStubModule } from './dao-page.fixtures';

vi.mock('@/lib/api', async () => (await import('./dao-page.fake-api')).apiMock());
vi.mock('@/hooks/withAuth', () => ({ withAuth: (Component: unknown) => Component }));
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: backend.routeId }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => `/dao/${backend.routeId}`,
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/components/shared/lifecycle-tracker', () => ({
  LifecycleTracker: ({ currentStage }: { currentStage: string }) => <div data-testid="tracker">{currentStage}</div>,
}));
vi.mock('@/app/dao/[id]/components/admin-dao-view', () => viewStubModule('Admin'));
vi.mock('@/app/dao/[id]/components/st-dao-view', () => viewStubModule('ST'));
vi.mock('@/app/dao/[id]/components/sm-dao-view', () => viewStubModule('SM'));
vi.mock('@/app/dao/[id]/components/ce-dao-view', () => viewStubModule('CE'));
vi.mock('@/app/dao/[id]/components/sb-dao-view', () => viewStubModule('SB'));
vi.mock('@/app/dao/[id]/components/sor-dao-view', () => viewStubModule('SOR'));
vi.mock('@/app/dao/[id]/components/tp-dao-view', () => viewStubModule('TP'));

import DaoDetailsPage from '../page';
import { useProjectStore } from '@/stores/project-store';

beforeEach(() => {
  resetDetailStores('SM');
});

describe('/dao/[id] (the project from /projects/{id}/full)', () => {
  it('shows the skeleton, then the header and the role view, without requesting the full list', async () => {
    render(<DaoDetailsPage />);
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(await screen.findByRole('heading', { level: 1, name: 'Nettoyage des chambres froides' })).toBeTruthy();
    // the reference: in the breadcrumb and under the title
    expect(screen.getAllByText('12/2026').length).toBeGreaterThan(0);
    expect(screen.getByText('DAO nettoyage')).toBeTruthy();
    expect(screen.getByTestId('tracker').textContent).toBe('EXAMEN_SM');
    expect((await screen.findByTestId('view')).textContent).toBe('SM view: p1 EXAMEN_SM');
    // the dossier, and its journey (holders, waits, recorded stage moves) for the status strip and the tracker
    expect(backend.gets).toEqual(['projects/p1/full', 'projects/p1/journey']);
  });

  it.each([
    ['Admin', 'Admin'],
    ['Consultant', 'Admin'],
    ['ST', 'ST'],
    ['SM', 'SM'],
    ['CE', 'CE'],
    ['SB', 'SB'],
    ['SOR', 'SOR'],
    ['TP', 'TP'],
  ])('a %s user gets the %s view', async (role, view) => {
    resetDetailStores(role);
    render(<DaoDetailsPage />);
    expect((await screen.findByTestId('view')).textContent).toBe(`${view} view: p1 EXAMEN_SM`);
  });

  it('shows "non trouvé" for an id that does not exist (404)', async () => {
    backend.routeId = 'missing';
    render(<DaoDetailsPage />);
    expect(await screen.findByText('Cet appel d’offres n’existe pas ou a été supprimé.')).toBeTruthy();
    expect(screen.queryByTestId('view')).toBeNull();
  });

  it('shows "accès refusé" for a project outside the user’s scope (403; the old path said "non trouvé")', async () => {
    backend.scope = ['p2'];
    render(<DaoDetailsPage />);
    expect(await screen.findByText('Vous n’avez pas accès à cet appel d’offres.')).toBeTruthy();
    expect(screen.queryByTestId('view')).toBeNull();
  });

  it('after a mutation, shows the saved project without unmounting the view or loading the list', async () => {
    render(<DaoDetailsPage />);
    const view = await screen.findByTestId('view');
    await userEvent.click(await screen.findByRole('button', { name: 'act' }));
    expect(screen.getByTestId('view')).toBe(view);
    await waitFor(() => expect(screen.getByTestId('view').textContent).toBe('SM view: p1 VALIDATION_CE'));
    expect(screen.getByTestId('tracker').textContent).toBe('VALIDATION_CE');
    expect(backend.patches).toEqual([{ id: 'p1', stage: 'VALIDATION_CE' }]);
    // the saved project is re-read, and the alert centre re-reads the moved dossier's alerts
    // (the journey is read again only when the saved dossier comes back with a new version)
    expect(backend.gets.filter(path => !path.startsWith('alerts') && path !== 'projects/p1/journey')).toEqual([
      'projects/p1/full',
      'projects/p1/full',
    ]);
    expect(backend.gets).toContain('projects/p1/journey');
    expect(backend.gets).toContain('alerts?top=6');
    // every other dataset is re-fetched by the next page that reads it
    expect(useProjectStore.getState()).toMatchObject({
      _hydrated: false,
      _summaryHydrated: false,
      _projectsForKpisHydrated: false,
    });
  });

  it('keeps the list’s copy of the project as fresh as the detail', async () => {
    useProjectStore.setState({ projects: structuredClone(backend.projects), _hydrated: true });
    backend.projects[0] = { ...backend.projects[0], stage: 'VALIDATION_CE' } as never;
    render(<DaoDetailsPage />);
    await waitFor(() => expect(screen.getByTestId('view').textContent).toBe('SM view: p1 VALIDATION_CE'));
    expect(useProjectStore.getState().projects.map(p => p.stage)).toEqual(['VALIDATION_CE', 'EXAMEN_SM']);
  });

  it('shows an error with a retry when the request fails', async () => {
    backend.fail.add('projects/p1/full');
    render(<DaoDetailsPage />);
    expect(await screen.findByText(/L’appel d’offres n’a pas pu être chargé/)).toBeTruthy();
    backend.fail.clear();
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect((await screen.findByTestId('view')).textContent).toBe('SM view: p1 EXAMEN_SM');
  });

  it('ignores a late answer for a project the user has left', async () => {
    let release!: () => void;
    backend.hold['projects/p1/full'] = new Promise<void>(r => {
      release = r;
    });
    const first = useProjectStore.getState().fetchProjectDetail('p1');
    await useProjectStore.getState().fetchProjectDetail('p2');
    await act(async () => {
      release();
      await first;
    });
    expect(useProjectStore.getState().detail).toMatchObject({ id: 'p2', project: { id: 'p2' } });
    expect(detailProject().id).toBe('p1');
  });
});
