import { describe, expect, it } from 'vitest';
import type { Project } from '@/lib/types';
import {
  getAllPendingTasks,
  getTasksForUser,
  isLongWait,
  lastActivity,
  rolesWaitedOn,
  smContractingStep,
} from '@/lib/task-inbox';

const NOW = new Date(2026, 10, 4, 12);

let seq = 0;
function project(overrides: Partial<Project> & { daysAgo?: number } = {}): Project {
  const { daysAgo = 1, ...rest } = overrides;
  seq += 1;
  return {
    id: `p${seq}`,
    name: `Projet ${seq}`,
    initiatorId: 'u1',
    divisionId: 'div1',
    directionId: 'dir1',
    stage: 'ELABORATION',
    dao: { title: `DAO ${seq}`, reference: `AO-${seq}` } as Project['dao'],
    history: [{ userId: 'u1', action: 'DAO_CREATED', timestamp: new Date(NOW.getTime() - daysAgo * 86_400_000) }],
    ...rest,
  };
}

const actions = (tasks: { action: string }[]) => tasks.map(t => t.action);
const user = (role: string, directionId = 'dir1') => ({ role, directionId }) as never;

describe('getTasksForUser', () => {
  it('ST: corrections first, then actions, then drafts', () => {
    const projects = [
      project({ stage: 'ELABORATION' }),
      project({
        stage: 'ELABORATION',
        dao: {
          title: 'Retourné',
          revisions: [{ userId: 'sm', from: 'SM', comment: 'CPS', date: NOW }],
        } as Project['dao'],
      }),
    ];
    expect(actions(getTasksForUser(projects, user('ST'), NOW))).toEqual([
      'Corriger le DAO retourné',
      'Compléter et soumettre le brouillon',
    ]);
  });

  it('ST: no task after contractualisation, where the workflow ends', () => {
    const projects = [
      project({ stage: 'EXECUTION', execution: { status: 'En cours' } as Project['execution'] }),
      project({ stage: 'RECEPTION', execution: { status: 'En attente de réception' } as Project['execution'] }),
      project({
        stage: 'LIQUIDATION',
        execution: { status: 'Terminé', invoice: { url: 'f.pdf', isCertified: false } } as Project['execution'],
      }),
      project({ stage: 'LIQUIDATION', payment: { status: 'Rejeté par TP', correctionsSubmitted: false } }),
    ];
    expect(getTasksForUser(projects, user('ST'), NOW)).toEqual([]);
  });

  it('ST: signs a contracting market that has no technical signature', () => {
    const p = project({
      stage: 'CONTRACTING',
      markets: [{ stage: 'CONTRACTING', lots: [], contract: { content: '' } }],
    });
    expect(actions(getTasksForUser([p], user('ST'), NOW))).toEqual(['Signer le(s) contrat(s) (signature technique)']);
  });

  it('SM: validation, publication with the SB reservation noted, tender, award and contracting', () => {
    const reserved = project({ stage: 'READY_FOR_PUBLICATION' });
    // newest first, as the API sends it: the latest verdict is the reservation, after an earlier validation
    reserved.history.unshift(
      { userId: 'sb', action: 'DAO_ESTIMATION_REJECTED_SB', timestamp: NOW },
      { userId: 'sb', action: 'DAO_ESTIMATION_VALIDATED_SB', timestamp: new Date(NOW.getTime() - 5 * 86_400_000) }
    );
    const projects = [
      project({ stage: 'VALIDATION_SM' }),
      reserved,
      project({ stage: 'TENDERING' }),
      project({ stage: 'AWARDING' }),
      project({
        stage: 'CONTRACTING',
        markets: [{ stage: 'CONTRACTING', lots: [], contract: { content: '', signedByST: true } }],
      }),
      project({ stage: 'VALIDATION_CE' }),
    ];
    const tasks = getTasksForUser(projects, user('SM'), NOW);
    expect(actions(tasks).sort()).toEqual(
      [
        'Attribuer les lots',
        'Clôturer l’appel d’offres et passer à l’attribution',
        'Enregistrer la signature du titulaire',
        'Signer, publier et transmettre l’appel d’offres',
        'Valider le DAO',
      ].sort()
    );
    expect(tasks.find(t => t.stage === 'READY_FOR_PUBLICATION')?.note).toBe('Réserve du SB sur l’estimation');
  });

  it('SM: several markets at different contracting steps make one task that names them', () => {
    const p = project({
      stage: 'CONTRACTING',
      markets: [
        { stage: 'CONTRACTING', lots: [], contract: { content: '', signedByST: true } },
        {
          stage: 'CONTRACTING',
          lots: [],
          contract: { content: '', signedByHolder: true, signedByST: true, marketApproved: false },
        },
      ],
    });
    const [task] = getTasksForUser([p], user('SM'), NOW);
    expect(task.action).toBe('Faire avancer la contractualisation des marchés');
    expect(task.note).toBe('Enregistrer la signature du titulaire · Approuver le marché');
  });

  it('CE and SB', () => {
    const projects = [
      project({ stage: 'VALIDATION_CE' }),
      project({ stage: 'VALIDATION_ESTIMATION_SB' }),
      project({
        stage: 'CONTRACTING',
        markets: [
          {
            stage: 'CONTRACTING',
            lots: [],
            contract: { content: '', signedByHolder: true, signedByST: true, marketApproved: true },
          },
        ],
      }),
    ];
    expect(actions(getTasksForUser(projects, user('CE'), NOW))).toEqual(['Examiner et valider le DAO']);
    expect(actions(getTasksForUser(projects, user('SB'), NOW)).sort()).toEqual(
      ["Approuver l’engagement budgétaire", "Valider l’estimation"].sort()
    );
  });

  it('SOR and TP only see payment files of their own direction', () => {
    const projects = [
      project({ stage: 'LIQUIDATION', payment: { status: 'En examen SOR' } }),
      project({ stage: 'LIQUIDATION', payment: { status: 'En examen SOR' }, directionId: 'other' }),
      project({ stage: 'LIQUIDATION', payment: { status: 'En examen TP' } }),
    ];
    expect(getTasksForUser(projects, user('SOR'), NOW)).toHaveLength(1);
    expect(actions(getTasksForUser(projects, user('TP'), NOW))).toEqual(['Approuver et signer le paiement']);
    expect(getTasksForUser(projects, user('TP', 'other'), NOW)).toHaveLength(0);
  });

  it('ignores closed projects', () => {
    expect(getTasksForUser([project({ stage: 'CLOSED' })], user('ST'), NOW)).toEqual([]);
  });

  it('sorts by the longest wait within a kind and flags long waits', () => {
    const projects = [
      project({ stage: 'VALIDATION_CE', daysAgo: 2 }),
      project({ stage: 'VALIDATION_CE', daysAgo: 10 }),
    ];
    const tasks = getTasksForUser(projects, user('CE'), NOW);
    expect(tasks.map(t => t.waitingDays)).toEqual([10, 2]);
    expect(tasks.map(isLongWait)).toEqual([true, false]);
  });
});

