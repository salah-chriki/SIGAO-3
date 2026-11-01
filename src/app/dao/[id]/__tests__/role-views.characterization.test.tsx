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

type View = (props: { project: Project; user: User }) => JSX.Element;
const VIEWS: [string, View, User['role']][] = [
  ['CE', CeDaoView as View, 'CE'],
  ['SB', SbDaoView as View, 'SB'],
  ['SOR', SorDaoView as View, 'SOR'],
  ['TP', TpDaoView as View, 'TP'],
  ['Admin', AdminDaoView as View, 'Admin'],
];

function show(View: View, project: Project, viewer: User) {
  resetStores(viewer, [project]);
  return render(<View project={project} user={viewer} />);
}

/** Open a confirm-with-date dialog by its trigger and confirm it */
async function confirmAction(trigger: string | RegExp, confirm: string | RegExp) {
  await userEvent.click(screen.getByRole('button', { name: trigger }));
  await userEvent.click(dialog().getByRole('button', { name: confirm }));
}

/** Everything the action sent: PATCH diffs against `before`, and the other writes as-is */
async function sent(before: Project, expectedWrites: number) {
  await waitFor(() => expect(backend.writes().length).toBeGreaterThanOrEqual(expectedWrites));
  // let trailing awaits (notifications, toasts) settle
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
  freezeClock();
  installFetchStub();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe.each(VIEWS)('%s view', (name, View, role) => {
  it.each(ALL_STAGES)('Actions tab at %s', stage => {
    show(View, projectAt(stage as ProjectStage), user(role));
    expect(outline()).toMatchSnapshot();
  });

  it('the other tabs, and what they hand to the shared components', async () => {
    show(View, projectAt('CONTRACTING'), user(role));
    const tabs = screen.getAllByRole('tab').map(t => t.textContent);
    const seen: Record<string, string> = {};
    for (const tab of tabs) {
      await userEvent.click(screen.getByRole('tab', { name: tab! }));
      seen[tab!] = outline(document.querySelector('[role="tabpanel"][data-state="active"]') as HTMLElement);
    }
    expect(seen).toMatchSnapshot();
  });

  it('without the AccessAOHistory permission there is no history tab (Admin always has it)', () => {
    show(View, projectAt('TENDERING'), user(role, { permissions: [] }));
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toMatchSnapshot();
  });

  it(`is not affected by the viewer's role field (${name} view rendered for an ST user)`, () => {
    show(View, projectAt('VALIDATION_CE'), user('ST', { permissions: [] }));
    expect(outline()).toMatchSnapshot();
  });
});

describe('CE actions (VALIDATION_CE)', () => {
  const ce = user('CE');

  it('validate is blocked until every document is consulted, and sends nothing', async () => {
    const p = projectAt('VALIDATION_CE');
    show(CeDaoView as View, p, ce);
    await confirmAction("Valider l'Appel d'Offres", 'Confirmer');
    await act(async () => {
      await new Promise(r => setTimeout(r, 0));
    });
    expect(backend.writes()).toEqual([]);
    expect(toasts()).toMatchSnapshot();
  });

  it('validate, after consulting the documents', async () => {
    const p = projectAt('VALIDATION_CE');
    resetStores(ce, [p]);
    consult('p1', ce.id, ['doc-1', 'doc-2']);
    render(<CeDaoView project={p} user={ce} />);
    await confirmAction("Valider l'Appel d'Offres", 'Confirmer');
    expect(await sent(p, 2)).toMatchSnapshot();
    expect(toasts()).toMatchSnapshot();
  });

  it('request revisions needs a comment; with one, it sends the project back to SM', async () => {
    const p = projectAt('VALIDATION_CE');
    resetStores(ce, [p]);
    consult('p1', ce.id, ['doc-1', 'doc-2']);
    render(<CeDaoView project={p} user={ce} />);
    expect((screen.getByRole('button', { name: 'Demander des Révisions' }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(screen.getByRole('textbox'), 'Revoir le CPS');
    await confirmAction('Demander des Révisions', 'Confirmer');
    expect(await sent(p, 2)).toMatchSnapshot();
  });
});

describe('SB actions', () => {
  const sb = user('SB');

  it('validate the estimation (VALIDATION_ESTIMATION_SB)', async () => {
    const p = projectAt('VALIDATION_ESTIMATION_SB');
    resetStores(sb, [p]);
    consult('p1', sb.id, ['doc-1', 'doc-2']);
    render(<SbDaoView project={p} user={sb} />);
    await confirmAction("Valider l'Estimation", 'Confirmer');
    expect(await sent(p, 2)).toMatchSnapshot();
  });

  it('reject the estimation needs a comment; with one it still moves to READY_FOR_PUBLICATION', async () => {
    const p = projectAt('VALIDATION_ESTIMATION_SB');
    resetStores(sb, [p]);
    render(<SbDaoView project={p} user={sb} />);
    expect((screen.getByRole('button', { name: 'Émettre une Réserve' }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(screen.getByRole('textbox'), 'Estimation trop haute');
    await confirmAction('Émettre une Réserve', 'Confirmer la Réserve');
    expect(await sent(p, 2)).toMatchSnapshot();
  });

  const signedBySt = () => {
    const p = projectAt('CONTRACTING');
    p.markets = p.markets!.map((m, i) => ({ ...m, contract: { ...m.contract!, signedByST: i === 0 } }));
    return p;
  };

  it('a market signed by ST and not yet budget-approved shows the approval panel', () => {
    show(SbDaoView as View, signedBySt(), sb);
    expect(outline()).toMatchSnapshot();
  });

  it('approve a market budget', async () => {
    const p = signedBySt();
    show(SbDaoView as View, p, sb);
    await confirmAction('Approuver', 'Confirmer');
    expect(await sent(p, 2)).toMatchSnapshot();
  });

  it('reject a market budget (needs a comment)', async () => {
    const p = signedBySt();
    show(SbDaoView as View, p, sb);
    expect((screen.getByRole('button', { name: 'Rejeter' }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(screen.getByRole('textbox'), 'Crédits insuffisants');
    await confirmAction('Rejeter', 'Confirmer le Rejet');
    expect(await sent(p, 2)).toMatchSnapshot();
  });
});

describe('SOR actions (payment "En examen SOR")', () => {
  const sor = user('SOR');
  const atReview = () =>
    projectAt('LIQUIDATION', { payment: { status: 'En examen SOR', paymentFileUrl: '#' } } as Partial<Project>);

  it('shows the payment file panel', () => {
    show(SorDaoView as View, atReview(), sor);
    expect(outline()).toMatchSnapshot();
  });

  it('validate and transmit to TP', async () => {
    const p = atReview();
    show(SorDaoView as View, p, sor);
    await confirmAction('Valider et Transmettre', 'Valider et Transmettre');
    expect(await sent(p, 2)).toMatchSnapshot();
  });

  it('reject is disabled without a comment; with one it returns to SM', async () => {
    const p = atReview();
    show(SorDaoView as View, p, sor);
    expect((screen.getByRole('button', { name: /Rejeter le Dossier/ }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(screen.getByRole('textbox'), 'Facture manquante');
    await confirmAction(/Rejeter le Dossier/, 'Confirmer le Rejet');
    expect(await sent(p, 2)).toMatchSnapshot();
  });
});

describe('TP actions (payment "En examen TP")', () => {
  const tp = user('TP');
  const atReview = () =>
    projectAt('LIQUIDATION', {
      payment: { status: 'En examen TP', paymentFileUrl: '#', paymentOrderUrl: '#' },
    } as Partial<Project>);

  it('shows the payment approval panel', () => {
    show(TpDaoView as View, atReview(), tp);
    expect(outline()).toMatchSnapshot();
  });

  it('approve the payment', async () => {
    const p = atReview();
    show(TpDaoView as View, p, tp);
    await confirmAction('Valider et Signer', 'Valider et Payer');
    expect(await sent(p, 2)).toMatchSnapshot();
  });

  it('reject the payment with a comment', async () => {
    const p = atReview();
    show(TpDaoView as View, p, tp);
    await userEvent.type(screen.getByRole('textbox'), 'Montant erroné');
    await confirmAction('Rejeter le Dossier', 'Confirmer le Rejet');
    expect(await sent(p, 2)).toMatchSnapshot();
  });
});

describe('Admin view', () => {
  it('names the responsible actor per contracting market', () => {
    const p = projectAt('CONTRACTING');
    p.markets = p.markets!.map((m, i) => ({
      ...m,
      contract: { ...m.contract!, signedByHolder: true, signedByST: i === 0, budgetApproved: false },
    }));
    show(AdminDaoView as View, p, user('Admin'));
    expect(outline()).toMatchSnapshot();
  });

  it('a CLOSED project', () => {
    show(AdminDaoView as View, projectAt('CLOSED'), user('Admin'));
    expect(outline()).toMatchSnapshot();
  });
});
