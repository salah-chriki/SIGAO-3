/**
 * Characterization of the DAO detail page (/dao/[id]) before perf/adr/0002 step 3 (PER_VIEW_DATA off).
 * Written against the unchanged page; pins what the per-view path must keep: which role view gets the project,
 * the header, the not-found state, and that a mutation through updateProject shows the updated project.
 *
 * The role views are stubbed: their internals don't change in step 3, they keep receiving a `Project`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { detailBackend as backend, detailProject, resetDetailStores, viewStubModule } from './dao-page.fixtures';

vi.mock('@/lib/api', async () => (await import('./dao-page.fake-api')).apiMock());
vi.mock('@/hooks/withAuth', () => ({ withAuth: (Component: unknown) => Component }));
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: backend.routeId }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => `/dao/${backend.routeId}`,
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

beforeEach(() => {
  window.__SIGAO_FLAGS__ = { PER_VIEW_DATA: false } as never;
  resetDetailStores('SM');
});

describe('/dao/[id] (old path: the project is found in the full project list)', () => {
  it('shows the skeleton, then the header and the role view for the project', async () => {
    render(<DaoDetailsPage />);
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(await screen.findByRole('heading', { level: 1, name: 'Nettoyage des chambres froides' })).toBeTruthy();
    // The reference shows in the breadcrumb (current page) and under the title
    expect(screen.getAllByText('12/2026')).toHaveLength(2);
    expect(screen.getByText('DAO nettoyage')).toBeTruthy();
    expect(screen.getByTestId('tracker').textContent).toBe('VALIDATION_SM');
    expect((await screen.findByTestId('view')).textContent).toBe('SM view: p1 VALIDATION_SM');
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
    expect((await screen.findByTestId('view')).textContent).toBe(`${view} view: p1 VALIDATION_SM`);
  });

  it('shows "non trouvé" for an id that is not in the list', async () => {
    backend.routeId = 'missing';
    render(<DaoDetailsPage />);
    expect(await screen.findByText("Appel d'offres avec l'ID 'missing' non trouvé.")).toBeTruthy();
    expect(screen.queryByTestId('view')).toBeNull();
  });

  it('after a mutation through updateProject, shows the updated project', async () => {
    render(<DaoDetailsPage />);
    await screen.findByTestId('view');
    await userEvent.click(screen.getByRole('button', { name: 'act' }));
    await waitFor(() => expect(screen.getByTestId('view').textContent).toBe('SM view: p1 VALIDATION_CE'));
    expect(screen.getByTestId('tracker').textContent).toBe('VALIDATION_CE');
    expect(backend.patches).toEqual([{ id: 'p1', stage: 'VALIDATION_CE' }]);
  });

  it('loads the full project list for the page (the cost step 3 removes)', async () => {
    render(<DaoDetailsPage />);
    await screen.findByTestId('view');
    expect(backend.gets.filter(p => p === 'projects')).toHaveLength(1);
    expect(detailProject().id).toBe('p1');
  });
});
