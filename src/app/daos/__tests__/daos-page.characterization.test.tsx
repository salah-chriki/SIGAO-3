/**
 * Characterization tests for /daos (perf/adr/0002, Phase 5).
 *
 * They pin down what the page shows today for a given /projects/summary response: which rows, in what order,
 * for every search and filter, which options the filter dropdowns offer, what Export receives, and the quirks
 * (a DAO with 0 lots shows "1"; one invalid row, including any project without a project master, turns the whole
 * page into the error state). ADR 0002 moves filtering, sorting and paging to the server; these cases are its specification.
 *
 * Written before ADR 0002 is implemented and not to be edited while it is. They run with PER_VIEW_DATA off
 * (the old path); the server-side path gets its own tests against the same cases.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

const backend = vi.hoisted(() => ({ summary: [] as unknown[] }));

vi.mock('@/lib/api', () => ({
  fetchFromApi: vi.fn(async (path: string) => {
    if (path.split('?')[0] === 'projects/summary') return backend.summary;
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
  TransitionLink: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));
const exports = vi.hoisted(() => ({ csv: vi.fn(), excel: vi.fn() }));
vi.mock('@/lib/export-utils', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/export-utils')>();
  return { ...actual, exportToCSV: exports.csv, exportToExcel: exports.excel };
});

import DaosPage from '../page';
import { setUrl } from '@/test/url-search-params';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectStore } from '@/stores/project-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useProjectMasterStore } from '@/stores/project-master-store';

// Radix Select needs these in jsdom
Element.prototype.hasPointerCapture = () => false;
Element.prototype.setPointerCapture = () => {};
Element.prototype.releasePointerCapture = () => {};
Element.prototype.scrollIntoView = () => {};

type Row = {
  id: string;
  name: string;
  ref: string | null;
  initiator: string;
  role?: string;
  dir: string;
  dirAbbr: string;
  stage: string;
  master: { id: string; title: string };
  masterId: string | null;
  createdAt: string;
  lots: number;
  docs: number;
  budget: number;
};

// Shapes as the API returns them (ProjectSummaryDto, camelCase)
function summary(r: Row) {
  return {
    id: r.id,
    name: r.name,
    initiatorId: `u-${r.id}`,
    initiator: { name: r.initiator, role: r.role ?? 'ST' },
    directionId: r.dir,
    directionAbbreviation: r.dirAbbr,
    divisionId: `div-${r.dir}`,
    divisionAbbreviation: 'DIV',
    stage: r.stage,
    createdAt: r.createdAt,
    updatedAt: r.createdAt,
    dao: {
      reference: r.ref,
      estimatedBudget: r.budget,
      expectedLaunchDate: '2026-09-01',
      documentsCount: r.docs,
      lotsCount: r.lots,
    },
    awardedBid: null,
    execution: null,
    projectMasterId: r.masterId,
    projectMaster: r.master,
  };
}

const M1 = { id: 'm1', title: 'Programme laboratoire' };
const M2 = { id: 'm2', title: 'Bâtiments' };
const M3 = { id: 'm3', title: 'Réseaux' };

const P1 = summary({
  id: 'p1',
  name: 'Achat de vaccins',
  ref: '01/2026',
  initiator: 'Youssef Alaoui',
  dir: 'dir-dsa',
  dirAbbr: 'DSA',
  stage: 'VALIDATION_SM',
  master: M1,
  masterId: 'm1',
  createdAt: '2026-03-01T10:00:00Z',
  lots: 2,
  docs: 3,
  budget: 1500000,
});
const P2 = summary({
  id: 'p2',
  name: 'Maintenance réseau',
  ref: null,
  initiator: 'Fatima Bennani',
  dir: 'dir-sg',
  dirAbbr: 'SG',
  stage: 'CONTRACTING',
  master: M3,
  masterId: 'm3',
  createdAt: '2026-06-15T10:00:00Z',
  lots: 0,
  docs: 0,
  budget: 0,
});
const P3 = summary({
  id: 'p3',
  name: 'Fourniture LAB',
  ref: '07/2025',
  initiator: 'Karim Tazi',
  dir: 'dir-dsa',
  dirAbbr: 'DSA',
  stage: 'TENDERING',
  master: M1,
  masterId: 'm1',
  createdAt: '2025-12-20T10:00:00Z',
  lots: 1,
  docs: 1,
  budget: 250000,
});
const P4 = summary({
  id: 'p4',
  name: 'Travaux',
  ref: 'LAB-12/2026',
  initiator: 'Omar Lahlou',
  dir: 'dir-admin',
  dirAbbr: 'ADM',
  stage: 'ELABORATION',
  master: M2,
  masterId: 'm2',
  createdAt: '2026-01-10T10:00:00Z',
  lots: 3,
  docs: 0,
  budget: 90000,
});
const P5 = summary({
  id: 'p5',
  name: 'Étude',
  ref: '02/2026',
  initiator: 'Labib Fassi',
  dir: 'dir-sg',
  dirAbbr: 'SG',
  stage: 'VALIDATION_SM',
  master: M2,
  masterId: 'm2',
  createdAt: '2026-02-02T10:00:00Z',
  lots: 1,
  docs: 2,
  budget: 12000,
});

const DIRECTIONS = [
  { id: 'dir-dsa', name: 'Direction DSA', abbreviation: 'DSA' },
  { id: 'dir-sg', name: 'Secrétariat Général', abbreviation: 'SG' },
  { id: 'dir-admin', name: 'Administration', abbreviation: 'ADM' },
  { id: 'dir-unused', name: 'Direction inutilisée', abbreviation: 'DIU' },
];
const MASTERS = [M1, M2, M3, { id: 'm4', title: 'Projet sans DAO' }];

function setUser(role: string) {
  useAuthStore.setState({ user: { id: 'me', fullName: 'Moi', email: 'me@x', role } as never, isAuthenticated: true });
}

async function renderPage(rows: unknown[], role = 'Admin') {
  backend.summary = rows;
  setUser(role);
  render(<DaosPage />);
  if (rows.length) await screen.findByRole('table');
}

function visibleNames() {
  const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1); // header row first
  return rows.map(r => within(r).getAllByRole('cell')[1].textContent);
}

async function choose(label: string, option: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
}

async function optionsOf(label: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('combobox', { name: label }));
  const names = (await screen.findAllByRole('option')).map(o => o.textContent);
  await user.keyboard('{Escape}');
  return names;
}

beforeEach(async () => {
  (await import('@/test/url-search-params')).setUrl('/daos');
  window.__SIGAO_FLAGS__ = { PER_VIEW_DATA: false } as never;
  useProjectStore.setState({
    summaryProjects: [],
    _summaryHydrated: false,
    _summaryLoading: false,
    _summaryError: null,
  });
  useDirectionStore.setState({ directions: DIRECTIONS as never });
  useProjectMasterStore.setState({ projectMasters: MASTERS as never });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  exports.csv.mockReset();
  exports.excel.mockReset();
  delete window.__SIGAO_FLAGS__;
});

describe('/daos list (PER_VIEW_DATA off)', () => {
  it('shows every project, newest first, with the count in the title', async () => {
    await renderPage([P1, P2, P3, P4, P5]);
    expect(visibleNames()).toEqual(['Maintenance réseau', 'Achat de vaccins', 'Étude', 'Travaux', 'Fourniture LAB']);
    expect(screen.getByText(/Supervision des appels d’offres \(5\)/)).toBeInTheDocument();
  });

  it('search is trimmed, case-insensitive, and matches name, DAO reference or initiator name — not the project master', async () => {
    await renderPage([P1, P2, P3, P4, P5]);
    await userEvent.setup().type(screen.getByPlaceholderText('Titre, référence...'), '  lAb ');
    await waitFor(() => expect(visibleNames()).toEqual(['Étude', 'Travaux', 'Fourniture LAB']));
    expect(screen.getByText(/Supervision des appels d’offres \(3\)/)).toBeInTheDocument();
  });

  it('a search that is only spaces matches everything', async () => {
    await renderPage([P1, P2, P3, P4, P5]);
    await userEvent.setup().type(screen.getByPlaceholderText('Titre, référence...'), '   ');
    await waitFor(() => expect(visibleNames()).toHaveLength(5));
  });

  it('direction, stage and project filters each narrow the list, and combine', async () => {
    await renderPage([P1, P2, P3, P4, P5]);
    await choose('Direction', 'Direction DSA');
    await waitFor(() => expect(visibleNames()).toEqual(['Achat de vaccins', 'Fourniture LAB']));
    await choose('Étape', 'Validation SM');
    await waitFor(() => expect(visibleNames()).toEqual(['Achat de vaccins']));
    await choose('Direction', 'Toutes les directions');
    await waitFor(() => expect(visibleNames()).toEqual(['Achat de vaccins', 'Étude']));
    await choose('Projet', 'Bâtiments');
    await waitFor(() => expect(visibleNames()).toEqual(['Étude']));
  });

  it('no match shows the empty state instead of the table', async () => {
    await renderPage([P1, P2, P3, P4, P5]);
    await userEvent.setup().type(screen.getByPlaceholderText('Titre, référence...'), 'zzz');
    await waitFor(() => expect(screen.queryByRole('table')).not.toBeInTheDocument());
    expect(screen.getByText(/Supervision des appels d’offres \(0\)/)).toBeInTheDocument();
  });

  it('dropdowns offer only values present in the data; directions never offer dir-admin', async () => {
    await renderPage([P1, P2, P3, P4, P5]);
    expect(await optionsOf('Direction')).toEqual(['Toutes les directions', 'Direction DSA', 'Secrétariat Général']);
    expect(await optionsOf('Projet')).toEqual(['Tous les projets', 'Programme laboratoire', 'Bâtiments', 'Réseaux']);
    const stages = await optionsOf('Étape');
    expect(stages[0]).toBe('Toutes les étapes');
    expect(stages).toHaveLength(5); // the four stages in use, in workflow order
  });

  it('row cells: missing reference shows "-", 0 lots shows "1", no documents shows "-"', async () => {
    await renderPage([P2]);
    const cells = within(within(screen.getByRole('table')).getAllByRole('row')[1]).getAllByRole('cell');
    expect(cells[0].textContent).toBe('-');
    expect(cells[2].textContent).toBe('Réseaux');
    expect(cells[7].textContent).toBe('1');
    expect(cells[8].textContent).toBe('-');
    expect(cells[1].querySelector('a')?.getAttribute('href')).toBe('/dao/p2');
  });

  it('Export receives exactly the filtered rows, in display order', async () => {
    await renderPage([P1, P2, P3, P4, P5]);
    const user = userEvent.setup();
    await user.type(screen.getByPlaceholderText('Titre, référence...'), 'lab');
    await waitFor(() => expect(visibleNames()).toHaveLength(3));
    await user.click(screen.getByRole('button', { name: /CSV/ }));
    await user.click(screen.getByRole('button', { name: /Excel/ }));
    const titles = (rows: Record<string, unknown>[]) => rows.map(r => r["Titre de l'appel d'offres"]);
    expect(titles(exports.csv.mock.calls[0][0])).toEqual(['Étude', 'Travaux', 'Fourniture LAB']);
    expect(titles(exports.excel.mock.calls[0][0])).toEqual(['Étude', 'Travaux', 'Fourniture LAB']);
  });

  it('one invalid row puts the whole page in the error state', async () => {
    backend.summary = [P1, { ...P2, name: undefined }];
    setUser('Admin');
    render(<DaosPage />);
    expect(await screen.findByText('Une erreur est survenue lors du chargement')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('a project without a project master (projectMasterId null, as the API sends it) puts the whole page in the error state', async () => {
    backend.summary = [P1, { ...P2, projectMasterId: null, projectMaster: { id: '', title: '' } }];
    setUser('Admin');
    render(<DaosPage />);
    expect(await screen.findByText('Une erreur est survenue lors du chargement')).toBeInTheDocument();
  });

  it('ST: no direction filter and a title without the count', async () => {
    await renderPage([P1, P2], 'ST');
    expect(screen.queryByRole('combobox', { name: 'Direction' })).not.toBeInTheDocument();
    expect(screen.getByText('Appels d’offres de vos Directions et Divisions')).toBeInTheDocument();
    expect(visibleNames()).toEqual(['Maintenance réseau', 'Achat de vaccins']);
  });
});

describe('/daos list paging (PER_VIEW_DATA off)', () => {
  // 45 projects, the newest first: "Projet 45" … "Projet 01"
  const many = Array.from({ length: 45 }, (_, i) => ({
    ...(P1 as object),
    id: `many-${i + 1}`,
    name: `Projet ${String(i + 1).padStart(2, '0')}`,
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
  }));
  const next = () => screen.getByRole('button', { name: 'Suivant' });

  it('shows the first 20, with the range, the match count in the title and the total', async () => {
    await renderPage(many);
    expect(visibleNames()).toHaveLength(20);
    expect(visibleNames()[0]).toBe('Projet 45');
    expect(visibleNames()[19]).toBe('Projet 26');
    expect(screen.getByText('1–20 sur 45')).toBeInTheDocument();
    expect(screen.getByText(/Supervision des appels d’offres \(45\)/)).toBeInTheDocument();
  });

  it('goes to the next page and keeps the page in the URL', async () => {
    await renderPage(many);
    await userEvent.setup().click(next());
    await waitFor(() => expect(visibleNames()[0]).toBe('Projet 25'));
    expect(screen.getByText('21–40 sur 45')).toBeInTheDocument();
    expect(window.location.search).toBe('?page=2');
  });

  it('opens on the page the URL names, and the last page holds the remainder', async () => {
    setUrl('/daos?page=3');
    await renderPage(many);
    expect(visibleNames()).toEqual(['Projet 05', 'Projet 04', 'Projet 03', 'Projet 02', 'Projet 01']);
    expect(next()).toBeDisabled();
  });

  it('a page past the end goes to the last page once the list is loaded', async () => {
    setUrl('/daos?page=99');
    await renderPage(many);
    await waitFor(() => expect(screen.getByText('Page 3 sur 3')).toBeInTheDocument());
    expect(window.location.search).toBe('?page=3');
  });

  it('a filter goes back to page 1', async () => {
    setUrl('/daos?page=2');
    await renderPage(many);
    expect(screen.getByText('Page 2 sur 3')).toBeInTheDocument();
    await userEvent.setup().type(screen.getByPlaceholderText('Titre, référence...'), 'Projet 4');
    await waitFor(() => expect(screen.getByText(/Supervision des appels d’offres \(6\)/)).toBeInTheDocument());
    expect(visibleNames()).toHaveLength(6);
    expect(window.location.search).toBe('');
  });

  it('changing the page size shows more rows and goes back to page 1', async () => {
    setUrl('/daos?page=2');
    await renderPage(many);
    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox', { name: 'Lignes par page' }));
    await user.click(await screen.findByRole('option', { name: '50' }));
    await waitFor(() => expect(visibleNames()).toHaveLength(45));
    expect(window.location.search).toBe('?pageSize=50');
  });

  it('Export still receives every filtered row, not just the page', async () => {
    await renderPage(many);
    await userEvent.setup().click(screen.getByRole('button', { name: /CSV/ }));
    expect(exports.csv.mock.calls[0][0]).toHaveLength(45);
  });

  it('shows no pager when the list fits the smallest page size', async () => {
    await renderPage([P1, P2, P3, P4, P5]);
    expect(screen.queryByText('Lignes par page')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });
});
