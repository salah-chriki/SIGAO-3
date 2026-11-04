import { describe, expect, it } from 'vitest';
import type { Project } from '@/lib/types';
import { getAllPendingTasks, getTasksForUser, isLongWait, lastActivity } from '@/lib/task-inbox';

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
      project({ stage: 'EXECUTION', execution: { status: 'En cours' } as Project['execution'] }),
    ];
    expect(actions(getTasksForUser(projects, user('ST'), NOW))).toEqual([
      'Corriger le DAO retourné',
      'Demander la réception des prestations',
      'Compléter et soumettre le brouillon',
    ]);
  });

  it('ST: reception, invoice, payment corrections and final reception', () => {
    const projects = [
      project({ stage: 'RECEPTION', execution: { status: 'En attente de réception' } as Project['execution'] }),
      project({
        stage: 'RECEPTION',
        execution: {
          status: 'En attente de réception',
          receptionCommission: { members: [], date: NOW },
        } as Project['execution'],
      }),
      project({
        stage: 'LIQUIDATION',
        execution: { status: 'Terminé', invoice: { url: 'f.pdf', isCertified: false } } as Project['execution'],
      }),
      project({
        stage: 'LIQUIDATION',
        payment: { status: 'Rejeté par TP', correctionsSubmitted: false, tpRemarks: 'RIB illisible' },
      }),
      project({
        stage: 'LIQUIDATION',
        payment: { status: 'Payé' },
        execution: { status: 'Terminé' } as Project['execution'],
      }),
    ];
    const tasks = getTasksForUser(projects, user('ST'), NOW);
    expect(actions(tasks).sort()).toEqual(
      [
        'Certifier la facture',
        'Corriger le dossier de paiement',
        'Désigner la commission de réception',
        'Prononcer la réception définitive',
        'Valider la réception provisoire',
      ].sort()
    );
    expect(tasks.find(t => t.action === 'Corriger le dossier de paiement')?.note).toBe('RIB illisible');
  });

  it('ST: signs a contracting market that has no technical signature', () => {
    const p = project({
      stage: 'CONTRACTING',
      markets: [{ stage: 'CONTRACTING', lots: [], contract: { content: '' } }],
    });
    expect(actions(getTasksForUser([p], user('ST'), NOW))).toEqual(['Signer le(s) contrat(s) (signature technique)']);
  });

  it('SM: validation, publication with the SB reservation noted, payment file', () => {
    const reserved = project({ stage: 'READY_FOR_PUBLICATION' });
    reserved.history.push({ userId: 'sb', action: 'DAO_ESTIMATION_REJECTED_SB', timestamp: NOW });
    const projects = [
      project({ stage: 'VALIDATION_SM' }),
      reserved,
      project({
        stage: 'LIQUIDATION',
        payment: { status: 'À traiter' },
        execution: { status: 'Terminé', invoice: { url: 'f', isCertified: true } } as Project['execution'],
      }),
      project({ stage: 'VALIDATION_CE' }),
    ];
    const tasks = getTasksForUser(projects, user('SM'), NOW);
    expect(actions(tasks).sort()).toEqual(
      ['Initier le dossier de paiement', "Transmettre, signer et publier l'appel d'offres", 'Valider le DAO'].sort()
    );
    expect(tasks.find(t => t.stage === 'READY_FOR_PUBLICATION')?.note).toBe("Réserve du SB sur l'estimation");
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
      ["Approuver l'engagement budgétaire", "Valider l'estimation"].sort()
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
  it('uses the entered action date when there is one, and copes with no history', () => {
    const p = project();
    p.history.push({ userId: 'u', action: 'X', timestamp: NOW, actionDate: '2026-12-01' });
    expect(lastActivity(p)?.toISOString().slice(0, 10)).toBe('2026-12-01');
    expect(lastActivity({ ...p, history: undefined as never })).toBeUndefined();
  });
});
