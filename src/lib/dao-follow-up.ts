import { differenceInCalendarDays } from 'date-fns';
import { PROJECT_STAGES } from '@/lib/organization';
import type { ProjectStage } from '@/lib/types';

// The follow-up rules the DAO lists show, mirrored from SIGAO-API Utilities/DaoFollowUp.cs (the /daos « Situation »
// filter and the LAUNCH_LATE alert use the API side): change both together.

/** Before these stages are left behind, the AO is not launched yet (DaoFollowUp.NotLaunchedStages) */
export const NOT_LAUNCHED_STAGES: readonly ProjectStage[] = [
  PROJECT_STAGES.ELABORATION,
  PROJECT_STAGES.VALIDATION_SM,
  PROJECT_STAGES.VALIDATION_CE,
  PROJECT_STAGES.VALIDATION_ESTIMATION_SB,
  PROJECT_STAGES.READY_FOR_PUBLICATION,
];

/**
 * A planned date as a calendar day. The API sends launch dates as midnight (« 2026-11-10T00:00:00 »): only the day
 * counts, so the time and any time-zone shift are ignored.
 */
function calendarDay(value: Date | string): Date | null {
  if (typeof value === 'string') {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (match) {
      // setFullYear: the Date constructor reads years 0–99 as 1900–1999 (DateTime.MinValue is year 1)
      const day = new Date(2000, Number(match[2]) - 1, Number(match[3]));
      day.setFullYear(Number(match[1]));
      return day;
    }
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * How many days the planned launch is behind, when the AO is still not launched (DaoFollowUp.IsLaunchLate: planned
 * launch before today and the stage before the publication). Undefined when it isn't late.
 */
export function launchDaysLate(
  stage: ProjectStage | string | undefined,
  expectedLaunchDate: Date | string | null | undefined,
  today: Date = new Date()
): number | undefined {
  if (!expectedLaunchDate || !stage || !(NOT_LAUNCHED_STAGES as readonly string[]).includes(stage)) return undefined;
  const day = calendarDay(expectedLaunchDate);
  if (!day || day.getFullYear() <= 1) return undefined; // DateTime.MinValue: no date
  const late = differenceInCalendarDays(today, day);
  return late > 0 ? late : undefined;
}

/** Back with the ST after remarks from the SM, CE or SB (DaoFollowUp.IsReturnedForCorrection) */
export const isReturnedForCorrection = (stage: ProjectStage | string | undefined, revisionCount: number) =>
  stage === PROJECT_STAGES.ELABORATION && revisionCount > 0;

/** The end of SIGAO's circuit, said instead of the CONTRACTING stage once every market has its ordre de service */
export const CONTRACTED_LABEL = 'Contractualisé';

/**
 * « Contractualisé »: still at CONTRACTING, but every market has had its ordre de service (the market then moves to
 * EXECUTION). The API says so in the follow-up (SIGAO-API DossierHold.IsContracted); without it, the same rule on the
 * markets. A dossier with no market yet is not contracted.
 */
export function isContracted(project: {
  stage?: ProjectStage | string;
  markets?: { stage?: ProjectStage | string }[];
  followUp?: { contracted?: boolean } | null;
}): boolean {
  if (project.followUp?.contracted !== undefined) return project.followUp.contracted;
  const markets = project.markets ?? [];
  return (
    project.stage === PROJECT_STAGES.CONTRACTING &&
    markets.length > 0 &&
    markets.every(m => m.stage !== PROJECT_STAGES.CONTRACTING)
  );
}
