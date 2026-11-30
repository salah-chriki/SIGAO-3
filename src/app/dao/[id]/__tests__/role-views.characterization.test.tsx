/**
 * Characterization of the role-specific DAO views CE, SB, SOR, TP and Admin (cleanup hotspot #3), before the
 * shared layout is extracted. Pins, per role and stage: what the Actions tab shows, the props each view hands
 * to the shared children (stubbed), the other tabs, and exactly what every action sends (PATCH diff +
 * notification), including validation paths that send nothing.
 *
 * Snapshots are the current behavior; a refactoring must leave them unchanged. Never update them to make a
 * refactoring pass: a difference is either a regression or a bug to log in cleanup/BUGS-FOUND.md.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Project, ProjectStage, User } from '@/lib/types';
import { backend, installFetchStub } from '@/test/characterization/fake-backend';
import {
  ALL_STAGES,
  consult,
  dialog,
  freezeClock,
  outline,
  patchDiff,
  projectAt,
  resetStores,
  user,
} from '@/test/characterization/dao-harness';
import { toastLog } from '@/test/characterization/toast-log';

vi.mock('@/lib/api', async () => (await import('@/test/characterization/fake-backend')).apiMock());
vi.mock('@/hooks/use-toast', async importOriginal =>
  (await import('@/test/characterization/toast-log')).recordingToastModule(await importOriginal())
);
vi.mock('@/hooks/use-password-status', () => ({ usePasswordStatus: () => undefined }));
// The reference check is debounced (audit R17); here it answers at once, or a confirm button would still be disabled when the test clicks it
vi.mock('@/hooks/use-reference-check', async importOriginal => ({
  ...(await importOriginal<typeof import('@/hooks/use-reference-check')>()),
  useReferenceCheck: () => ({ status: 'available' }),
}));
vi.mock('@/app/dao/[id]/components/dao-details', async () =>
  (await import('@/test/characterization/stubs')).stubModule('DaoDetails')
);
vi.mock('@/app/dao/[id]/components/provisional-timeline', async () =>
  (await import('@/test/characterization/stubs')).stubModule('ProvisionalTimeline')
);
vi.mock('@/app/dao/[id]/components/lots-list', async () =>
  (await import('@/test/characterization/stubs')).stubModule('LotsList')
);
vi.mock('@/app/dao/[id]/components/markets-list', async () =>
  (await import('@/test/characterization/stubs')).stubModule('MarketsList')
);
vi.mock('@/app/dao/[id]/components/ao-actors', async () =>
  (await import('@/test/characterization/stubs')).stubModule('AoActors')
);
vi.mock('@/components/shared/history-log', async () =>
  (await import('@/test/characterization/stubs')).stubModule('HistoryLog')
);
vi.mock('@/components/shared/editable-dao-documents', async () =>
  (await import('@/test/characterization/stubs')).stubModule('EditableDaoDocuments')
);
vi.mock('@/components/shared/dao-document-list', async () =>
  (await import('@/test/characterization/stubs')).stubModule('DaoDocumentList')
);

import CeDaoView from '../components/ce-dao-view';
import SbDaoView from '../components/sb-dao-view';
import SorDaoView from '../components/sor-dao-view';
import TpDaoView from '../components/tp-dao-view';
import AdminDaoView from '../components/admin-dao-view';

type View = (props: { project: Project; user: User }) => React.JSX.Element;
const VIEWS: [string, View, User['role']][] = [
  ['CE', CeDaoView as View, 'CE'],
  ['SB', SbDaoView as View, 'SB'],
  ['SOR', SorDaoView as View, 'SOR'],
  ['TP', TpDaoView as View, 'TP'],
  ['Admin', AdminDaoView as View, 'Admin'],
];

/** Renders a view once its first fetches (reads, reviews) answered: the decision buttons wait for them */
async function show(View: View, project: Project, viewer: User) {
  resetStores(viewer, [project]);
  const result = render(<View project={project} user={viewer} />);
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0));
  });
  return result;
}

/** Open a decision dialog by its trigger, type the comment (when given) and confirm it */
async function confirmAction(trigger: string | RegExp, confirm: string | RegExp, comment?: string) {
  await userEvent.click(screen.getByRole('button', { name: trigger }));
  if (comment) await userEvent.type(dialog().getByRole('textbox'), comment);
  await userEvent.click(dialog().getByRole('button', { name: confirm }));
}

/** Everything the action sent: PATCH diffs against `before`, and the other writes as-is */
async function sent(before: Project, expectedWrites: number) {
  await waitFor(() => expect(backend.writes().length).toBeGreaterThanOrEqual(expectedWrites));
  // let trailing awaits (notifications, toasts) settle. In-scope workflow steps send one write: the API notifies
  // whoever has a new step (SIGAO-API Services/WorkflowNotifier.cs)
  await act(async () => {
    await new Promise(r => setTimeout(r, 0));
  });
  return backend
    .writes()
    .map(w =>
      w.method === 'PATCH' && /^projects\/[^/]+$/.test(w.path)
        ? { PATCH: w.path, ...patchDiff(before, w.body as Record<string, unknown>) }
        : { [w.method]: w.path, body: w.body }
    );
}