describe('smContractingStep', () => {
  const market = (contract: Record<string, unknown>, awardedAmount = 0) =>
    ({ stage: 'CONTRACTING', lots: [], awardedAmount, contract: { content: '', ...contract } }) as never;
  const done = { signedByHolder: true, signedByST: true, marketApproved: true, budgetApproved: true };

  it('follows the order of the contracting card, and waits while the ST or the SB has to act', () => {
    expect(smContractingStep(market({}))).toBe('Enregistrer la signature du titulaire');
    expect(smContractingStep(market({ signedByHolder: true }))).toBeUndefined();
    expect(smContractingStep(market({ signedByHolder: true, signedByST: true }))).toBe('Approuver le marché');
    expect(smContractingStep(market({ ...done, budgetApproved: false }))).toBeUndefined();
    expect(smContractingStep(market(done))).toBe('Notifier l’approbation au titulaire');
    expect(smContractingStep(market({ ...done, approvalNotified: true }))).toBe(
      'Confirmer la remise du marché au titulaire'
    );
    expect(smContractingStep(market({ ...done, approvalNotified: true, prestataireSigned: true }))).toBe(
      'Confirmer la caution définitive'
    );
    expect(
      smContractingStep(market({ ...done, approvalNotified: true, prestataireSigned: true, finalGuaranteeUrl: 'g' }))
    ).toBe('Notifier l’ordre de service');
  });

  it('asks for the visa from 1,000,000 MAD awarded, from the slim amount or from the lots and their bids', () => {
    expect(smContractingStep(market(done, 1_000_000))).toBe('Viser le marché');
    expect(smContractingStep(market({ ...done, marketVisa: true }, 1_000_000))).toBe(
      'Notifier l’approbation au titulaire'
    );
    const full = {
      stage: 'CONTRACTING',
      lots: [{ id: 'l', awardedBidId: 'b', bids: [{ id: 'b', amount: 1_200_000 }] }],
      contract: { content: '', ...done },
    } as never;
    expect(smContractingStep(full)).toBe('Viser le marché');
  });
});

describe('rolesWaitedOn', () => {
  it('lists each role once, as the rules give them', () => {
    const p = project({
      stage: 'CONTRACTING',
      markets: [
        { stage: 'CONTRACTING', lots: [], contract: { content: '' } },
        {
          stage: 'CONTRACTING',
          lots: [],
          contract: { content: '', signedByHolder: true, signedByST: true, marketApproved: true },
        },
      ],
    });
    expect(rolesWaitedOn(p)).toEqual(['ST', 'SB', 'SM']);
  });
});

describe('getAllPendingTasks', () => {
  it('lists every role’s tasks except drafts', () => {
    const projects = [
      project({ stage: 'ELABORATION' }),
      project({ stage: 'VALIDATION_SM' }),
      project({ stage: 'LIQUIDATION', payment: { status: 'En examen TP' }, directionId: 'other' }),
    ];
    expect(
      getAllPendingTasks(projects, NOW)
        .map(t => t.waitingFor)
        .sort()
    ).toEqual(['SM', 'TP']);
  });
});

describe('lastActivity', () => {
  it('ignores the author saving a draft: it does not restart the waiting clock', () => {
    const p = project({ daysAgo: 10 });
    const before = lastActivity(p)?.getTime();
    p.history.push({ userId: 'u', action: 'DAO_DRAFT_SAVED', timestamp: NOW, actionDate: '2026-11-04' });
    expect(lastActivity(p)?.getTime()).toBe(before);
  });

  it('uses the entered action date when there is one, and copes with no history', () => {
    const p = project();
    p.history.push({ userId: 'u', action: 'X', timestamp: NOW, actionDate: '2026-12-01' });
    expect(lastActivity(p)?.toISOString().slice(0, 10)).toBe('2026-12-01');
    expect(lastActivity({ ...p, history: undefined as never })).toBeUndefined();
  });
});
