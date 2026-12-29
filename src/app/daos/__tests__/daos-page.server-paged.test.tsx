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
  paths: [] as string[],
  board: [] as Record<string, unknown>[],
}));

// The list and its facets come from the browser through the /api rewrite (lib/data getFromBrowser), the board's
// slim list through a server action (fetchFromApi): both reach this fake API
const serve = vi.hoisted(() => async (path: string): Promise<unknown> => {
  const [p, qs] = path.split('?');
  backend.paths.push(p);
  if (p === 'projects/summary/facets') return backend.facets;
  if (p === 'projects/dashboard-projects') return backend.board;
  if (p === 'projects/summary' && qs) {
    const q = Object.fromEntries(new URLSearchParams(qs)) as Query;
    backend.queries.push(q);
    if (backend.failNext) {
      backend.failNext = false;
      throw new Error('Request failed with status 500');
    }
    // The server’s filtering is tested elsewhere; here a direction filter is enough to tell requests apart
    const matching = backend.rows.filter(
      r => !q.directionId || q.directionId === 'all' || r.directionId === q.directionId
    );
    const size = Number(q.pageSize ?? 0);
    const page = Number(q.page ?? 1);
    const items = size > 0 ? matching.slice((page - 1) * size, page * size) : matching;
    return { items, total: matching.length };
  }
  throw new Error(`Resource not found: ${path} (404)`);
});
vi.mock('@/lib/api', () => ({ fetchFromApi: vi.fn(serve) }));
async function browserFetch(url: string) {
  try {
    const body = await serve(url.replace(/^\/api\//, ''));
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  } catch (error) {
    const status = /\((\d{3})\)/.exec(String(error));
    return new Response('{}', { status: status ? Number(status[1]) : 500 });
  }
}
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
    stage: 'EXAMEN_SM',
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
  return (
    within(screen.getByRole('table'))
      .getAllByRole('row')
      .slice(1)
      // the title link (the project sits under it in the same cell)
      .map(r => within(r).getAllByRole('cell')[1].querySelector('a')?.textContent)
  );
}

beforeEach(async () => {
  vi.stubGlobal('fetch', vi.fn(browserFetch));
  (await import('@/test/url-search-params')).setUrl('/daos');
  backend.rows = Array.from({ length: 120 }, (_, i) => row(i + 1, i < 70 ? 'dir-a' : 'dir-b'));
  backend.facets = {
    directionIds: ['dir-a', 'dir-b', 'dir-admin'],
    stages: ['EXAMEN_SM'],
    projectMasterIds: ['m1'],
  };
  backend.queries = [];
  backend.paths = [];
  backend.board = [];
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
    _hydrated: true,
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
    expect(screen.getByRole('heading', { level: 1, name: /Appels d’offres/ })).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
    expect(screen.getByText('Page 1 sur 6')).toBeInTheDocument();
    // filters left at « all » are not sent (lib/data getProjectsSummaryPage)
    expect(backend.queries[0]).toEqual({ page: '1', pageSize: '20' });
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
    // the page number changes at once; the previous rows stay until the new ones arrive
    await waitFor(() => expect(names()[0]).toBe('DAO 101'));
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
    await user.type(screen.getByLabelText('Recherche'), 'lab');
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ search: 'lab', page: '1' }), { timeout: 2000 });
    expect(backend.queries.slice(before).filter(q => q.search)).toHaveLength(1);
  });

  it('a filter change is sent to the server and resets to page 1', async () => {
    const user = userEvent.setup();
    render(<DaosPage />);
    await screen.findByRole('table');
    await user.click(screen.getByRole('combobox', { name: 'Direction' }));
    await user.click(await screen.findByRole('option', { name: 'Direction B' }));
    await waitFor(() => expect(screen.getByText('50')).toBeInTheDocument());
    expect(backend.queries.at(-1)).toMatchObject({ directionId: 'dir-b', page: '1' });
  });

  it('follow-up filters: a phase, who holds it, the delay and the situation are sent to the server', async () => {
    const user = userEvent.setup();
    render(<DaosPage />);
    await screen.findByRole('table');

    await user.click(screen.getByRole('combobox', { name: 'Étape' }));
    // the tracker's phases, said with their first and last stage
    expect(
      await screen.findByRole('option', { name: /^Préparation.*Élaboration → Prêt pour publication/ })
    ).toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /^Passation.*Appel d’offres → Contractualisation/ }));
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ stage: 'PHASE_PASSATION', page: '1' }));

    // one « Chez » filter (no « En attente de » beside it): the holder, the bottleneck report's ?chez=
    expect(screen.queryByRole('combobox', { name: 'En attente de' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: 'Chez' }));
    // the Admin has no turn of its own: holders only
    expect(screen.queryByRole('option', { name: 'Vous (à traiter)' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /^Contrôleur d’État/ }));
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ holder: 'CE', stage: 'PHASE_PASSATION' }));

    // « Délai de traitement » on the main row too
    await user.click(screen.getByRole('combobox', { name: 'Délai de traitement' }));
    await user.click(await screen.findByRole('option', { name: 'Bloqué' }));
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ wait: 'critical', holder: 'CE' }));

    // the situation (launch, returns) is under « Plus de filtres »
    expect(screen.queryByRole('combobox', { name: 'Situation' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Plus de filtres' }));
    await user.click(screen.getByRole('combobox', { name: 'Situation' }));
    await user.click(await screen.findByRole('option', { name: 'Lancement en retard' }));
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ situation: 'late', holder: 'CE' }));
  });

  it('« Chez » › « Vous (à traiter) » is the user’s own turn; picking a holder replaces it', async () => {
    useAuthStore.setState({ user: { id: 'me', fullName: 'Moi', email: 'me@x', role: 'SM' } as never });
    const user = userEvent.setup();
    render(<DaosPage />);
    await screen.findByRole('table');

    await user.click(screen.getByRole('combobox', { name: 'Chez' }));
    await user.click(await screen.findByRole('option', { name: 'Vous (à traiter)' }));
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ waitingFor: 'SM', page: '1' }));
    expect(backend.queries.at(-1)?.holder).toBeUndefined();

    await user.click(screen.getByRole('combobox', { name: 'Chez' }));
    await user.click(await screen.findByRole('option', { name: /^Commission/ }));
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ holder: 'COMMISSION' }));
    expect(backend.queries.at(-1)?.waitingFor).toBeUndefined();
  });

  it('« Plus de filtres » shows the year, nature, mode and priority, from the facets, and stays open while one is on', async () => {
    Object.assign(backend.facets, {
      natures: ['Fournitures', 'Travaux'],
      passationModes: ['AO', 'BC'],
      priorities: ['Moyenne'],
      launchYears: [2027, 2026],
    });
    const user = userEvent.setup();
    render(<DaosPage />);
    await screen.findByRole('table');
    expect(screen.queryByRole('combobox', { name: 'Nature' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Plus de filtres' }));
    await user.click(screen.getByRole('combobox', { name: 'Mode de passation' }));
    await user.click(await screen.findByRole('option', { name: 'Bon de commande (BC)' }));
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ passationMode: 'BC', page: '1' }));
    // with one of them on, the toggle is gone and the controls stay
    expect(screen.queryByRole('button', { name: /de filtres$/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Année de lancement' }));
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['Toutes les années', '2027', '2026']);
    await user.click(screen.getByRole('option', { name: '2027' }));
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ launchYear: '2027', passationMode: 'BC' }));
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
    await user.type(screen.getByLabelText('Recherche'), 'x');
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
    useProjectMasterStore.setState({ projectMasters: many as never, _hydrated: true });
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
    await user.click(screen.getByRole('button', { name: /Exporter/ }));
    await user.click(await screen.findByRole('menuitem', { name: /CSV/ }));
    await waitFor(() => expect(exports.csv).toHaveBeenCalled());
    expect(exports.csv.mock.calls[0][0]).toHaveLength(120);
    expect(backend.queries.at(-1)).toEqual({ pageSize: '0' });
  });

  it('a column header sorts on the server: ascending, descending, then the default order, back to page 1 each time', async () => {
    const user = userEvent.setup();
    render(<DaosPage />);
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Suivant' }));
    await waitFor(() => expect(screen.getByText('Page 2 sur 6')).toBeInTheDocument());
    // the first request has no sort: the default order (newest first)
    expect(backend.queries[0].sort).toBeUndefined();

    const header = () => within(screen.getByRole('table')).getByRole('columnheader', { name: /Budget/ });
    const button = () => within(header()).getByRole('button');
    expect(header()).not.toHaveAttribute('aria-sort');
    expect(button()).toHaveAttribute('title', 'Trier par budget croissant');

    await user.click(button());
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ sort: 'budget', page: '1' }));
    expect(header()).toHaveAttribute('aria-sort', 'ascending');

    await user.click(button());
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ sort: '-budget', page: '1' }));
    expect(header()).toHaveAttribute('aria-sort', 'descending');

    await user.click(button());
    await waitFor(() => expect(header()).not.toHaveAttribute('aria-sort'));
    expect(backend.queries.at(-1)?.sort).toBeUndefined();
  });

  it('the sort is read from the URL, kept by « Réinitialiser », and used by Export', async () => {
    setUrl('/daos?tri=-lancement&direction=dir-b');
    const user = userEvent.setup();
    render(<DaosPage />);
    await screen.findByRole('table');
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ sort: '-lancement', directionId: 'dir-b' }));
    expect(within(screen.getByRole('table')).getByRole('columnheader', { name: /Lancement prévu/ })).toHaveAttribute(
      'aria-sort',
      'descending'
    );

    await user.click(screen.getAllByRole('button', { name: /Réinitialiser/ })[0]);
    await waitFor(() => expect(backend.queries.at(-1)).toMatchObject({ sort: '-lancement' }));
    expect(backend.queries.at(-1)).not.toHaveProperty('directionId');

    await user.click(screen.getByRole('button', { name: /Exporter/ }));
    await user.click(await screen.findByRole('menuitem', { name: /CSV/ }));
    await waitFor(() => expect(exports.csv).toHaveBeenCalled());
    expect(backend.queries.at(-1)).toMatchObject({ pageSize: '0', sort: '-lancement' });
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
    expect(await screen.findByRole('alert')).toHaveTextContent('La liste des appels d’offres n’a pas pu être chargée');
    await user.click(screen.getByRole('button', { name: /Réessayer/ }));
    await screen.findByRole('table');
    await act(async () => {});
    expect(names()).toHaveLength(20);
  });

  describe('page and size in the URL', () => {
    it('writes the filters to the URL, dropping the page, so coming back shows the same filtered list', async () => {
      const user = userEvent.setup();
      setUrl('/daos?page=2');
      render(<DaosPage />);
      await screen.findByRole('table');
      await user.click(screen.getByRole('combobox', { name: 'Direction' }));
      await user.click(await screen.findByRole('option', { name: 'Direction B' }));
      await waitFor(() => expect(window.location.search).toBe('?direction=dir-b'));
      await user.type(screen.getByLabelText('Recherche'), 'froid');
      await waitFor(() => expect(window.location.search).toBe('?direction=dir-b&q=froid'));
      // the fetch waits for the URL to settle (useUrlPaging): React 19 commits the URL a moment before it starts
      await waitFor(() =>
        expect(backend.queries.at(-1)).toMatchObject({ directionId: 'dir-b', search: 'froid', page: '1' })
      );
    });

    it('opens with the filters the URL names (back from a dossier, a refresh, a shared link)', async () => {
      setUrl('/daos?q=froid&direction=dir-b&page=2');
      render(<DaosPage />);
      await screen.findByRole('table');
      expect(screen.getByLabelText('Recherche')).toHaveValue('froid');
      expect(screen.getByRole('combobox', { name: 'Direction' })).toHaveTextContent('Direction B');
      expect(backend.queries[0]).toMatchObject({ search: 'froid', directionId: 'dir-b', page: '2' });
    });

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

describe('the SM’s "Par étape" view', () => {
  const boardProject = (id: string, stage: string) => ({
    id,
    name: `Dossier ${id}`,
    stage,
    directionId: 'dir-a',
    divisionId: 'd',
    dao: { title: `Dossier ${id}`, stage, reference: `${id}/2026`, estimatedBudget: 1000, lots: [], revisions: [] },
    history: [],
    markets: [],
  });

  beforeEach(() => {
    useAuthStore.setState({
      user: { id: 'sm', fullName: 'SM', email: 'sm@x', role: 'SM' } as never,
      isAuthenticated: true,
    });
    if (!('ResizeObserver' in globalThis))
      vi.stubGlobal(
        'ResizeObserver',
        class {
          observe() {}
          unobserve() {}
          disconnect() {}
        }
      );
  });

  it('the list offers the switch to the SM only', async () => {
    render(<DaosPage />);
    expect(await screen.findByRole('link', { name: /Par étape/ })).toHaveAttribute('href', '/daos?vue=etapes');
    expect(screen.getByRole('link', { name: /Liste/ })).toHaveAttribute('href', '/daos');
  });

  it('?vue=etapes shows the board from the slim dashboard list, not the paged summary', async () => {
    backend.board = [boardProject('a', 'EXAMEN_SM'), boardProject('b', 'TENDERING'), boardProject('c', 'EXECUTION')];
    setUrl('/daos?vue=etapes');
    render(<DaosPage />);
    expect(await screen.findByRole('heading', { name: /Appels d’offres par étape/ })).toBeInTheDocument();
    // eight stages, up to contractualisation; the dossier in execution is not on the board
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(8);
    expect(screen.getByText('Dossier a')).toBeInTheDocument();
    expect(screen.queryByText('Dossier c')).not.toBeInTheDocument();
    expect(backend.paths).toContain('projects/dashboard-projects');
    expect(backend.paths).not.toContain('projects/summary');
  });

  it('other roles get the list whatever the URL says', async () => {
    useAuthStore.setState({ user: { id: 'me', fullName: 'Moi', email: 'me@x', role: 'Admin' } as never });
    setUrl('/daos?vue=etapes');
    render(<DaosPage />);
    await waitFor(() => expect(backend.paths).toContain('projects/summary'));
    expect(screen.queryByRole('link', { name: /Par étape/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Tous les appels d’offres par étape/)).not.toBeInTheDocument();
  });
});

describe('who a dossier without the API’s follow-up waits on (its own waitingOn / lastActivityAt)', () => {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

  it('shows the role waited on and since when, "Vous" for the user’s own, never judged late without the API level', async () => {
    useAuthStore.setState({ user: { id: 'me', fullName: 'Moi', email: 'me@x', role: 'SM' } as never });
    Object.assign(backend.rows[0], { waitingOn: ['SM'], lastActivityAt: daysAgo(10) });
    Object.assign(backend.rows[1], { waitingOn: ['CE'], lastActivityAt: daysAgo(2) });
    render(<DaosPage />);
    await screen.findByRole('table');
    // the table's row (the same dossier is also a card, shown instead of the table on phones)
    const rowOf = (name: string) =>
      within(screen.getByRole('table')).getByRole('link', { name }).closest('tr') as HTMLElement;
    await waitFor(() => expect(within(rowOf('DAO 001')).getByText('Vous')).toBeInTheDocument());
    // calendar days since the latest event, said in full: only the API's follow-up says « Attente longue »
    expect(within(rowOf('DAO 001')).getByText('depuis 10 jours')).toBeInTheDocument();
    expect(within(rowOf('DAO 001')).queryByText(/Attente longue/)).not.toBeInTheDocument();
    expect(within(rowOf('DAO 002')).getByText('CE')).toBeInTheDocument();
    expect(within(rowOf('DAO 002')).getByText('depuis 2 jours')).toBeInTheDocument();
    // a dossier the API says waits on nobody shows a dash, not a guess
    expect(within(rowOf('DAO 003')).getAllByText('—').length).toBeGreaterThan(0);
    // the list no longer loads the dashboards' whole slim list for this column
    expect(backend.paths).not.toContain('projects/dashboard-projects');
    // the filter bar has no « À traiter par moi » shortcut: « Chez » › « Vous (à traiter) » filters the list instead
    expect(screen.queryByRole('link', { name: /À traiter par moi/ })).not.toBeInTheDocument();
  });
});
