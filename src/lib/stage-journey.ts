import { differenceInCalendarDays } from 'date-fns';
import type { HistoryEvent, ProjectStage } from '@/lib/types';
import { PROJECT_STAGES, STAGES, isClosedUnsuccessful } from '@/lib/organization';
import { PHASES } from '@/lib/lifecycle-phases';
import type { JourneyStep } from '@/lib/follow-up';

/**
 * The dossier's path through its stages, read from its history: when each stage was entered and left, how long it
 * took, how many times it was entered (a return for corrections enters a stage again), and how many actions were
 * recorded there. Shared by the stage tracker (DAO page) and its tests; pure, `now` is a parameter.
 *
 * A history event's `stage` is the stage the dossier is in once the action is done (DAO_SUBMITTED_SM → VALIDATION_SM,
 * TENDER_UNSUCCESSFUL → CLOSED), so a stage is entered by the first event that carries it after another stage.
 */

/**
 * - done: passed. current: the dossier is there now. upcoming: not reached yet.
 * - stopped: the stage the dossier was in when the tender was declared unsuccessful.
 * - not_reached: after an unsuccessful tender, a stage the dossier will never reach.
 */
export type StageStatus = 'done' | 'current' | 'upcoming' | 'stopped' | 'not_reached';

export interface StageVisit {
  start: Date;
  /** Undefined while the dossier is still in this stage */
  end?: Date;
  /** Working days of the stay, from the server-recorded moves (absent when read from the history tags) */
  workingDays?: number;
  /** The move into the stage was rebuilt from older history (« reconstitué ») or its date inferred */
  reconstructed?: boolean;
}

export interface JourneyStage {
  stage: ProjectStage;
  /** Position in the stages shown (1-based) */
  position: number;
  status: StageStatus;
  /** Every stay in this stage, oldest first */
  visits: StageVisit[];
  /** First entry, last exit (undefined while current, or when the history has no trace of it) */
  enteredAt?: Date;
  leftAt?: Date;
  /** Calendar days spent in the stage over all its visits, up to `now` for the current one */
  days?: number;
  /** Working days over all its visits, when the server-recorded moves are known */
  workingDays?: number;
  /** One of its visits was rebuilt from older history */
  reconstructed?: boolean;
  /** Actions recorded with this stage (AO and markets) */
  eventCount: number;
}

export interface JourneyPhase {
  title: string;
  stages: JourneyStage[];
  /** Stages passed in this phase */
  doneCount: number;
  status: 'done' | 'current' | 'upcoming' | 'stopped';
  start?: Date;
  end?: Date;
}

export interface StageJourney {
  phases: JourneyPhase[];
  stages: JourneyStage[];
  unsuccessful: boolean;
  closed: boolean;
  /** Every market has its ordre de service: contractualisation is done, the circuit's end (lib/dao-follow-up) */
  contracted: boolean;
  /** The day the last ordre de service was notified */
  contractedAt?: Date;
  /** The stage being worked on now (undefined once closed) */
  current?: JourneyStage;
  /** Stages passed among those shown */
  doneCount: number;
  /** Date the dossier was opened (first recorded action) */
  openedAt?: Date;
  /** Date of the unsuccessful declaration or of the closure */
  closedAt?: Date;
  /**
   * True when the dossier never went past contractualisation: the steps after it (execution, payment) are followed
   * outside SIGAO and are not listed.
   */
  endsAtContracting: boolean;
}

/** The last stage the application's workflow covers; the next ones are shown only for a dossier that reached them */
export const LAST_WORKFLOW_STAGE: ProjectStage = PROJECT_STAGES.CONTRACTING;
const LAST_WORKFLOW_INDEX = STAGES.indexOf(LAST_WORKFLOW_STAGE);

const time = (value: Date | string) => new Date(value).getTime();
/** The day the action happened: its declared date when there is one (it can be backdated), else its record time */
const eventDate = (event: HistoryEvent) => new Date(event.actionDate ?? event.timestamp);

