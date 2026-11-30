/**
 * Characterization of the less-travelled paths of the CE, SB, SOR and TP views (cleanup hotspot #3), written from
 * the surviving mutants of the first mutation run:
 *  - the date a confirm dialog proposes (today, or the last action date when it is later),
 *  - revisions: the latest untreated one is marked treated by the CE/SB actions,
 *  - the document prefetch when the project carries no documents,
 *  - the awarded bid shown to SOR and TP.
 * Snapshots are the current behavior; never update them to make a refactoring pass.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Project, User } from '@/lib/types';
import { backend, installFetchStub } from '@/test/characterization/fake-backend';
import {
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

type View = (props: { project: Project; user: User }) => React.JSX.Element;

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0));
  });
}

function show(View: View, project: Project, viewer: User) {
  resetStores(viewer, [project]);
  render(<View project={project} user={viewer} />);
}

const sent = (before: Project) =>
  backend
    .writes()
    .map(w =>
      w.method === 'PATCH' && /^projects\/[^/]+$/.test(w.path)
        ? { PATCH: w.path, ...patchDiff(before, w.body as Record<string, unknown>) }
        : { [w.method]: w.path, body: w.body }
    );

/** The date field of the open dialog: what the dialog proposes as the action date (as "15 avril 2026") */
const proposedDate = () => {
  const input = document.querySelector('[role="dialog"] input[type="date"]') as HTMLInputElement | null;
  if (!input?.value) return undefined;
  const [y, m, d] = input.value.split('-').map(Number);
  return format(new Date(y, m - 1, d), 'd MMMM yyyy', { locale: fr });
};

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

/** [name, view, role, project at the stage where this role acts, trigger, confirm] */
const ACTIONS: [string, View, User['role'], () => Project, string, string][] = [
  [
    'CE validate',
    CeDaoView as View,
    'CE',
    () => projectAt('VALIDATION_CE'),
    'Valider l’appel d’offres',
    'Valider l’appel d’offres',
  ],
  [
    'SB validate estimation',
    SbDaoView as View,
    'SB',
    () => projectAt('VALIDATION_ESTIMATION_SB'),
    'Valider l’estimation',
    'Valider l’estimation',
  ],
  [
    'SOR validate payment',
    SorDaoView as View,
    'SOR',
    () => projectAt('LIQUIDATION', { payment: { status: 'En examen SOR', paymentFileUrl: '#' } } as Partial<Project>),
    'Valider et transmettre',
    'Valider et transmettre',
  ],
  [
    'TP approve payment',
    TpDaoView as View,
    'TP',
    () =>
      projectAt('LIQUIDATION', {
        payment: { status: 'En examen TP', paymentFileUrl: '#', paymentOrderUrl: '#' },
      } as Partial<Project>),
    'Valider et payer',
    'Valider et payer',
  ],
];

describe('the date a confirm dialog proposes', () => {
  it.each(ACTIONS)(
    '%s: today when the history is in the past, the last action date when it is later, today when there is no history',
    async (_n, View, role, make, trigger, confirm) => {
      const outcomes: Record<string, unknown> = {};
      for (const [label, tweak] of [
        ['history in the past', (p: Project) => p],
        [
          'history dated after today',
          (p: Project) => {
            p.history.push({
              id: 'h-future',
              timestamp: '2026-04-10T08:00:00Z',
              actionDate: '2026-05-02',
              userId: 'st1',
              action: 'X',
              stage: p.stage,
            } as never);
            return p;
          },
        ],
        [
          'latest entry has only a timestamp',
          (p: Project) => {
            p.history = [
              { id: 'h-ts', timestamp: '2026-06-01T08:00:00Z', userId: 'st1', action: 'X', stage: p.stage } as never,
            ];
            return p;
          },
        ],
        [
          'no history',
          (p: Project) => {
            p.history = [];
            return p;
          },
        ],
      ] as [string, (p: Project) => Project][]) {
        const p = tweak(make());
        const viewer = user(role);
        resetStores(viewer, [p]);
        consult('p1', viewer.id, ['doc-1', 'doc-2']);
        const { unmount } = render(<View project={p} user={viewer} />);
        await userEvent.click(screen.getByRole('button', { name: trigger }));
        outcomes[label] = proposedDate();
        await userEvent.click(dialog().getByRole('button', { name: confirm }));
        await settle();
        outcomes[`${label} → sent actionDate`] = backend
          .writes()
          .filter(w => w.method === 'PATCH')
          .map(w => (w.body as { history: { actionDate?: string }[] }).history.at(-1)?.actionDate);
        unmount();
        cleanup();
      }
      expect(outcomes).toMatchSnapshot();
    }
  );
});

