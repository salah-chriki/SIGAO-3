/**
 * The role home pages (ST, SM, CE, SB, SOR, TP: "Mes tâches" + the role dashboard) on both paths of
 * perf/adr/0002 step 4:
 * - flag off: the full project list from the store, as before;
 * - flag on: the slim list from GET /projects/dashboard-projects, fetched once for the inbox and the dashboard,
 *   with the store left empty and the full list never requested.
 * The same fixture projects go through both paths and every role's page must read the same. The fixtures cover each
 * dashboard's rules (drafts, returned DAOs, each validation stage, contract flags for the ST and the SB, the SB
 * reservation note, closed projects) and carry only the fields the endpoint sends.
 *
 * That the endpoint returns the same values as the full list for those fields is checked against the API by
 * SIGAO-API tests/Sigao.Api.Tests/Projects/DashboardProjectsTests.cs.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '@/lib/types';

const backend = vi.hoisted(() => ({ requested: [] as string[], fail: false }));
const HISTORY = [
  { timestamp: '2026-03-02T08:00:00', action: 'DAO_CREATED', stage: 'ELABORATION', actionDate: '2026-03-01T00:00:00', endDate: null },
];
const contract = (signedByST: boolean, rest: Record<string, boolean | null> = {}) => ({
  signedByST,
  signedByHolder: null,
  marketApproved: null,
  budgetApproved: null,
  ...rest,
});
const project = (id: string, stage: string, extra: Record<string, unknown> = {}, dao: Record<string, unknown> = {}) => ({
  id,
  name: `Projet ${id}`,
  stage,
  directionId: 'dir-1',
  divisionId: 'div-1',
  initiatorName: 'ST User',
  dao: {
    title: `Projet ${id}`,
    stage,
    reference: `${id}/2026`,
    expectedLaunchDate: '2026-04-01T00:00:00',
    estimatedBudget: 300000,
    lots: [{ id: `${id}-l1` }, { id: `${id}-l2` }],
    revisions: [],
    ...dao,
  },
  history: HISTORY,
  markets: [],
  ...extra,
});
const FIXTURES = vi.hoisted(() => ({ projects: [] as unknown[] }));
FIXTURES.projects = [
  project('draft', 'ELABORATION'),
  project('returned', 'ELABORATION', {}, { revisions: [{ id: 'r1' }] }),
  project('sm', 'VALIDATION_SM'),
  project('ce', 'VALIDATION_CE'),
  project('sb', 'VALIDATION_ESTIMATION_SB'),
  project('pub', 'READY_FOR_PUBLICATION', {
    history: [
      { timestamp: '2026-03-05T08:00:00', action: 'DAO_ESTIMATION_REJECTED_SB', stage: 'VALIDATION_ESTIMATION_SB', actionDate: '2026-03-05T00:00:00', endDate: null },
      ...HISTORY,
    ],
  }),
  project('tender', 'TENDERING'),
  project('contract', 'CONTRACTING', {
    markets: [
      { id: 'm1', stage: 'CONTRACTING', contract: contract(false) },
      { id: 'm2', stage: 'CONTRACTING', contract: contract(true, { signedByHolder: true, marketApproved: true, budgetApproved: false }) },
    ],
  }),
  project('signed', 'CONTRACTING', {
    markets: [{ id: 'm3', stage: 'CONTRACTING', contract: contract(true, { signedByHolder: true, marketApproved: true, budgetApproved: true }) }],
  }),
  project('closed', 'CLOSED'),
  project('other-dir', 'VALIDATION_CE', { directionId: 'dir-2' }),
  project('no-dao', 'ELABORATION', { name: '' }, { title: '', reference: null, lots: [], estimatedBudget: 0 }),
];

vi.mock('@/lib/api', () => ({
  fetchFromApi: vi.fn(async (path: string) => {
    backend.requested.push(path.split('?')[0]);
    if (backend.fail) throw new Error('A network error occurred.');
    if (path === 'projects/dashboard-projects') return structuredClone(FIXTURES.projects);
    throw new Error(`Resource not found: ${path} (404)`);
  }),
}));
vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/dashboard',
}));
vi.mock('embla-carousel-react', () => ({ default: () => [() => {}, undefined] }));

import DashboardPage from '../page';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectStore } from '@/stores/project-store';
import { useDirectionStore } from '@/stores/direction-store';

const ROLES = ['ST', 'SM', 'CE', 'SB', 'SOR', 'TP'] as const;

beforeEach(() => {
  backend.requested = [];
  backend.fail = false;
  if (!('ResizeObserver' in globalThis))
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
  useProjectStore.getState().reset();
  useDirectionStore.getState().reset();
  useDirectionStore.setState({ directions: [{ id: 'dir-1', name: 'Direction 1', abbreviation: 'D1' }] as never, _hydrated: true });
});
afterEach(() => {
  cleanup();
  delete window.__SIGAO_FLAGS__;
});

function signIn(role: string) {
  useAuthStore.setState({
    user: { id: `u-${role}`, fullName: `${role} User`, email: 'x@x', role, directionId: 'dir-1', projectAccesses: [] } as never,
  });
}

/** The page once the inbox has loaded (it shows a skeleton before, and the dashboards read the same list). */
async function renderedHome(role: string) {
  signIn(role);
  const { container } = render(<DashboardPage />);
  await waitFor(() => expect(screen.getAllByText(/Dossiers en attente de votre action/).length).toBeGreaterThan(0));
  const text = container.textContent ?? '';
  cleanup();
  return text;
}

