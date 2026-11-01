/**
 * Characterization of the SM action panels in sm-dao-actions/ (cleanup hotspot #1), with the crawler: for each
 * panel and project state, every enabled button is clicked on a fresh render, its dialog confirmed, and the
 * callback calls, requests and toasts recorded. A second pass pre-fills the panel's own fields (comments).
 *
 * award-actions.tsx is not covered: SmDaoView no longer renders it (knip: unused file, Phase 5 candidate).
 * Snapshots are the current behavior; never update them to make a refactoring pass.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import type { Project, ProjectStage } from '@/lib/types';
import { installFetchStub } from '@/test/characterization/fake-backend';
import { consult, freezeClock, projectAt, resetStores, user } from '@/test/characterization/dao-harness';
import { crawl, mountWith, spyCallbacks, type Calls } from '@/test/characterization/crawl';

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

import { ValidationActions } from '../components/sm-dao-actions/validation-actions';
import { PublicationActions } from '../components/sm-dao-actions/publication-actions';
import { BiddingActions } from '../components/sm-dao-actions/bidding-actions';
import { ContractingActions } from '../components/sm-dao-actions/contracting-actions';
import { ExecutionActions } from '../components/sm-dao-actions/execution-actions';
import { LiquidationActions } from '../components/sm-dao-actions/liquidation-actions';
import { NewAwardActions } from '../components/sm-dao-actions/new-award-actions';

// the crawler re-renders a panel once per button, twice over
vi.setConfig({ testTimeout: 120_000 });

const sm = user('SM');
const noop = () => undefined;

function prepare(project: Project) {
  resetStores(sm, [project]);
  consult('p1', sm.id, ['doc-1', 'doc-2']);
}

beforeEach(() => {
  freezeClock();
  installFetchStub();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function both(mount: (calls: Calls) => HTMLElement, before?: Project) {
  return {
    asRendered: await crawl(mount, { before }),
    withFieldsFilled: await crawl(mount, { prefill: true, before }),
  };
}

describe('ValidationActions', () => {
  it.each([
    ['with a reference', (p: Project) => p],
    [
      'without a reference',
      (p: Project) => {
        p.dao.reference = undefined;
        return p;
      },
    ],
    [
      'after a CE revision request',
      (p: Project) => {
        p.dao.revisions = [
          { userId: 'ce1', from: 'CE', comment: 'Revoir le RC', date: '2026-02-20T10:00:00Z' as never, treated: false },
        ];
        p.history.push({
          id: 'h3',
          timestamp: '2026-02-20T10:00:00Z',
          actionDate: '2026-02-20',
          userId: 'ce1',
          action: 'DAO_REVISION_REQUEST_CE',
          details: 'Revoir le RC',
          stage: 'VALIDATION_SM',
        } as never);
        return p;
      },
    ],
  ])('%s', async (_t, tweak) => {
    const p = tweak(projectAt('VALIDATION_SM'));
    prepare(p);
    expect(
      await both(calls =>
        mountWith(
          <ValidationActions {...spyCallbacks({ project: p, handleSendToCE: noop, handleReturnToST: noop }, calls)} />
        )
      )
    ).toMatchSnapshot();
  });
});

describe('PublicationActions', () => {
  const states: [string, Partial<Project['dao']>][] = [
    ['nothing done yet', { daoSigned: false, commissionTransmission: false, isPublished: false }],
    ['signed', { daoSigned: true, commissionTransmission: false, isPublished: false }],
    ['signed and published', { daoSigned: true, commissionTransmission: false, isPublished: true }],
    ['signed, published, transmitted', { daoSigned: true, commissionTransmission: true, isPublished: true }],
  ];
  it.each(states)('%s', async (_t, dao) => {
    const p = projectAt('READY_FOR_PUBLICATION');
    Object.assign(p.dao, dao);
    prepare(p);
    expect(
      await both(calls =>
        mountWith(
          <PublicationActions
            {...spyCallbacks(
              {
                project: p,
                documents: p.dao.documents,
                onGoToDocuments: noop,
                handleTransmitToCommission: noop,
                handleSignDao: noop,
                handlePublishTender: noop,
              },
              calls
            )}
          />
        )
      )
    ).toMatchSnapshot();
  });

  it('with the DG approval document present', async () => {
    const p = projectAt('READY_FOR_PUBLICATION');
    p.dao.documents.push({
      id: 'doc-dg',
      name: 'Accord DG.pdf',
      url: '#',
      category: 'Accord du DG',
      uploadedBy: 'sm1',
    });
    prepare(p);
    expect(
      await both(calls =>
        mountWith(
          <PublicationActions
            {...spyCallbacks(
              {
                project: p,
                documents: p.dao.documents,
                onGoToDocuments: noop,
                handleTransmitToCommission: noop,
                handleSignDao: noop,
                handlePublishTender: noop,
              },
              calls
            )}
          />
        )
      )
    ).toMatchSnapshot();
  });
});

describe('BiddingActions', () => {
  it('tendering', async () => {
    const p = projectAt('TENDERING');
    prepare(p);
    expect(
      await both(calls =>
        mountWith(<BiddingActions {...spyCallbacks({ project: p, user: sm, handleEndBidding: noop }, calls)} />)
      )
    ).toMatchSnapshot();
  });
});

describe('NewAwardActions (writes through the project store itself)', () => {
  it.each([
    ['no award yet', (p: Project) => p],
    [
      'lot 1 awarded',
      (p: Project) => {
        p.dao.lots[0].awardedBidId = 'bid-1-a';
        return p;
      },
    ],
    [
      'lot 2 has no bids',
      (p: Project) => {
        p.dao.lots[1].bids = [];
        return p;
      },
    ],
  ])('%s', async (_t, tweak) => {
    const p = tweak(projectAt('AWARDING'));
    prepare(p);
    expect(await both(() => mountWith(<NewAwardActions project={p} />), p)).toMatchSnapshot();
  });
});

const CONTRACT_STEPS = [
  'signedByHolder',
  'signedByST',
  'budgetApproved',
  'marketApproved',
  'marketVisa',
  'approvalNotified',
  'prestataireSigned',
  'finalGuaranteeUrl',
] as const;

describe('ContractingActions, market 1 at each contract step (market 2 untouched)', () => {
  it.each(
    CONTRACT_STEPS.map((_, i) => [i === 0 ? 'nothing signed' : `up to ${CONTRACT_STEPS[i - 1]}`, i] as const).concat([
      ['every step done', CONTRACT_STEPS.length],
    ])
  )('%s', async (_t, done) => {
    const p = projectAt('CONTRACTING');
    const c = p.markets![0].contract!;
    CONTRACT_STEPS.forEach((k, i) => {
      (c as unknown as Record<string, unknown>)[k] =
        i < done ? (k === 'finalGuaranteeUrl' ? '#' : true) : k === 'finalGuaranteeUrl' ? undefined : false;
    });
    prepare(p);
    const props = {
      project: p,
      handleHolderSignature: noop,
      handleApproveMarket: noop,
      handleVisaMarket: noop,
      handleNotifyApproval: noop,
      handleConfirmMarketHandover: noop,
      handleConfirmFinalGuarantee: noop,
      handleStartExecution: noop,
      isLoading: false,
    };
    expect(await crawl(calls => mountWith(<ContractingActions {...spyCallbacks(props, calls)} />))).toMatchSnapshot();
  });

  it('a budget rejected by SB', async () => {
    const p = projectAt('CONTRACTING');
    Object.assign(p.markets![0].contract!, {
      signedByHolder: true,
      signedByST: true,
      budgetApproved: false,
      budgetRejectionReason: 'Crédits insuffisants',
    });
    prepare(p);
    const props = {
      project: p,
      handleHolderSignature: noop,
      handleApproveMarket: noop,
      handleVisaMarket: noop,
      handleNotifyApproval: noop,
      handleConfirmMarketHandover: noop,
      handleConfirmFinalGuarantee: noop,
      handleStartExecution: noop,
      isLoading: false,
    };
    expect(await crawl(calls => mountWith(<ContractingActions {...spyCallbacks(props, calls)} />))).toMatchSnapshot();
  });

  it('isLoading disables the actions', async () => {
    const p = projectAt('CONTRACTING');
    prepare(p);
    const props = {
      project: p,
      handleHolderSignature: noop,
      handleApproveMarket: noop,
      handleVisaMarket: noop,
      handleNotifyApproval: noop,
      handleConfirmMarketHandover: noop,
      handleConfirmFinalGuarantee: noop,
      handleStartExecution: noop,
      isLoading: true,
    };
    expect(
      (await crawl(calls => mountWith(<ContractingActions {...spyCallbacks(props, calls)} />))).initial
    ).toMatchSnapshot();
  });
});

describe('ExecutionActions', () => {
  const states: [string, ProjectStage, Project['execution']][] = [
    ['running', 'EXECUTION', { status: 'En cours' }],
    [
      'suspended',
      'EXECUTION',
      { status: 'Suspendu', stopOrder: { requestedBy: 'st1', requestDate: '2026-04-10T08:00:00Z' as never } },
    ],
    [
      'stop requested by ST',
      'EXECUTION',
      {
        status: 'En cours',
        stopOrder: { requestedBy: 'st1', requestDate: '2026-04-10T08:00:00Z' as never, reason: 'Pluie' },
      },
    ],
    [
      'under mise en demeure',
      'EXECUTION',
      { status: 'En mise en demeure', miseEnDemeure: { date: '2026-04-11T08:00:00Z' as never, reason: 'Retard' } },
    ],
    ['reception', 'RECEPTION', { status: 'En attente de réception' }],
  ];
  it.each(states)('%s', async (_t, stage, execution) => {
    const p = projectAt(stage, { execution } as Partial<Project>);
    prepare(p);
    let comments = '';
    expect(
      await both(calls =>
        mountWith(
          <ExecutionActions
            {...spyCallbacks(
              {
                project: p,
                comments,
                setComments: (c: string) => {
                  comments = c;
                },
                handleStopOrder: noop,
                handleResumeOrder: noop,
                handleMiseEnDemeure: noop,
              },
              calls
            )}
          />
        )
      )
    ).toMatchSnapshot();
  });
});

describe('LiquidationActions', () => {
  const states: [string, Project['payment']][] = [
    ['no payment file yet', undefined],
    ['under SOR review', { status: 'En examen SOR', paymentFileUrl: '#' }],
    ['rejected by SOR', { status: 'Rejeté par SOR', sorRemarks: 'Facture manquante' }],
    ['rejected by TP', { status: 'Rejeté par TP', tpRemarks: 'Montant erroné' }],
    ['paid', { status: 'Payé', paymentOrderUrl: '#' }],
  ];
  it.each(states)('%s', async (_t, payment) => {
    const p = projectAt('LIQUIDATION', { payment } as Partial<Project>);
    prepare(p);
    expect(
      await both(calls =>
        mountWith(
          <LiquidationActions
            {...spyCallbacks({ project: p, handleInitiatePayment: noop, handleResubmitToSor: noop }, calls)}
          />
        )
      )
    ).toMatchSnapshot();
  });
});
