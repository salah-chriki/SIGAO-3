import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { buildStageJourney } from '@/lib/stage-journey';
import { formatDay, holdDuration, isHeldBy, type FollowUp, type Hold, type JourneyStep } from '@/lib/follow-up';
import { HolderCell } from '@/components/shared/dao-table-cells';
import { JourneyTable } from '@/components/shared/journey-table';

// What the web shows from the API's follow-up (SIGAO-API DossierHold): it never recomputes holders or durations.

const hold = (over: Partial<Hold> = {}): Hold => ({
  party: 'SM',
  kind: 'service',
  label: 'Service des marchés',
  step: 'Examiner le DAO',
  recordedBy: null,
  since: '2026-11-02T00:00:00',
  until: null,
  workingDays: 5,
  calendarDays: 8,
  level: 'normal',
  warningDays: 7,
  criticalDays: 14,
  defaultThresholds: true,
  draft: false,
  marketIds: [],
  ...over,
});

const followUp = (holders: Hold[], over: Partial<FollowUp> = {}): FollowUp => ({
  holders,
  stageEnteredAt: '2026-11-02T00:00:00',
  stageWorkingDays: 5,
  stageEnteredReconstructed: false,
  stageEnteredInferred: false,
  level: 'normal',
  finished: false,
  ...over,
});

describe('follow-up wording', () => {
  it('says every duration with its unit, and the legal window by its end', () => {
    expect(holdDuration(hold({ workingDays: 1 }))).toBe('depuis 1 j. ouvré');
    expect(holdDuration(hold({ workingDays: 12 }))).toBe('depuis 12 j. ouvrés');
    expect(holdDuration(hold({ workingDays: 0 }))).toBe('depuis aujourd’hui');
    expect(holdDuration(hold({ kind: 'legal', party: 'DELAI_LEGAL', until: '2026-12-01T00:00:00' }))).toBe(
      'délai légal jusqu’au 01/12/2026'
    );
  });

  it('reads API dates as the calendar day they name', () => {
    expect(formatDay('2026-11-06T23:30:00')).toBe('06/11/2026');
    expect(formatDay(null)).toBe('');
  });

  it('gives an outside step to the role that records it', () => {
    const holder = hold({ party: 'TITULAIRE', kind: 'outside', recordedBy: 'SM' });
    expect(isHeldBy(holder, 'SM')).toBe(true);
    expect(isHeldBy(holder, 'ST')).toBe(false);
  });
});

describe('HolderCell', () => {
  it('names the outside party that holds the dossier, and who records its step', () => {
    render(
      <HolderCell
        followUp={followUp([
          hold({ party: 'COMMISSION', kind: 'service', label: 'Commission d’appel d’offres', recordedBy: 'SM' }),
        ])}
        role="ST"
      />
    );
    expect(screen.getByText('Commission d’appel d’offres')).toBeInTheDocument();
    expect(screen.getByText(/saisie SM/)).toBeInTheDocument();
    expect(screen.getByText('depuis 5 j. ouvrés')).toBeInTheDocument();
  });

  it('flags a wait past the thresholds and says them', () => {
    render(<HolderCell followUp={followUp([hold({ workingDays: 20, level: 'critical' })])} role="SM" />);
    expect(screen.getByText('Vous')).toBeInTheDocument();
    expect(screen.getByText('Bloqué')).toBeVisible();
    const duration = screen.getByText('depuis 20 j. ouvrés');
    expect(duration.closest('[title]')?.getAttribute('title')).toContain('seuils par défaut');
  });

  it('shows nothing for a dossier out of the workflow', () => {
    const { container } = render(<HolderCell followUp={followUp([], { finished: true })} role="SM" />);
    expect(container.textContent).toBe('—');
  });
});