async function flagOff(role: string) {
  window.__SIGAO_FLAGS__ = { PER_VIEW_DATA: false };
  useProjectStore.setState({ projects: structuredClone(FIXTURES.projects) as Project[], _hydrated: true });
  return renderedHome(role);
}

async function flagOn(role: string) {
  window.__SIGAO_FLAGS__ = { PER_VIEW_DATA: true };
  useProjectStore.getState().reset();
  return renderedHome(role);
}

describe('role home pages: the same page from the full list (flag off) and from /projects/dashboard-projects (flag on)', () => {
  it.each(ROLES)('%s', async role => {
    const before = await flagOff(role);
    expect(backend.requested).toEqual([]);

    const after = await flagOn(role);
    expect(after).toBe(before);
    // one request shared by the inbox and the dashboard; the store's full list is neither loaded nor requested
    expect(backend.requested).toEqual(['projects/dashboard-projects']);
    expect(useProjectStore.getState()._hydrated).toBe(false);
  });

  // the comparison above is only as good as what the fixtures make the pages show
  it.each([
    // the ST dashboard's own "Actions Requises" reads the legacy project.contract, which the API no longer sends,
    // so a contract to sign shows in the inbox only (as before step 4)
    ['ST', ['Actions Requises (1)', 'Mes Brouillons (2)', 'Mes Projets en Suivi (8)', 'Corriger le DAO retourné', 'Signer le(s) contrat(s)']],
    ['SM', ['Validation SM1', 'Contractualisation2', "Réserve du SB sur l'estimation", 'Valider le DAO']],
    ['CE', ['Vous avez 2 appels', 'Examiner et valider le DAO']],
    ['SB', ['1 appel(s) d\'offres en attente de validation', '1 marché(s) en attente', "Approuver l'engagement budgétaire"]],
    ['SOR', ['Il n\'y a aucun dossier de paiement nécessitant un examen']],
    ['TP', ['Aucun dossier de paiement ne nécessite votre intervention']],
  ])('(fixture check) the %s page shows its cases', async (role, expected) => {
    const text = await flagOn(role as string);
    for (const fragment of expected as string[]) expect(text).toContain(fragment);
  });
});

describe('role home pages with PER_VIEW_DATA on', () => {
  it('shows the inbox skeleton until the list arrives', async () => {
    window.__SIGAO_FLAGS__ = { PER_VIEW_DATA: true };
    signIn('CE');
    render(<DashboardPage />);
    expect(screen.queryAllByText(/Dossiers en attente de votre action/)).toEqual([]);
    expect((await screen.findAllByText(/Dossiers en attente de votre action/)).length).toBeGreaterThan(0);
  });

  it('a failed load shows the pages empty, as a failed full list did', async () => {
    backend.fail = true;
    const text = await flagOn('CE');
    expect(text).toContain("Il n'y a aucun projet nécessitant une évaluation pour le moment.");
  });

  it('Admin and Consultant do not request the role list (their home reads /projects/pending-action-projects)', async () => {
    window.__SIGAO_FLAGS__ = { PER_VIEW_DATA: true };
    for (const role of ['Admin', 'Consultant']) {
      signIn(role);
      render(<DashboardPage />);
      await new Promise(r => setTimeout(r, 20));
      cleanup();
    }
    expect(backend.requested).not.toContain('projects/dashboard-projects');
    expect(backend.requested).not.toContain('projects');
  });

  it('a second visit fetches the list again (no cache: workflow stages stay fresh)', async () => {
    await flagOn('CE');
    await flagOn('CE');
    expect(backend.requested).toEqual(['projects/dashboard-projects', 'projects/dashboard-projects']);
  });
});
