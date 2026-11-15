import { describe, expect, it } from 'vitest';
import type { HistoryEvent } from '@/lib/types';
import { buildStageJourney } from '../stage-journey';

const ev = (action: string, stage: string, at: string, extra: Partial<HistoryEvent> = {}): HistoryEvent =>
  ({ id: `${action}-${at}`, userId: 'u', action, stage, timestamp: `${at}T10:00:00Z`, ...extra }) as HistoryEvent;

const NOW = new Date('2026-03-31T12:00:00Z');

describe('buildStageJourney', () => {
  it('dates each stage from the event that entered it to the one that left it, and counts days', () => {
    const history = [
      ev('DAO_CREATED', 'ELABORATION', '2026-01-01'),
      ev('DAO_DRAFT_SAVED', 'ELABORATION', '2026-01-03'),
      ev('DAO_SUBMITTED_SM', 'VALIDATION_SM', '2026-01-10'),
      ev('DAO_SENT_TO_CE', 'VALIDATION_CE', '2026-01-20'),
    ];
    const journey = buildStageJourney('VALIDATION_CE', history, NOW);
    const [elab, sm, ce] = journey.stages;
    expect(elab).toMatchObject({ status: 'done', days: 9, eventCount: 2 });
    expect(elab.leftAt).toEqual(new Date('2026-01-10T10:00:00Z'));
    expect(sm).toMatchObject({ status: 'done', days: 10 });
    expect(ce).toMatchObject({ status: 'current', days: 70, leftAt: undefined });
    expect(journey.current?.position).toBe(3);
    expect(journey.doneCount).toBe(2);
  });

  it('counts a return for corrections as a second passage and adds up its days', () => {
    const history = [
      ev('DAO_CREATED', 'ELABORATION', '2026-01-01'),
      ev('DAO_SUBMITTED_SM', 'VALIDATION_SM', '2026-01-05'),
      ev('DAO_RETURNED_TO_ST', 'ELABORATION', '2026-01-07'),
      ev('DAO_SUBMITTED_SM', 'VALIDATION_SM', '2026-01-10'),
    ];
    const [elab, sm] = buildStageJourney('VALIDATION_SM', history, NOW).stages;
    expect(elab.visits).toHaveLength(2);
    expect(elab.days).toBe(4 + 3);
    expect(sm.visits).toHaveLength(2);
    expect(sm.days).toBe(2 + 80);
  });

  it('uses the declared action date, and ignores market events for the dossier’s own path', () => {
    const history = [
      ev('DAO_CREATED', 'ELABORATION', '2026-01-01'),
      ev('DAO_SUBMITTED_SM', 'VALIDATION_SM', '2026-01-10', { actionDate: '2026-01-08' }),
      ev('MARKET_APPROVED_SM', 'EXECUTION', '2026-01-12', { marketId: 'm1' }),
    ];
    const journey = buildStageJourney('VALIDATION_SM', history, NOW);
    expect(journey.stages[0].leftAt).toEqual(new Date('2026-01-08'));
    // EXECUTION came from a market event: the dossier never went there, so it is not listed
    expect(journey.stages.map(s => s.stage)).not.toContain('EXECUTION');
  });

  it('stops at contractualisation for a dossier that did not go further', () => {
    const journey = buildStageJourney('AWARDING', [], NOW);
    expect(journey.stages.map(s => s.stage).at(-1)).toBe('CONTRACTING');
    expect(journey.phases.map(p => p.title)).toEqual(['Préparation de l’appel d’offres', 'Passation du marché']);
    expect(journey.endsAtContracting).toBe(true);
  });

  it('still lists the later stages for a dossier that reached them', () => {
    const journey = buildStageJourney('RECEPTION', [], NOW);
    expect(journey.stages.map(s => s.stage)).toContain('EXECUTION');
    expect(journey.stages.map(s => s.stage)).not.toContain('LIQUIDATION');
    expect(journey.endsAtContracting).toBe(false);
  });

  it('marks where an unsuccessful tender stopped, and the stages it never reached, whatever text follows the code', () => {
    const history = [
      ev('DAO_CREATED', 'ELABORATION', '2026-01-01'),
      ev('TENDER_PUBLISHED', 'TENDERING', '2026-02-01'),
      ev('TENDER_UNSUCCESSFUL Aucune offre', 'CLOSED', '2026-03-01'),
    ];
    const journey = buildStageJourney('CLOSED', history, NOW);
    expect(journey.unsuccessful).toBe(true);
    const status = Object.fromEntries(journey.stages.map(s => [s.stage, s.status]));
    expect(status).toMatchObject({
      ELABORATION: 'done',
      READY_FOR_PUBLICATION: 'done',
      TENDERING: 'stopped',
      AWARDING: 'not_reached',
      CONTRACTING: 'not_reached',
      CLOSED: 'done',
    });
    const tendering = journey.stages.find(s => s.stage === 'TENDERING')!;
    expect(tendering.days).toBe(28);
    expect(journey.closedAt).toEqual(new Date('2026-03-01T10:00:00Z'));
    expect(journey.phases.at(-1)?.title).toBe('Clôture');
    expect(journey.phases[1].status).toBe('stopped');
  });

  it('contracted: contractualisation is done, nothing is current, the date is kept', () => {
    const at = new Date(2026, 10, 14);
    const journey = buildStageJourney('CONTRACTING', [], new Date(2026, 10, 15), undefined, { contracted: true, at });
    expect(journey.contracted).toBe(true);
    expect(journey.current).toBeUndefined();
    expect(journey.stages.find(s => s.stage === 'CONTRACTING')?.status).toBe('done');
    expect(journey.phases.find(p => p.title === 'Passation du marché')?.status).toBe('done');
    expect(journey.contractedAt).toEqual(at);
    // only at CONTRACTING
    expect(buildStageJourney('AWARDING', [], new Date(), undefined, { contracted: true }).contracted).toBe(false);
  });
});
