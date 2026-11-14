import { describe, expect, it } from 'vitest';
import { addDays } from 'date-fns';
import { projectAt } from '@/test/characterization/dao-harness';
import { plannedOpening } from '../components/sm-dao-actions/bidding-actions';
import { lastOwnAction } from '../components/no-action-panel';
import { buildProjectSchedule } from '@/lib/project-timeline';
import { actionLabel } from '@/lib/history-labels';

describe('plannedOpening (the SM’s « Clôturer l’appel d’offres » panel)', () => {
  it('is the Échéancier’s bid opening, flagged once its date has passed', () => {
    const project = projectAt('TENDERING');
    const scheduled = buildProjectSchedule(project).ao?.[0]?.plannedDate;
    expect(scheduled).toBeTruthy();

    const before = plannedOpening(project, addDays(scheduled!, -3));
    expect(before).toMatchObject({ overdue: false, days: 3 });
    expect(before!.date.getTime()).toBe(scheduled!.getTime());

    expect(plannedOpening(project, addDays(scheduled!, 5))).toMatchObject({ overdue: true, days: 5 });
  });

  it('is nothing once the opening is recorded', () => {
    const project = projectAt('AWARDING');
    project.history = [
      ...project.history,
      { timestamp: '2026-04-01T09:00:00Z', userId: 'sm1', action: 'BIDDING_CLOSED_OPENING_PLIS', stage: 'AWARDING' },
    ];
    expect(plannedOpening(project)).toBeNull();
  });
});

describe('lastOwnAction (the « Votre dernière action » line)', () => {
  it('is the user’s latest recorded event, ignoring other people’s', () => {
    const project = projectAt('VALIDATION_SM');
    project.history = [
      { timestamp: '2026-02-01T09:00:00Z', userId: 'st1', action: 'DAO_CREATED', stage: 'ELABORATION' },
      { timestamp: '2026-02-03T09:00:00Z', userId: 'st1', action: 'DAO_SUBMITTED_SM ', stage: 'VALIDATION_SM' },
      { timestamp: '2026-02-04T09:00:00Z', userId: 'sm1', action: 'DAO_SENT_TO_CE', stage: 'VALIDATION_CE' },
    ];
    expect(lastOwnAction(project, 'st1')?.timestamp).toBe('2026-02-03T09:00:00Z');
    expect(lastOwnAction(project, 'nobody')).toBeNull();
    expect(lastOwnAction(project, undefined)).toBeNull();
  });

  it('labels the action without the stray space a recorded code may carry', () => {
    expect(actionLabel('DAO_SUBMITTED_SM ')).not.toMatch(/\s$/);
  });
});