const toasts = () => [...toastLog];

beforeEach(() => {
  // These tests pin the role views against the original "Documents du DAO" component (download-based reads, 3 required
  // pieces). v2, the default, is covered by dao-documents-v2/__tests__ and the Playwright specs.
  window.__SIGAO_FLAGS__ = { DAO_DOCUMENTS_V2: false };
  freezeClock();
  installFetchStub();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe.each(VIEWS)('%s view', (name, View, role) => {
  it.each(ALL_STAGES)('Actions tab at %s', async stage => {
    await show(View, projectAt(stage as ProjectStage), user(role));
    expect(outline()).toMatchSnapshot();
  });

  it('the other tabs, and what they hand to the shared components', async () => {
    await show(View, projectAt('CONTRACTING'), user(role));
    const tabs = screen.getAllByRole('tab').map(t => t.textContent);
    const seen: Record<string, string> = {};
    for (const tab of tabs) {
      await userEvent.click(screen.getByRole('tab', { name: tab! }));
      seen[tab!] = outline(document.querySelector('[role="tabpanel"][data-state="active"]') as HTMLElement);
    }
    expect(seen).toMatchSnapshot();
  });

  it('without the AccessAOHistory permission there is no history tab (Admin always has it)', async () => {
    await show(View, projectAt('TENDERING'), user(role, { permissions: [] }));
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toMatchSnapshot();
  });

  it(`is not affected by the viewer’s role field (${name} view rendered for an ST user)`, async () => {
    await show(View, projectAt('VALIDATION_CE'), user('ST', { permissions: [] }));
    expect(outline()).toMatchSnapshot();
  });
});

describe('CE actions (VALIDATION_CE)', () => {
  const ce = user('CE');

  it('validate and request revisions wait until every document is consulted, and say why', async () => {
    const p = projectAt('VALIDATION_CE');
    await show(CeDaoView as View, p, ce);
    for (const name of ['Valider l’appel d’offres', 'Demander des révisions']) {
      const button = screen.getByRole('button', { name }) as HTMLButtonElement;
      expect(button.disabled).toBe(true);
      expect(button.getAttribute('aria-describedby')).toBe('ce-decision-blocked');
    }
    expect(screen.getByText('Consultez encore 2 documents pour pouvoir décider.')).toBeTruthy();
    expect(backend.writes()).toEqual([]);
  });

  it('validate, after consulting the documents', async () => {
    const p = projectAt('VALIDATION_CE');
    resetStores(ce, [p]);
    consult('p1', ce.id, ['doc-1', 'doc-2']);
    render(<CeDaoView project={p} user={ce} />);
    await confirmAction('Valider l’appel d’offres', 'Valider l’appel d’offres');
    expect(await sent(p, 1)).toMatchSnapshot();
    expect(toasts()).toMatchSnapshot();
  });

  it('request revisions needs a comment; with one, it sends the project back to SM', async () => {
    const p = projectAt('VALIDATION_CE');
    resetStores(ce, [p]);
    consult('p1', ce.id, ['doc-1', 'doc-2']);
    render(<CeDaoView project={p} user={ce} />);
    // without a comment the dialog refuses, on the field, and sends nothing
    await confirmAction('Demander des révisions', 'Demander des révisions');
    expect(dialog().getByText('Un commentaire est obligatoire pour cette décision.')).toBeTruthy();
    expect(backend.writes()).toEqual([]);
    await userEvent.type(dialog().getByRole('textbox'), 'Revoir le CPS');
    await userEvent.click(dialog().getByRole('button', { name: 'Demander des révisions' }));
    expect(await sent(p, 1)).toMatchSnapshot();
  });
});

describe('SB actions', () => {
  const sb = user('SB');

  it('validate and reserve wait until the required pieces are read, and say why', async () => {
    await show(SbDaoView as View, projectAt('VALIDATION_ESTIMATION_SB'), sb);
    for (const name of ['Valider l’estimation', 'Émettre une réserve']) {
      const button = screen.getByRole('button', { name }) as HTMLButtonElement;
      expect(button.disabled).toBe(true);
      expect(button.getAttribute('aria-describedby')).toBe('sb-decision-blocked');
    }
    expect(screen.getByText('Consultez encore 2 documents pour pouvoir décider.')).toBeTruthy();
    expect(screen.getByText(/Requis avant de valider l’estimation ou d’émettre une réserve\./)).toBeTruthy();
    expect(backend.writes()).toEqual([]);
  });

  it('validate the estimation (VALIDATION_ESTIMATION_SB)', async () => {
    const p = projectAt('VALIDATION_ESTIMATION_SB');
    resetStores(sb, [p]);
    consult('p1', sb.id, ['doc-1', 'doc-2']);
    render(<SbDaoView project={p} user={sb} />);
    await confirmAction('Valider l’estimation', 'Valider l’estimation');
    expect(await sent(p, 1)).toMatchSnapshot();
  });

  it('reject the estimation needs a comment; with one it still moves to READY_FOR_PUBLICATION', async () => {
    const p = projectAt('VALIDATION_ESTIMATION_SB');
    resetStores(sb, [p]);
    consult('p1', sb.id, ['doc-1', 'doc-2']); // the decision waits for the required pieces, as the server does
    render(<SbDaoView project={p} user={sb} />);
    await confirmAction('Émettre une réserve', 'Émettre la réserve');
    expect(dialog().getByText('Un commentaire est obligatoire pour cette décision.')).toBeTruthy();
    await userEvent.type(dialog().getByRole('textbox'), 'Estimation trop haute');
    await userEvent.click(dialog().getByRole('button', { name: 'Émettre la réserve' }));
    expect(await sent(p, 1)).toMatchSnapshot();
  });

  // The SB's turn on a market (lib/task-inbox awaitsSbBudget): signed by the holder and the ST, approved by the SM
  const signedBySt = (approvedBySm = true) => {
    const p = projectAt('CONTRACTING');
    p.markets = p.markets!.map((m, i) => ({
      ...m,
      contract: {
        ...m.contract!,
        signedByHolder: i === 0,
        signedByST: i === 0,
        marketApproved: i === 0 && approvedBySm,
      },
    }));
    return p;
  };

  it('a market signed and approved, not yet budget-approved, shows the approval panel', async () => {
    await show(SbDaoView as View, signedBySt(), sb);
    expect(outline()).toMatchSnapshot();
  });

  it('a market signed by ST but not yet approved by the SM: nothing for the SB yet, as the inbox says', async () => {
    await show(SbDaoView as View, signedBySt(false), sb);
    expect(screen.queryByRole('button', { name: 'Approuver' })).toBeNull();
    expect(screen.getByText('Rien à faire pour vous à cette étape')).toBeTruthy();
    expect(screen.getByText(/Plus tard à cette étape : approuver l’engagement budgétaire des marchés\./)).toBeTruthy();
  });

  it('approve a market budget', async () => {
    const p = signedBySt();
    await show(SbDaoView as View, p, sb);
    await confirmAction('Approuver', 'Approuver le marché');
    expect(await sent(p, 1)).toMatchSnapshot();
  });

  it('reject a market budget (needs a comment)', async () => {
    const p = signedBySt();
    await show(SbDaoView as View, p, sb);
    await confirmAction('Rejeter', 'Rejeter le marché', 'Crédits insuffisants');
    expect(await sent(p, 2)).toMatchSnapshot();
  });
});

describe('SOR actions (payment "En examen SOR")', () => {
  const sor = user('SOR');
  const atReview = () =>
    projectAt('LIQUIDATION', { payment: { status: 'En examen SOR', paymentFileUrl: '#' } } as Partial<Project>);

  it('shows the payment file panel', async () => {
    await show(SorDaoView as View, atReview(), sor);
    expect(outline()).toMatchSnapshot();
  });

  it('validate and transmit to TP', async () => {
    const p = atReview();
    await show(SorDaoView as View, p, sor);
    await confirmAction('Valider et transmettre', 'Valider et transmettre');
    expect(await sent(p, 2)).toMatchSnapshot();
  });

  it('reject is disabled without a comment; with one it returns to SM', async () => {
    const p = atReview();
    await show(SorDaoView as View, p, sor);
    expect((screen.getByRole('button', { name: /Rejeter le dossier/ }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(screen.getByRole('textbox'), 'Facture manquante');
    await confirmAction(/Rejeter le dossier/, 'Rejeter le dossier');
    expect(await sent(p, 2)).toMatchSnapshot();
  });
});

describe('TP actions (payment "En examen TP")', () => {
  const tp = user('TP');
  const atReview = () =>
    projectAt('LIQUIDATION', {
      payment: { status: 'En examen TP', paymentFileUrl: '#', paymentOrderUrl: '#' },
    } as Partial<Project>);

  it('shows the payment approval panel', async () => {
    await show(TpDaoView as View, atReview(), tp);
    expect(outline()).toMatchSnapshot();
  });

  it('approve the payment', async () => {
    const p = atReview();
    await show(TpDaoView as View, p, tp);
    await confirmAction('Valider et payer', 'Valider et payer');
    expect(await sent(p, 2)).toMatchSnapshot();
  });

  it('reject the payment with a comment', async () => {
    const p = atReview();
    await show(TpDaoView as View, p, tp);
    await userEvent.type(screen.getByRole('textbox'), 'Montant erroné');
    await confirmAction('Rejeter le dossier', 'Rejeter le dossier');
    expect(await sent(p, 2)).toMatchSnapshot();
  });
});

describe('Admin view', () => {
  it('names the responsible actor per contracting market', async () => {
    const p = projectAt('CONTRACTING');
    p.markets = p.markets!.map((m, i) => ({
      ...m,
      contract: { ...m.contract!, signedByHolder: true, signedByST: i === 0, budgetApproved: false },
    }));
    await show(AdminDaoView as View, p, user('Admin'));
    expect(outline()).toMatchSnapshot();
  });

  it('a CLOSED project', async () => {
    await show(AdminDaoView as View, projectAt('CLOSED'), user('Admin'));
    expect(outline()).toMatchSnapshot();
  });
});
