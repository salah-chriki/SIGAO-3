/**
 * Characterization of SmDaoView (cleanup hotspot #1): which action panel it shows per stage and with which
 * props, and exactly what each of its ~20 workflow handlers sends when a panel calls it (PATCH diff,
 * notifications, toast), including the guard paths that send nothing. The action panels are stubbed here;
 * sm-actions.characterization.test.tsx pins the panels themselves.
 *
 * Snapshots are the current behavior; never update them to make a refactoring pass.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Project, ProjectStage } from '@/lib/types';
import { backend, installFetchStub } from '@/test/characterization/fake-backend';
import { stubArgs, ACTION_DATE } from '@/test/characterization/stubs';
import {
  ALL_STAGES,
  consult,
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
vi.mock('@/components/shared/history-log', async () =>
  (await import('@/test/characterization/stubs')).stubModule('HistoryLog')
);
vi.mock('@/components/shared/document-checklist', async () =>
  (await import('@/test/characterization/stubs')).stubModule('DocumentChecklist')
);
vi.mock('@/app/dao/[id]/components/sm-dao-actions/validation-actions', async () =>
  (await import('@/test/characterization/stubs')).stubModule('ValidationActions')
);
vi.mock('@/app/dao/[id]/components/sm-dao-actions/publication-actions', async () =>
  (await import('@/test/characterization/stubs')).stubModule('PublicationActions')
);
vi.mock('@/app/dao/[id]/components/sm-dao-actions/bidding-actions', async () =>
  (await import('@/test/characterization/stubs')).stubModule('BiddingActions')
);
vi.mock('@/app/dao/[id]/components/sm-dao-actions/new-award-actions', async () =>
  (await import('@/test/characterization/stubs')).stubModule('NewAwardActions')
);
vi.mock('@/app/dao/[id]/components/sm-dao-actions/contracting-actions', async () =>
  (await import('@/test/characterization/stubs')).stubModule('ContractingActions')
);
vi.mock('@/app/dao/[id]/components/sm-dao-actions/execution-actions', async () =>
  (await import('@/test/characterization/stubs')).stubModule('ExecutionActions')
);
vi.mock('@/app/dao/[id]/components/sm-dao-actions/liquidation-actions', async () =>
  (await import('@/test/characterization/stubs')).stubModule('LiquidationActions')
);

import SmDaoView from '../components/sm-dao-view';

const sm = user('SM');
const OS_EFFECTIVE = new Date('2026-04-20T00:00:00.000');

async function show(project: Project) {
  resetStores(sm, [project]);
  render(<SmDaoView project={project} user={sm} />);
  // action panels are next/dynamic imports: wait for the stub (or the "nothing to do" panel) to replace the skeleton
  await waitFor(() => expect(document.querySelector('[data-stub$="Actions"], #no-action-heading')).not.toBeNull());
  // the decision buttons wait for the reads and reviews, fetched after the first render
  await settle();
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0));
  });
}

function sentSince(before: Project) {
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

describe('SmDaoView: the panel per stage', () => {
  it.each(ALL_STAGES)('at %s', async stage => {
    await show(projectAt(stage as ProjectStage));
    expect(outline()).toMatchSnapshot();
  });

  it('an untreated CE revision shows the corrections alert', async () => {
    const p = projectAt('EXAMEN_SM');
    p.dao.revisions = [
      { userId: 'ce1', from: 'CE', comment: 'Ancien', date: '2026-02-10T10:00:00Z' as never, treated: true },
      { userId: 'ce1', from: 'CE', comment: 'Revoir le RC', date: '2026-02-20T10:00:00Z' as never, treated: false },
    ];
    await show(p);
    expect(outline()).toMatchSnapshot();
  });

  it('the other tabs', async () => {
    await show(projectAt('CONTRACTING'));
    const seen: Record<string, string> = {};
    for (const tab of screen.getAllByRole('tab').map(t => t.textContent!)) {
      await userEvent.click(screen.getByRole('tab', { name: tab }));
      seen[tab] = outline(document.querySelector('[role="tabpanel"][data-state="active"]') as HTMLElement);
    }
    expect(seen).toMatchSnapshot();
  });

  it('onGoToDocuments switches to the details tab', async () => {
    await show(projectAt('READY_FOR_PUBLICATION'));
    await userEvent.click(screen.getByRole('button', { name: 'PublicationActions.onGoToDocuments' }));
    expect(screen.getByRole('tab', { selected: true }).textContent).toMatchSnapshot();
  });
});

type Case = [
  title: string,
  stage: ProjectStage,
  button: string,
  args: unknown[],
  tweak?: (p: Project) => void,
  consultDocs?: boolean,
];

const noReference = (p: Project) => {
  p.dao.reference = undefined;
};
const withExecution = (p: Project) => {
  p.execution = { status: 'En cours' };
};
const noExecution = (p: Project) => {
  p.execution = undefined;
};
const stoppedBefore = (p: Project) => {
  p.execution = { status: 'Suspendu', stopOrder: { requestedBy: 'st1', requestDate: '2026-04-10T08:00:00Z' as never } };
};
const marketWithoutRef = (p: Project) => {
  p.markets![0].reference = undefined;
};
const paymentRejected = (p: Project) => {
  p.payment = { status: 'Rejeté par SOR', sorRemarks: 'Facture', tpRemarks: 'x', correctionsSubmitted: true };
};

const CASES: Case[] = [
  [
    'send to CE (reference already set)',
    'EXAMEN_SM',
    'ValidationActions.handleSendToCE',
    [ACTION_DATE],
    undefined,
    true,
  ],
  [
    'send to CE with a typed reference when the DAO has none',
    'EXAMEN_SM',
    'ValidationActions.handleSendToCE',
    [ACTION_DATE, '  07/2026 '],
    noReference,
    true,
  ],
  [
    'send to CE without any reference: refused',
    'EXAMEN_SM',
    'ValidationActions.handleSendToCE',
    [ACTION_DATE, '  '],
    noReference,
    true,
  ],
  [
    'send to CE before consulting the documents: blocked',
    'EXAMEN_SM',
    'ValidationActions.handleSendToCE',
    [ACTION_DATE],
    undefined,
    false,
  ],
  [
    'send to CE marks the latest untreated revision treated',
    'EXAMEN_SM',
    'ValidationActions.handleSendToCE',
    [ACTION_DATE],
    p => {
      p.dao.revisions = [
        { userId: 'ce1', from: 'CE', comment: 'old', date: '2026-02-10T10:00:00Z' as never, treated: false },
        { userId: 'ce1', from: 'CE', comment: 'new', date: '2026-02-20T10:00:00Z' as never, treated: false },
      ];
    },
    true,
  ],
  [
    'send to CE after its remarks, with a reply to them',
    'EXAMEN_SM',
    'ValidationActions.handleSendToCE',
    [ACTION_DATE, undefined, 'Article 12 revu'],
    p => {
      p.dao.revisions = [
        { userId: 'ce1', from: 'CE', comment: 'Article 12', date: '2026-02-20T10:00:00Z' as never, treated: false },
      ];
    },
    true,
  ],
  [
    'return to ST with comments',
    'EXAMEN_SM',
    'ValidationActions.handleReturnToST',
    [ACTION_DATE, 'Compléter le CPS'],
    undefined,
    true,
  ],
  [
    'return to ST without comments: refused',
    'EXAMEN_SM',
    'ValidationActions.handleReturnToST',
    [ACTION_DATE, ''],
    undefined,
    true,
  ],
  [
    'return to ST before consulting: blocked',
    'EXAMEN_SM',
    'ValidationActions.handleReturnToST',
    [ACTION_DATE, 'x'],
    undefined,
    false,
  ],
  ['transmit to commission', 'READY_FOR_PUBLICATION', 'PublicationActions.handleTransmitToCommission', [ACTION_DATE]],
  ['sign the DAO', 'READY_FOR_PUBLICATION', 'PublicationActions.handleSignDao', [ACTION_DATE]],
  ['publish the tender', 'READY_FOR_PUBLICATION', 'PublicationActions.handlePublishTender', [ACTION_DATE]],
  ['end bidding', 'TENDERING', 'BiddingActions.handleEndBidding', [ACTION_DATE]],
  [
    'holder signature (market has a reference)',
    'CONTRACTING',
    'ContractingActions.handleHolderSignature',
    [ACTION_DATE, 'm-1'],
  ],
  [
    'holder signature with a typed reference',
    'CONTRACTING',
    'ContractingActions.handleHolderSignature',
    [ACTION_DATE, 'm-1', ' M-099/2026 '],
    marketWithoutRef,
  ],
  [
    'holder signature without any reference: refused',
    'CONTRACTING',
    'ContractingActions.handleHolderSignature',
    [ACTION_DATE, 'm-1', ''],
    marketWithoutRef,
  ],
  [
    'holder signature looked up by reference (B11: this did nothing)',
    'CONTRACTING',
    'ContractingActions.handleHolderSignature',
    [ACTION_DATE, 'M-001/2026'],
  ],
  ['approve market', 'CONTRACTING', 'ContractingActions.handleApproveMarket', [ACTION_DATE, 'm-2']],
  [
    'approve market looked up by reference',
    'CONTRACTING',
    'ContractingActions.handleApproveMarket',
    [ACTION_DATE, 'M-002/2026'],
  ],
  [
    'approve an unknown market: nothing',
    'CONTRACTING',
    'ContractingActions.handleApproveMarket',
    [ACTION_DATE, 'nope'],
  ],
  [
    'approve a market without a contract: PATCH without change',
    'CONTRACTING',
    'ContractingActions.handleApproveMarket',
    [ACTION_DATE, 'm-1'],
    p => {
      p.markets![0].contract = undefined;
    },
  ],
  ['visa market', 'CONTRACTING', 'ContractingActions.handleVisaMarket', [ACTION_DATE, 'm-1']],
  ['notify approval', 'CONTRACTING', 'ContractingActions.handleNotifyApproval', [ACTION_DATE, 'm-1']],
  ['confirm market handover', 'CONTRACTING', 'ContractingActions.handleConfirmMarketHandover', [ACTION_DATE, 'm-1']],
  ['confirm final guarantee', 'CONTRACTING', 'ContractingActions.handleConfirmFinalGuarantee', [ACTION_DATE, 'm-1']],
  ['start execution', 'CONTRACTING', 'ContractingActions.handleStartExecution', [ACTION_DATE, OS_EFFECTIVE, 'm-2']],
  ...(
    [
      'handleVisaMarket',
      'handleNotifyApproval',
      'handleConfirmMarketHandover',
      'handleConfirmFinalGuarantee',
      'handleStartExecution',
    ] as const
  ).flatMap(h => {
    const args = (market: string) =>
      h === 'handleStartExecution' ? [ACTION_DATE, OS_EFFECTIVE, market] : [ACTION_DATE, market];
    return [
      [`${h} looked up by reference`, 'CONTRACTING', `ContractingActions.${h}`, args('M-002/2026')],
      [`${h} on an unknown market: nothing`, 'CONTRACTING', `ContractingActions.${h}`, args('nope')],
      [
        `${h} on a market without a contract`,
        'CONTRACTING',
        `ContractingActions.${h}`,
        args('m-1'),
        (p: Project) => {
          p.markets![0].contract = undefined;
        },
      ],
    ] as Case[];
  }),
  [
    'stop order (first one)',
    'EXECUTION',
    'ExecutionActions.handleStopOrder',
    ['Intempéries', ACTION_DATE],
    withExecution,
  ],
  [
    'stop order (a stop was requested before)',
    'EXECUTION',
    'ExecutionActions.handleStopOrder',
    ['Intempéries', ACTION_DATE],
    stoppedBefore,
  ],
  [
    'stop order without an execution: refused',
    'EXECUTION',
    'ExecutionActions.handleStopOrder',
    ['x', ACTION_DATE],
    noExecution,
  ],
  ['resume order', 'EXECUTION', 'ExecutionActions.handleResumeOrder', [ACTION_DATE], stoppedBefore],
  [
    'resume order without an execution: refused',
    'EXECUTION',
    'ExecutionActions.handleResumeOrder',
    [ACTION_DATE],
    noExecution,
  ],
  ['mise en demeure', 'EXECUTION', 'ExecutionActions.handleMiseEnDemeure', ['Retard', ACTION_DATE], withExecution],
  [
    'mise en demeure without an execution: refused',
    'EXECUTION',
    'ExecutionActions.handleMiseEnDemeure',
    ['Retard', ACTION_DATE],
    noExecution,
  ],
  ['initiate payment', 'LIQUIDATION', 'LiquidationActions.handleInitiatePayment', [ACTION_DATE]],
  ['resubmit to SOR', 'LIQUIDATION', 'LiquidationActions.handleResubmitToSor', [ACTION_DATE], paymentRejected],
];

describe('SmDaoView: documents and permissions', () => {
  it('without the AccessAOHistory permission there is no history tab', async () => {
    const p = projectAt('TENDERING');
    resetStores(user('SM', { permissions: [] }), [p]);
    render(<SmDaoView project={p} user={user('SM', { permissions: [] })} />);
    await waitFor(() => expect(document.querySelector('[data-stub$="Actions"]')).not.toBeNull());
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toMatchSnapshot();
  });

  it('a project without documents: they are fetched, passed to the checklist and used by the gate', async () => {
    const p = projectAt('EXAMEN_SM');
    p.dao.documents = [];
    resetStores(sm, [p]);
    backend.responses['/api/documents/dao/p1'] = [
      { id: 'doc-9', name: 'CPS.pdf', url: '#', category: 'CPS', uploadedBy: 'st1' },
    ];
    render(<SmDaoView project={p} user={sm} />);
    await userEvent.click(await screen.findByRole('button', { name: 'ValidationActions.handleSendToCE' }));
    await settle();
    const fetched = backend.calls.filter(c => c.via === 'fetch').map(c => `${c.method} ${c.path}`);
    await userEvent.click(screen.getByRole('tab', { name: 'Dossier' }));
    expect({
      fetched,
      sent: sentSince(p),
      toasts: toasts(),
      details: outline(document.querySelector('[role="tabpanel"][data-state="active"]') as HTMLElement),
    }).toMatchSnapshot();
  });

  it('a project without documents and a failing documents request: the gate refuses (B22: it used to pass)', async () => {
    const p = projectAt('EXAMEN_SM');
    p.dao.documents = [];
    resetStores(sm, [p]);
    backend.fail.add('/api/documents/dao/p1');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<SmDaoView project={p} user={sm} />);
    await userEvent.click(await screen.findByRole('button', { name: 'ValidationActions.handleSendToCE' }));
    await settle();
    expect({ sent: sentSince(p), toasts: toasts() }).toMatchSnapshot();
  });
});

describe('SmDaoView: what each handler sends', () => {
  it.each(CASES)('%s', async (_title, stage, button, args, tweak, consultDocs) => {
    const p = projectAt(stage);
    tweak?.(p);
    stubArgs[button] = args;
    resetStores(sm, [p]);
    stubArgs[button] = args; // resetStores clears stubArgs
    if (consultDocs) consult('p1', sm.id, ['doc-1', 'doc-2']);
    render(<SmDaoView project={p} user={sm} />);
    await userEvent.click(await screen.findByRole('button', { name: button }));
    await settle();
    expect({ sent: sentSince(p), toasts: toasts() }).toMatchSnapshot();
  });
});
