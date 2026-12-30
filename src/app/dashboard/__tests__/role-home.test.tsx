/**
 * The role home pages (ST, SM, CE, SB, SOR, TP: "Mes tâches" + the role dashboard), perf/adr/0002 step 4: they
 * read the slim list from GET /projects/dashboard-projects, fetched once per visit for the inbox and the dashboard,
 * and never the full project list. The fixtures cover each dashboard’s rules (drafts, returned DAOs, each validation
 * stage, contract flags for the ST and the SB, the SB reservation note, closed projects) and carry only the fields
 * the endpoint sends.
 *
 * That the endpoint returns the same values as the full list for those fields is checked against the API by
 * SIGAO-API tests/Sigao.Api.Tests/Projects/DashboardProjectsTests.cs.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const backend = vi.hoisted(() => ({ requested: [] as string[], fail: false }));
const HISTORY = [
  {
    timestamp: '2026-03-02T08:00:00',
    action: 'DAO_CREATED',
    stage: 'ELABORATION',
    actionDate: '2026-03-01T00:00:00',
    endDate: null,
  },
];
const contract = (signedByST: boolean, rest: Record<string, boolean | null> = {}) => ({
  signedByST,
  signedByHolder: null,
  marketApproved: null,
  budgetApproved: null,
  ...rest,
});
const project = (
  id: string,
  stage: string,
  extra: Record<string, unknown> = {},
  dao: Record<string, unknown> = {}
) => ({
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
  project('sm', 'EXAMEN_SM'),
  project('ce', 'VALIDATION_CE'),
  project('sb', 'VALIDATION_ESTIMATION_SB', {
    history: [
      {
        timestamp: '2026-03-04T08:00:00',
        action: 'DAO_VALIDATED_CE',
        stage: 'VALIDATION_CE',
        actionDate: '2026-03-04T00:00:00',
        endDate: null,
      },
      ...HISTORY,
    ],
  }),
  project('pub', 'READY_FOR_PUBLICATION', {
    history: [
      {
        timestamp: '2026-03-05T08:00:00',
        action: 'DAO_ESTIMATION_REJECTED_SB',
        stage: 'VALIDATION_ESTIMATION_SB',
        actionDate: '2026-03-05T00:00:00',
        endDate: null,
      },
      ...HISTORY,
    ],
  }),
  project('tender', 'TENDERING'),
  project('contract', 'CONTRACTING', {
    markets: [
      { id: 'm1', reference: 'M-1/2026', awardedAmount: 0, stage: 'CONTRACTING', contract: contract(false) },
      {
        id: 'm2',
        reference: 'M-2/2026',
        awardedAmount: 450000,
        stage: 'CONTRACTING',
        contract: contract(true, { signedByHolder: true, marketApproved: true, budgetApproved: false }),
      },
    ],
  }),
  project('signed', 'CONTRACTING', {
    markets: [
      {
        id: 'm3',
        stage: 'CONTRACTING',
        contract: contract(true, { signedByHolder: true, marketApproved: true, budgetApproved: true }),
      },
    ],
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
    if (path === 'alerts') return { generatedAt: '2026-03-10T08:00:00Z', alerts: [] };
    throw new Error(`Resource not found: ${path} (404)`);
  }),
}));
vi.mock('next/navigation', async () => ({
  redirect: vi.fn(),
  useRouter: (await import('@/test/url-search-params')).useRouter,
  usePathname: (await import('@/test/url-search-params')).usePathname,
  useSearchParams: (await import('@/test/url-search-params')).useSearchParams,
}));

import DashboardPage from '../page';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectStore } from '@/stores/project-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useAlertStore } from '@/stores/alert-store';

const ROLES = ['ST', 'SM', 'CE', 'SB', 'SOR', 'TP'] as const;

/** The project-list requests (the alert digest asks GET /alerts on its own, see lib/alerts.ts) */
const listRequests = () => backend.requested.filter(path => path !== 'alerts');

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
  useAlertStore.getState().reset();
  useDirectionStore.getState().reset();
  useDirectionStore.setState({
    directions: [{ id: 'dir-1', name: 'Direction 1', abbreviation: 'D1' }] as never,
    _hydrated: true,
  });
});
afterEach(() => {
  cleanup();
});

function signIn(role: string) {
  useAuthStore.setState({
    user: {
      id: `u-${role}`,
      fullName: `${role} User`,
      email: 'x@x',
      role,
      directionId: 'dir-1',
      projectAccesses: [],
    } as never,
  });
}

/** The page once the inbox has loaded (it shows a skeleton before, and the dashboards read the same list). */
async function renderedHome(role: string) {
  signIn(role);
  useAlertStore.getState().reset(); // a fresh visit: the list is fetched again

  const { container } = render(<DashboardPage />);
  await waitFor(() => expect(screen.getAllByText(/Dossiers en attente de votre action/).length).toBeGreaterThan(0));
  const text = container.textContent ?? '';
  cleanup();
  return text;
}

