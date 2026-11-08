/**
 * /daos (perf/adr/0002 step 1): the page asks the server for one filtered page at a time.
 *
 * The filtering rules themselves are checked against the API by SIGAO-API perf/scripts/compare_summary_paged.py;
 * these tests check what the page sends and shows: query parameters, debounced search, paging, total, dropdown
 * options from /summary/facets, Export fetching every matching row, and projects without a project master.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

type Query = Record<string, string>;
const backend = vi.hoisted(() => ({
  rows: [] as Record<string, unknown>[],
  facets: { directionIds: [] as string[], stages: [] as string[], projectMasterIds: [] as string[] },
  queries: [] as Record<string, string>[],
  failNext: false,
}));

vi.mock('@/lib/api', () => ({
  fetchFromApi: vi.fn(async (path: string) => {
    const [p, qs] = path.split('?');
    if (p === 'projects/summary/facets') return backend.facets;
    if (p === 'projects/summary' && qs) {
      const q = Object.fromEntries(new URLSearchParams(qs)) as Query;
      backend.queries.push(q);
      if (backend.failNext) {
        backend.failNext = false;
        throw new Error('Request failed with status 500');
      }
      // The server's filtering is tested elsewhere; here a direction filter is enough to tell requests apart
      const matching = backend.rows.filter(
        r => !q.directionId || q.directionId === 'all' || r.directionId === q.directionId
      );
      const size = Number(q.pageSize ?? 0);
      const page = Number(q.page ?? 1);
      const items = size > 0 ? matching.slice((page - 1) * size, page * size) : matching;
      return { items, total: matching.length };
    }
    throw new Error(`Resource not found: ${path} (404)`);
  }),
}));
vi.mock('@/hooks/withAuth', () => ({ withAuth: (Component: unknown) => Component }));
vi.mock('next/navigation', async () => ({
  useRouter: (await import('@/test/url-search-params')).useRouter,
  usePathname: (await import('@/test/url-search-params')).usePathname,
  useSearchParams: (await import('@/test/url-search-params')).useSearchParams,
}));
vi.mock('@/components/shared/transition-link', () => ({
  TransitionLink: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));
const exports = vi.hoisted(() => ({ csv: vi.fn(), excel: vi.fn() }));
vi.mock('@/lib/export-utils', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/export-utils')>();
  return { ...actual, exportToCSV: exports.csv, exportToExcel: exports.excel };
});

import DaosPage from '../page';
import { setUrl } from '@/test/url-search-params';
import { useAuthStore } from '@/stores/auth-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useProjectMasterStore } from '@/stores/project-master-store';

Element.prototype.hasPointerCapture = () => false;
Element.prototype.setPointerCapture = () => {};
Element.prototype.releasePointerCapture = () => {};
Element.prototype.scrollIntoView = () => {};

function row(i: number, dir: string, masterId: string | null = 'm1') {
  return {
    id: `p${i}`,
    name: `DAO ${String(i).padStart(3, '0')}`,
    initiatorId: 'u',
    initiator: { name: 'Init', role: 'ST' },
    directionId: dir,
    directionAbbreviation: dir.toUpperCase(),
    divisionId: 'd',
    divisionAbbreviation: 'D',
    stage: 'VALIDATION_SM',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    dao: {
      reference: `${i}/2026`,
      estimatedBudget: 1000,
      expectedLaunchDate: '2026-09-01',
      documentsCount: 0,
      lotsCount: 1,
    },
    awardedBid: null,
    execution: null,
    projectMasterId: masterId,
    projectMaster: masterId ? { id: masterId, title: 'Programme' } : { id: '', title: '' },
  };
}

function names() {
  return within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map(r => within(r).getAllByRole('cell')[1].textContent);
}

beforeEach(async () => {
  (await import('@/test/url-search-params')).setUrl('/daos');
  backend.rows = Array.from({ length: 120 }, (_, i) => row(i + 1, i < 70 ? 'dir-a' : 'dir-b'));
  backend.facets = {
    directionIds: ['dir-a', 'dir-b', 'dir-admin'],
    stages: ['VALIDATION_SM'],
    projectMasterIds: ['m1'],
  };
  backend.queries = [];
  useAuthStore.setState({
    user: { id: 'me', fullName: 'Moi', email: 'me@x', role: 'Admin' } as never,
    isAuthenticated: true,
  });
  useDirectionStore.setState({
    directions: [
      { id: 'dir-a', name: 'Direction A', abbreviation: 'A' },
      { id: 'dir-b', name: 'Direction B', abbreviation: 'B' },
      { id: 'dir-admin', name: 'Administration', abbreviation: 'ADM' },
      { id: 'dir-c', name: 'Direction C', abbreviation: 'C' },
    ] as never,
  });
  useProjectMasterStore.setState({
    projectMasters: [
      { id: 'm1', title: 'Programme' },
      { id: 'm2', title: 'Autre' },
    ] as never,
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  exports.csv.mockReset();
});

describe('/daos', () => {
  it('shows the first page of 20 and the server total, and asks for page 1 with the default filters', async () => {
    render(<DaosPage />);
    await screen.findByRole('table');
    expect(names()).toHaveLength(20);
    expect(names()[0]).toBe('DAO 001');
    expect(screen.getByText(/Supervision des appels d’offres \(120\)/)).toBeInTheDocument();
    expect(screen.getByText('Page 1 sur 6')).toBeInTheDocument();
    expect(backend.queries[0]).toMatchObject({
      page: '1',
      pageSize: '20',
      directionId: 'all',
      stage: 'all',
      projectMaster: 'all',
    });
  });

  it('pages through the results', async () => {
    const user = userEvent.setup();
    render(<DaosPage />);
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Suivant' }));
    await waitFor(() => expect(names()[0]).toBe('DAO 021'));
    for (let page = 3; page <= 6; page++) {
      await user.click(screen.getByRole('button', { name: 'Suivant' }));
      await waitFor(() => expect(screen.getByText(`Page ${page} sur 6`)).toBeInTheDocument());
    }
    expect(names()[0]).toBe('DAO 101');
    expect(screen.getByRole('button', { name: 'Suivant' })).toBeDisabled();
    expect(screen.getByText('101–120 sur 120')).toBeInTheDocument();
  });

  it('sends the search 300 ms after typing stops, once, and goes back to page 1', async () => {
    const user = userEvent.setup();
    render(<DaosPage />);
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Suivant' }));
    await waitFor(() => expect(screen.getByText('Page 2 sur 6')).toBeInTheDocument());
    const before = backend.queries.length;
    await user.type(screen.getByPlaceholderText('Titre, référence...'), 'lab');
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ search: 'lab', page: '1' }), { timeout: 2000 });
    expect(backend.queries.slice(before).filter(q => q.search)).toHaveLength(1);
  });

  it('a filter change is sent to the server and resets to page 1', async () => {
    const user = userEvent.setup();
    render(<DaosPage />);
    await screen.findByRole('table');
    await user.click(screen.getByRole('combobox', { name: 'Direction' }));
    await user.click(await screen.findByRole('option', { name: 'Direction B' }));
    await waitFor(() => expect(screen.getByText(/Supervision des appels d’offres \(50\)/)).toBeInTheDocument());
    expect(backend.queries.at(-1)).toMatchObject({ directionId: 'dir-b', page: '1' });
  });

  it('dropdown options come from /summary/facets with the same rules as before (no dir-admin, store entries only)', async () => {
    const user = userEvent.setup();
    render(<DaosPage />);
    await screen.findByRole('table');
    await user.click(screen.getByRole('combobox', { name: 'Direction' }));
    const options = (await screen.findAllByRole('option')).map(o => o.textContent);
    expect(options).toEqual(['Toutes les directions', 'Direction A', 'Direction B']);
  });

  // Pinned before perf round 2 D1 (project options rendered only while the list is open): same options, same
  // request, same label in the closed trigger, including after the page re-renders.
  it('project filter: options are the facet masters present in the store, after "Tous les projets"', async () => {
    const user = userEvent.setup();
    render(<DaosPage />);
    await screen.findByRole('table');
    expect(screen.getByRole('combobox', { name: 'Projet' })).toHaveTextContent('Tous les projets');
    await user.click(screen.getByRole('combobox', { name: 'Projet' }));
    const options = (await screen.findAllByRole('option')).map(o => o.textContent);
    expect(options).toEqual(['Tous les projets', 'Programme']);
  });

  it('project filter: choosing a project sends it and resets to page 1', async () => {
    const user = userEvent.setup();
    render(<DaosPage />);
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Suivant' }));
    await waitFor(() => expect(screen.getByText('Page 2 sur 6')).toBeInTheDocument());
    await user.click(screen.getByRole('combobox', { name: 'Projet' }));
    await user.click(await screen.findByRole('option', { name: 'Programme' }));
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ projectMaster: 'm1', page: '1' }));
  });

  it('project filter: the closed trigger keeps showing the chosen project while the page re-renders', async () => {
    const user = userEvent.setup();
    render(<DaosPage />);
    await screen.findByRole('table');
    await user.click(screen.getByRole('combobox', { name: 'Projet' }));
    await user.click(await screen.findByRole('option', { name: 'Programme' }));
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(screen.getByRole('combobox', { name: 'Projet' })).toHaveTextContent('Programme');
    await user.type(screen.getByPlaceholderText('Titre, référence...'), 'x');
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ search: 'x', projectMaster: 'm1' }), {
      timeout: 2000,
    });
    expect(screen.getByRole('combobox', { name: 'Projet' })).toHaveTextContent('Programme');
  });

  it('project filter: a list longer than one batch ends up complete and in order, the chosen one included', async () => {
    const many = Array.from({ length: 450 }, (_, i) => ({
      id: `m${i + 1}`,
      title: `P${String(i + 1).padStart(3, '0')}`,
    }));
    useProjectMasterStore.setState({ projectMasters: many as never });
    backend.facets = { ...backend.facets, projectMasterIds: many.map(m => m.id) };
    const user = userEvent.setup();
    render(<DaosPage />);
    await screen.findByRole('table');
    await user.click(screen.getByRole('combobox', { name: 'Projet' }));
    await user.click(await screen.findByRole('option', { name: 'P003' }));
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ projectMaster: 'm3' }));
    await user.click(screen.getByRole('combobox', { name: 'Projet' }));
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(451), { timeout: 3000 });
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual([
      'Tous les projets',
      ...many.map(m => m.title),
    ]);
  });

  it('Export fetches every matching row (pageSize 0) with the current filters', async () => {
    const user = userEvent.setup();
    render(<DaosPage />);
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: /CSV/ }));
    await waitFor(() => expect(exports.csv).toHaveBeenCalled());
    expect(exports.csv.mock.calls[0][0]).toHaveLength(120);
    expect(backend.queries.at(-1)).toMatchObject({ pageSize: '0', directionId: 'all' });
  });

  it('projects without a project master (projectMasterId null) are shown, not an error', async () => {
    backend.rows = [row(1, 'dir-a', null), row(2, 'dir-a')];
    render(<DaosPage />);
    await screen.findByRole('table');
    expect(names()).toEqual(['DAO 001', 'DAO 002']);
  });

  it('a failed first load shows the error state, and Réessayer loads again', async () => {
    backend.failNext = true;
    const user = userEvent.setup();
    render(<DaosPage />);
    expect(await screen.findByText('Une erreur est survenue lors du chargement')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Réessayer/ }));
    await screen.findByRole('table');
    await act(async () => {});
    expect(names()).toHaveLength(20);
  });

  describe('page and size in the URL', () => {
    it('opens on the page and size the URL names', async () => {
      setUrl('/daos?page=3&pageSize=50');
      render(<DaosPage />);
      await screen.findByRole('table');
      expect(names()[0]).toBe('DAO 101');
      expect(backend.queries[0]).toMatchObject({ page: '3', pageSize: '50' });
      expect(screen.getByText('101–120 sur 120')).toBeInTheDocument();
    });

    it('writes the page to the URL, and drops it again on page 1', async () => {
      const user = userEvent.setup();
      render(<DaosPage />);
      await screen.findByRole('table');
      await user.click(screen.getByRole('button', { name: 'Suivant' }));
      await waitFor(() => expect(window.location.search).toBe('?page=2'));
      await user.click(screen.getByRole('button', { name: 'Précédent' }));
      await waitFor(() => expect(window.location.search).toBe(''));
    });

    it('changing the page size goes back to page 1 and is written to the URL', async () => {
      setUrl('/daos?page=3');
      const user = userEvent.setup();
      render(<DaosPage />);
      await screen.findByRole('table');
      await user.click(screen.getByRole('combobox', { name: 'Lignes par page' }));
      await user.click(await screen.findByRole('option', { name: '100' }));
      await waitFor(() => expect(names()).toHaveLength(100));
      expect(window.location.search).toBe('?pageSize=100');
      expect(backend.queries.at(-1)).toMatchObject({ page: '1', pageSize: '100' });
    });

    it('a page past the end goes to the last page', async () => {
      setUrl('/daos?page=99');
      render(<DaosPage />);
      await waitFor(() => expect(screen.getByText('Page 6 sur 6')).toBeInTheDocument());
      expect(names()[0]).toBe('DAO 101');
      expect(window.location.search).toBe('?page=6');
    });

    it('an invalid page or size falls back to page 1 of 20', async () => {
      setUrl('/daos?page=abc&pageSize=37');
      render(<DaosPage />);
      await screen.findByRole('table');
      expect(backend.queries[0]).toMatchObject({ page: '1', pageSize: '20' });
    });
  });
});