const step = (over: Partial<JourneyStep>): JourneyStep => ({
  id: over.toStage ?? 's',
  fromStage: null,
  toStage: 'ELABORATION',
  at: '2026-03-02T00:00:00',
  recordedAt: '2026-03-02T09:00:00',
  actorName: 'Amina ST',
  actorRole: 'ST',
  kind: 'forward',
  remark: null,
  reconstructed: false,
  inferred: false,
  visit: 1,
  leftAt: null,
  workingDays: 0,
  calendarDays: 0,
  current: false,
  ...over,
});

// The consultation used to be lost: the move into it was tagged with the stage it left
const MOVES: JourneyStep[] = [
  step({
    id: 'a',
    toStage: 'READY_FOR_PUBLICATION',
    at: '2026-03-02T00:00:00',
    leftAt: '2026-03-04T00:00:00',
    workingDays: 2,
  }),
  step({
    id: 'b',
    toStage: 'TENDERING',
    at: '2026-03-04T00:00:00',
    leftAt: '2026-03-30T00:00:00',
    workingDays: 18,
    reconstructed: true,
  }),
  step({ id: 'c', toStage: 'AWARDING', at: '2026-03-30T00:00:00', workingDays: 4, current: true }),
];

describe('stage tracker from the recorded moves', () => {
  it('takes the visits and working days from the moves, not from the history tags', () => {
    const history = [
      {
        id: 'h',
        userId: 'u',
        action: 'DAO_TRANSMITTED_COMMISSION',
        stage: 'READY_FOR_PUBLICATION',
        timestamp: '2026-03-04T10:00:00Z',
      },
    ] as never;
    const journey = buildStageJourney('AWARDING', history, new Date('2026-04-03'), MOVES);
    const tendering = journey.stages.find(s => s.stage === 'TENDERING')!;
    expect(tendering.workingDays).toBe(18);
    expect(tendering.reconstructed).toBe(true);
    expect(journey.stages.find(s => s.stage === 'READY_FOR_PUBLICATION')!.workingDays).toBe(2);
  });
});

describe('JourneyTable', () => {
  it('lists each move with its duration, passage and reason', () => {
    render(
      <JourneyTable
        journey={{
          followUp: followUp([hold()]),
          returns: 1,
          steps: [
            step({ id: '1', toStage: 'ELABORATION', kind: 'creation', leftAt: '2026-03-05T00:00:00', workingDays: 3 }),
            step({
              id: '2',
              toStage: 'EXAMEN_SM',
              at: '2026-03-05T00:00:00',
              leftAt: '2026-03-09T00:00:00',
              workingDays: 2,
            }),
            step({
              id: '3',
              toStage: 'ELABORATION',
              at: '2026-03-09T00:00:00',
              kind: 'return',
              remark: 'Compléter le CPS',
              actorName: 'Karim SM',
              actorRole: 'SM',
              visit: 2,
              workingDays: 1,
              current: true,
            }),
          ],
        }}
      />
    );
    // jsdom renders both layouts: the table (md and up) and the cards (phones) say the same things
    const table = within(screen.getByRole('table'));
    expect(table.getByText('Compléter le CPS')).toBeInTheDocument();
    expect(table.getByText('2e passage')).toBeInTheDocument();
    expect(table.getByText('Retour pour corrections')).toBeInTheDocument();
    expect(table.getByText('3 j. ouvrés')).toBeInTheDocument();
    const cards = within(screen.getByRole('list', { name: 'Étapes du parcours' }));
    expect(cards.getByText('Compléter le CPS')).toBeInTheDocument();
    expect(cards.getByText('en cours')).toBeInTheDocument();
    expect(screen.getByText(/1 retour pour corrections/)).toBeInTheDocument();
  });

  it('compares each stay with its stage thresholds', () => {
    render(
      <JourneyTable
        bare
        thresholds={[
          { stage: 'ELABORATION', warningDays: 2, criticalDays: 4, isDefault: false },
          { stage: 'EXAMEN_SM', warningDays: 7, criticalDays: 14, isDefault: true },
        ]}
        journey={{
          followUp: followUp([hold()]),
          returns: 0,
          steps: [
            step({ id: '1', toStage: 'ELABORATION', kind: 'creation', leftAt: '2026-03-05T00:00:00', workingDays: 5 }),
            step({ id: '2', toStage: 'EXAMEN_SM', at: '2026-03-05T00:00:00', workingDays: 1, current: true }),
          ],
        }}
      />
    );
    const table = within(screen.getByRole('table'));
    expect(table.getByText('Bloqué')).toBeInTheDocument();
    expect(table.getByText('seuils 2 / 4 j.')).toBeInTheDocument();
    expect(table.getByText('Dans les délais')).toBeInTheDocument();
  });
});