/** Calendar days between two dates, at least 0 */
const daysBetween = (start: Date, end: Date) => Math.max(0, differenceInCalendarDays(end, start));

/**
 * `moves`: the stage moves the server recorded (GET projects/{id}/journey). When given they are the source of the
 * visits, their dates and their working days: the history's stage tags disagree between views (the move into
 * consultation used to be tagged with the stage it left). Without them the visits are read from the tags, as before.
 */
export function buildStageJourney(
  currentStage: ProjectStage,
  history: HistoryEvent[],
  now: Date = new Date(),
  moves?: JourneyStep[],
  /** « Contractualisé » (lib/dao-follow-up isContracted): the current CONTRACTING stage is done, not in progress */
  contractedOn?: { contracted: boolean; at?: Date | null }
): StageJourney {
  const closed = currentStage === PROJECT_STAGES.CLOSED;
  const contracted = !!contractedOn?.contracted && currentStage === PROJECT_STAGES.CONTRACTING;
  const unsuccessful = closed && isClosedUnsuccessful(history);
  const currentIndex = STAGES.indexOf(currentStage);

  // Record order, not action date: a backdated action is still recorded after the ones before it
  const ordered = [...history].sort((a, b) => time(a.timestamp) - time(b.timestamp));

  // The AO's own events trace its stages; a market's events follow that market, not the dossier
  const visits = new Map<ProjectStage, StageVisit[]>();
  let previous: { stage: ProjectStage; visit: StageVisit } | undefined;
  for (const move of moves ?? []) {
    const stage = move.toStage as ProjectStage;
    if (!STAGES.includes(stage)) continue;
    const visit: StageVisit = {
      start: new Date(move.at),
      end: move.leftAt ? new Date(move.leftAt) : undefined,
      workingDays: move.workingDays,
      reconstructed: move.reconstructed || move.inferred,
    };
    visits.set(stage, [...(visits.get(stage) ?? []), visit]);
  }
  for (const event of moves?.length ? [] : ordered) {
    if (!event.stage || event.marketId || !STAGES.includes(event.stage)) continue;
    if (previous?.stage === event.stage) continue;
    const date = eventDate(event);
    if (previous) previous.visit.end = date;
    const visit: StageVisit = { start: date };
    visits.set(event.stage, [...(visits.get(event.stage) ?? []), visit]);
    previous = { stage: event.stage, visit };
  }

  const eventCounts = new Map<ProjectStage, number>();
  history.forEach(event => {
    if (event.stage) eventCounts.set(event.stage, (eventCounts.get(event.stage) ?? 0) + 1);
  });

  // An unsuccessful tender stops at the furthest stage it had reached before being closed
  const stoppedIndex = unsuccessful
    ? STAGES.reduce((last, stage, index) => (stage !== PROJECT_STAGES.CLOSED && visits.has(stage) ? index : last), 0)
    : -1;

  const unsuccessfulEvent = unsuccessful
    ? [...ordered].reverse().find(e => e.action.startsWith('TENDER_UNSUCCESSFUL'))
    : undefined;
  const closedAt = closed
    ? unsuccessfulEvent
      ? eventDate(unsuccessfulEvent)
      : visits.get(PROJECT_STAGES.CLOSED)?.[0]?.start
    : undefined;

  const statusOf = (stage: ProjectStage, index: number): StageStatus => {
    if (unsuccessful) {
      if (stage === PROJECT_STAGES.CLOSED) return 'done';
      if (index < stoppedIndex) return 'done';
      if (index === stoppedIndex) return 'stopped';
      return 'not_reached';
    }
    if (index < currentIndex) return 'done';
    if (index === currentIndex) return closed || contracted ? 'done' : 'current';
    return 'upcoming';
  };

  // The stages after contractualisation are shown only when the dossier went there
  const shown = STAGES.filter((stage, index) => {
    if (index <= LAST_WORKFLOW_INDEX) return true;
    if (stage === PROJECT_STAGES.CLOSED) return closed;
    return visits.has(stage) || (!unsuccessful && index <= currentIndex);
  });
  const endsAtContracting = !shown.some((stage, i) => i > LAST_WORKFLOW_INDEX && stage !== PROJECT_STAGES.CLOSED);

  const stages: JourneyStage[] = shown.map((stage, i) => {
    const index = STAGES.indexOf(stage);
    const status = statusOf(stage, index);
    const stageVisits = (visits.get(stage) ?? []).map(v => ({ ...v }));
    // The stage it stopped at ends with the declaration; the closure itself has no duration
    if (status === 'stopped' && stageVisits.length && !stageVisits.at(-1)!.end && closedAt) {
      stageVisits.at(-1)!.end = closedAt;
    }
    const isClosure = stage === PROJECT_STAGES.CLOSED;
    const days =
      stageVisits.length && !isClosure
        ? stageVisits.reduce((sum, v) => sum + daysBetween(v.start, v.end ?? now), 0)
        : undefined;
    const last = stageVisits.at(-1);
    const workingDays =
      stageVisits.length && !isClosure && stageVisits.every(v => v.workingDays !== undefined)
        ? stageVisits.reduce((sum, v) => sum + (v.workingDays ?? 0), 0)
        : undefined;
    return {
      stage,
      position: i + 1,
      status,
      visits: stageVisits,
      enteredAt: stageVisits[0]?.start ?? (isClosure ? closedAt : undefined),
      leftAt: status === 'current' || isClosure ? undefined : last?.end,
      days: status === 'upcoming' || status === 'not_reached' ? undefined : days,
      workingDays: status === 'upcoming' || status === 'not_reached' ? undefined : workingDays,
      reconstructed: stageVisits.some(v => v.reconstructed),
      eventCount: eventCounts.get(stage) ?? 0,
    };
  });

  const byStage = new Map(stages.map(s => [s.stage, s]));
  const phases: JourneyPhase[] = PHASES.map(phase => {
    const phaseStages = phase.stages.map(s => byStage.get(s)).filter((s): s is JourneyStage => !!s);
    // A closed unsuccessful dossier ends with the closure alone: the phase is named after it
    const onlyClosure = phaseStages.length === 1 && phaseStages[0].stage === PROJECT_STAGES.CLOSED;
    const doneCount = phaseStages.filter(s => s.status === 'done').length;
    const status: JourneyPhase['status'] = phaseStages.some(s => s.status === 'current')
      ? 'current'
      : phaseStages.some(s => s.status === 'stopped')
        ? 'stopped'
        : phaseStages.every(s => s.status === 'done')
          ? 'done'
          : 'upcoming';
    const starts = phaseStages.map(s => s.enteredAt).filter((d): d is Date => !!d);
    const ends = phaseStages.map(s => s.leftAt ?? (s.stage === PROJECT_STAGES.CLOSED ? s.enteredAt : undefined));
    return {
      title: onlyClosure ? 'Clôture' : phase.title,
      stages: phaseStages,
      doneCount,
      status,
      start: starts.length ? new Date(Math.min(...starts.map(d => d.getTime()))) : undefined,
      end:
        status === 'done' || status === 'stopped'
          ? ends
              .filter((d): d is Date => !!d)
              .reduce<Date | undefined>((max, d) => (!max || d > max ? d : max), undefined)
          : undefined,
    };
  }).filter(phase => phase.stages.length > 0);

  const firstEvent = ordered[0];
  const firstMove = moves?.[0];
  return {
    phases,
    stages,
    unsuccessful,
    closed,
    contracted,
    contractedAt: contracted ? (contractedOn?.at ?? undefined) : undefined,
    current: stages.find(s => s.status === 'current'),
    doneCount: stages.filter(s => s.status === 'done').length,
    openedAt: firstMove ? new Date(firstMove.at) : firstEvent ? eventDate(firstEvent) : undefined,
    closedAt,
    endsAtContracting,
  };
}