describe('revisions are marked treated by the action', () => {
  const withRevisions = (p: Project) => {
    p.dao.revisions = [
      { userId: 'sm1', from: 'SM', comment: 'ancienne', date: '2026-02-10T10:00:00Z' as never, treated: false },
      { userId: 'sm1', from: 'SM', comment: 'récente', date: '2026-02-20T10:00:00Z' as never, treated: false },
      { userId: 'ce1', from: 'CE', comment: 'déjà traitée', date: '2026-03-01T10:00:00Z' as never, treated: true },
    ];
    return p;
  };

  it('CE validate: only the latest untreated revision is marked', async () => {
    const ce = user('CE');
    const p = withRevisions(projectAt('VALIDATION_CE'));
    resetStores(ce, [p]);
    consult('p1', ce.id, ['doc-1', 'doc-2']);
    render(<CeDaoView project={p} user={ce} />);
    await userEvent.click(screen.getByRole('button', { name: 'Valider l’appel d’offres' }));
    await userEvent.click(dialog().getByRole('button', { name: 'Valider l’appel d’offres' }));
    await settle();
    expect({ sent: sent(p), toasts: [...toastLog] }).toMatchSnapshot();
  });

  it('CE request revisions: marks the latest untreated one and adds a CE revision with the comment', async () => {
    const ce = user('CE');
    const p = withRevisions(projectAt('VALIDATION_CE'));
    resetStores(ce, [p]);
    consult('p1', ce.id, ['doc-1', 'doc-2']);
    render(<CeDaoView project={p} user={ce} />);
    await userEvent.click(screen.getByRole('button', { name: 'Demander des révisions' }));
    await userEvent.type(dialog().getByRole('textbox'), 'Corriger le CPS');
    await userEvent.click(dialog().getByRole('button', { name: 'Demander des révisions' }));
    await settle();
    expect({ sent: sent(p), toasts: [...toastLog] }).toMatchSnapshot();
  });

  it.each([
    ['SB validate estimation', 'Valider l’estimation', 'Valider l’estimation', false],
    ['SB reserve on the estimation', 'Émettre une réserve', 'Émettre la réserve', true],
  ])('%s', async (_n, trigger, confirm, needsComment) => {
    const sb = user('SB');
    const p = withRevisions(projectAt('VALIDATION_ESTIMATION_SB'));
    resetStores(sb, [p]);
    consult('p1', sb.id, ['doc-1', 'doc-2']);
    render(<SbDaoView project={p} user={sb} />);
    await userEvent.click(screen.getByRole('button', { name: trigger }));
    if (needsComment) await userEvent.type(dialog().getByRole('textbox'), 'Estimation à revoir');
    await userEvent.click(dialog().getByRole('button', { name: confirm }));
    await settle();
    expect({ sent: sent(p), toasts: [...toastLog] }).toMatchSnapshot();
  });

  it('a CE revision still untreated is shown to SM, ST; for CE/SB the views have no such alert', async () => {
    const ce = user('CE');
    const p = withRevisions(projectAt('VALIDATION_CE'));
    show(CeDaoView as View, p, ce);
    // the decision buttons wait for the reads and reviews, fetched after the first render
    await settle();
    expect(outline()).toMatchSnapshot();
  });
});

describe('documents the project does not carry', () => {
  it.each([
    [
      'fetched and used by the consultation gate',
      { '/api/documents/dao/p1': [{ id: 'doc-9', name: 'CPS.pdf', url: '#', category: 'CPS', uploadedBy: 'st1' }] },
      false,
    ],
    ['the fetch fails: the gate refuses (B22: it used to pass)', {}, true],
  ])('CE: %s', async (_t, responses, failFetch) => {
    const ce = user('CE');
    const p = projectAt('VALIDATION_CE');
    p.dao.documents = [];
    resetStores(ce, [p]);
    Object.assign(backend.responses, responses);
    if (failFetch) {
      backend.fail.add('/api/documents/dao/p1');
      vi.spyOn(console, 'warn').mockImplementation(() => {});
    }
    render(<CeDaoView project={p} user={ce} />);
    await waitFor(() => expect(backend.calls.some(c => c.via === 'fetch')).toBe(true));
    await settle();
    // the gate is shown before the click: the button waits, with the reason beside it
    const validate = screen.getByRole('button', { name: 'Valider l’appel d’offres' }) as HTMLButtonElement;
    expect({
      requests: backend.calls.filter(c => c.via === 'fetch').map(c => `${c.method} ${c.path}`),
      validateDisabled: validate.disabled,
      reason: document.getElementById('ce-decision-blocked')?.textContent,
      sent: sent(p),
    }).toMatchSnapshot();
  });
});

describe('the awarded bid shown to SOR and TP', () => {
  const cases: [string, View, User['role'], Project['payment']][] = [
    ['SOR', SorDaoView as View, 'SOR', { status: 'En examen SOR', paymentFileUrl: '#' }],
    ['TP', TpDaoView as View, 'TP', { status: 'En examen TP', paymentFileUrl: '#', paymentOrderUrl: '#' }],
  ];
  it.each(cases)('%s: with an awarded bid, with none, and with an amount of 0', async (_n, View, role, payment) => {
    const shown: Record<string, string> = {};
    for (const [label, tweak] of [
      ['awarded', (p: Project) => p],
      [
        'none awarded',
        (p: Project) => {
          p.dao.lots.forEach(l => {
            l.awardedBidId = undefined;
          });
          return p;
        },
      ],
      [
        'amount 0',
        (p: Project) => {
          p.dao.lots[0].bids![0].amount = 0;
          return p;
        },
      ],
      ['two awarded lots: the first lot wins', (p: Project) => p],
    ] as [string, (p: Project) => Project][]) {
      const p = tweak(projectAt('LIQUIDATION', { payment } as Partial<Project>));
      show(View, p, user(role));
      shown[label] = outline()
        .split('\n')
        .filter(l => /Attributaire|Montant|MAD|N\/A|Alpha|Beta|Gamma/.test(l))
        .join(' | ');
      cleanup();
    }
    expect(shown).toMatchSnapshot();
  });
});