describe('role home pages from /projects/dashboard-projects', () => {
  it.each(ROLES)('%s: one request shared by the inbox and the dashboard, never the full list', async role => {
    await renderedHome(role);
    expect(listRequests()).toEqual(['projects/dashboard-projects']);
    // the alert digest: every role but SOR and TP, whose steps are outside the app's workflow
    expect(backend.requested.includes('alerts')).toBe(!['SOR', 'TP'].includes(role));
    expect(useProjectStore.getState()._hydrated).toBe(false);
  });

  it.each([
    // ST: the inbox has the correction, the signature and the drafts; the follow-up has what other services hold
    [
      'ST',
      [
        'Corriger le DAO retourné',
        'Signer le contrat',
        'Compléter et soumettre le brouillon',
        'Suivi de mes appels d’offres',
        'Chez d’autres services7',
        'Contractualisés1',
      ],
    ],
    // SM: tender and contracting steps are tasks now; the board is a view of /daos, linked from here
    [
      'SM',
      [
        'Examiner le DAO',
        'Réserve du SB sur l’estimation',
        'Clôturer l’appel d’offres et passer à l’attribution',
        'Enregistrer la signature du titulaire',
        'Notifier l’approbation au titulaire',
        'Appels d’offres par étape',
        'dans Appels d’offres',
      ],
    ],
    ['CE', ['Examiner et valider le DAO', 'Mes derniers avis 1', 'Validé']],
    [
      'SB',
      [
        'Valider l’estimation',
        'Approuver l’engagement budgétaire',
        'Marchés en attente d’engagement budgétaire 1',
        'M-2/2026',
        'Total à engager',
      ],
    ],
    ['SOR', ['Il n’y a aucun dossier de paiement nécessitant un examen']],
    ['TP', ['Aucun dossier de paiement ne nécessite votre intervention']],
  ])('the %s page shows its cases', async (role, expected) => {
    const text = await renderedHome(role as string);
    for (const fragment of expected as string[]) expect(text).toContain(fragment);
  });

  it.each([
    ['ST', ['Mes brouillons', 'Actions requises', 'Kanban']],
    ['SM', ['Exécution & réception', 'Paiement', 'Clôturés']],
    ['CE', ['Vous avez 2 appels']],
    ['SB', ['appel(s) d’offres en attente de validation']],
  ])('the %s page no longer repeats the inbox or shows stages after contractualisation', async (role, absent) => {
    const text = await renderedHome(role as string);
    for (const fragment of absent as string[]) expect(text).not.toContain(fragment);
  });

  it('one page title, "Tableau de bord", and the ST’s "Créer un DAO" in the header', async () => {
    useAuthStore.setState({
      user: {
        id: 'u-ST',
        fullName: 'ST User',
        email: 'x@x',
        role: 'ST',
        directionId: 'dir-1',
        projectAccesses: [{ projectId: 'p' }],
      } as never,
    });
    render(<DashboardPage />);
    await screen.findAllByText(/Dossiers en attente de votre action/);
    expect(screen.getAllByRole('heading', { level: 1 }).map(h => h.textContent)).toEqual(['Tableau de bord']);
    expect(screen.getByRole('link', { name: /Créer un DAO/ })).toBeInTheDocument();
  });

  it('shows the inbox skeleton until the list arrives', async () => {
    signIn('CE');
    render(<DashboardPage />);
    expect(screen.queryAllByText(/Dossiers en attente de votre action/)).toEqual([]);
    expect((await screen.findAllByText(/Dossiers en attente de votre action/)).length).toBeGreaterThan(0);
  });

  it('a failed load says so, never "nothing to do", and can be retried', async () => {
    backend.fail = true;
    signIn('CE');
    const { container } = render(<DashboardPage />);
    await screen.findByText('Les dossiers n’ont pas pu être chargés');
    expect(container.textContent).not.toContain('Aucun dossier n’attend votre action');
    expect(container.textContent).not.toContain('Aucun avis');

    backend.fail = false;
    fireEvent.click(screen.getByRole('button', { name: /Réessayer/ }));
    expect((await screen.findAllByText(/Dossiers en attente de votre action/)).length).toBeGreaterThan(0);
    expect(listRequests()).toEqual(['projects/dashboard-projects', 'projects/dashboard-projects']);
  });

  it('Admin and Consultant do not request the role list (their home reads /projects/pending-action-projects)', async () => {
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
    await renderedHome('CE');
    await renderedHome('CE');
    expect(listRequests()).toEqual(['projects/dashboard-projects', 'projects/dashboard-projects']);
  });
});