describe('JourneySwimlane', () => {
  it('draws one lane per holder and sums the time each held the dossier', async () => {
    const { JourneySwimlane, timeByHolder } = await import('@/components/shared/journey-swimlane');
    const journey = {
      followUp: followUp([hold()]),
      returns: 1,
      steps: [
        step({
          id: '1',
          toStage: 'ELABORATION',
          kind: 'creation' as const,
          at: '2026-03-02T00:00:00',
          leftAt: '2026-03-05T00:00:00',
          workingDays: 3,
        }),
        step({
          id: '2',
          toStage: 'EXAMEN_SM',
          at: '2026-03-05T00:00:00',
          leftAt: '2026-03-09T00:00:00',
          workingDays: 2,
        }),
        step({
          id: '3',
          toStage: 'ELABORATION',
          kind: 'return' as const,
          at: '2026-03-09T00:00:00',
          workingDays: 1,
          current: true,
          visit: 2,
        }),
      ],
    };
    expect(timeByHolder(journey)).toEqual([
      { lane: 'Service technique', days: 4, share: 67 },
      { lane: 'Service des marchés', days: 2, share: 33 },
    ]);
    render(<JourneySwimlane journey={journey} today="2026-03-10" />);
    const chart = screen.getByRole('img');
    expect(chart).toHaveAccessibleName(/3 séjours chez 2 détenteurs/);
    expect(screen.getByText('Service technique')).toBeInTheDocument();
    expect(screen.getByText('Service des marchés')).toBeInTheDocument();
  });
});

describe('JourneySummaryCard', () => {
  it('says the whole duration and the returns, and links to the parcours from the history tab', async () => {
    const { JourneySummaryCard } = await import('@/components/shared/journey-swimlane');
    const journey = {
      followUp: followUp([hold()], { totalWorkingDays: 30, finished: false }),
      returns: 2,
      steps: [step({ id: '1', toStage: 'ELABORATION', kind: 'creation' as const })],
    };
    render(<JourneySummaryCard journey={journey} projectId="p1" />);
    const card = within(screen.getByRole('region', { name: 'Parcours du dossier' }));
    expect(card.getByText('en cours depuis 30 j. ouvrés · 2 retours')).toBeInTheDocument();
    expect(card.getByRole('link', { name: 'Voir le parcours complet' })).toHaveAttribute(
      'href',
      '/dao/p1/parcours?tab=historique'
    );
    expect(card.queryByRole('list')).not.toBeInTheDocument();
  });
});

describe('list cells', () => {
  it('shows the arrival at the stage, marked when rebuilt', async () => {
    const { ArrivalCell } = await import('@/components/shared/dao-table-cells');
    render(<ArrivalCell followUp={followUp([hold()], { stageEnteredReconstructed: true })} />);
    expect(screen.getByText('02/11/2026')).toBeInTheDocument();
    expect(screen.getByText('reconstitué')).toBeInTheDocument();
  });

  it('shows the last action in words, with its day and role', async () => {
    const { LastActionCell } = await import('@/components/shared/dao-table-cells');
    render(<LastActionCell action={{ action: 'DAO_SUBMITTED_SM', at: '2026-11-09T00:00:00', role: 'ST' }} />);
    expect(screen.getByText('DAO soumis pour examen SM')).toBeInTheDocument();
    expect(screen.getByText('09/11/2026 · ST')).toBeInTheDocument();
  });
});
