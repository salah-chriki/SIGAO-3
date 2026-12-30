import type { UserRole } from '@/models/role';

/**
 * Where a dossier stands, as the API computes it (SIGAO-API Utilities/DossierHold.cs, Services/DossierHoldService.cs):
 * who holds it, since when, for how long. The web shows these values and never recomputes them, so the list, the
 * dossier page and the alerts agree.
 *
 * - kind « service »: an ONSSA body — ST, SM, SB, and the bid commission, whose step the SM records (`recordedBy`);
 * - kind « outside »: a body outside ONSSA — the Contrôleur d'État, the market holder, the control body (visa).
 *   For the last two the SM records the step (`recordedBy`);
 * - kind « legal »: the legal bid window, nobody can shorten it (`until` = earliest opening date).
 * Service and outside waits are in working days (weekends and the holidays of the calendar excluded), the legal
 * window in calendar days. `since` is the start of the current wait: a comment does not restart it.
 */
export type HoldKind = 'service' | 'outside' | 'legal';
export type HoldLevel = 'normal' | 'warning' | 'critical';

export interface Hold {
  party: string;
  kind: HoldKind;
  label: string;
  step: string;
  recordedBy?: string | null;
  since: string;
  until?: string | null;
  workingDays: number;
  calendarDays: number;
  level: HoldLevel;
  warningDays: number;
  criticalDays: number;
  defaultThresholds: boolean;
  /** The day the wait turns « Attente longue » / « Bloqué » (null for the legal window). */
  warningAt?: string | null;
  criticalAt?: string | null;
  /** An estimated (« provisoire ») holiday falls in the counted span: these dates may move by a day. */
  provisionalHolidays?: boolean;
  draft: boolean;
  marketIds: string[];
}

export interface FollowUp {
  holders: Hold[];
  stageEnteredAt?: string | null;
  stageWorkingDays?: number | null;
  stageEnteredReconstructed: boolean;
  stageEnteredInferred: boolean;
  startedAt?: string | null;
  totalWorkingDays?: number | null;
  totalCalendarDays?: number | null;
  level: HoldLevel;
  finished: boolean;
  /** « Contractualisé »: every market has had its ordre de service, the end of the circuit (lib/dao-follow-up isContracted) */
  contracted?: boolean;
  /** The day the last ordre de service was notified */
  contractedAt?: string | null;
}

export interface JourneyStep {
  id: string;
  fromStage?: string | null;
  toStage: string;
  at: string;
  recordedAt: string;
  actorName?: string | null;
  actorRole?: string | null;
  kind: 'creation' | 'forward' | 'return' | 'admin';
  remark?: string | null;
  reconstructed: boolean;
  inferred: boolean;
  visit: number;
  leftAt?: string | null;
  workingDays: number;
  calendarDays: number;
  current: boolean;
}

export interface Journey {
  followUp: FollowUp;
  steps: JourneyStep[];
  returns: number;
  lastAction?: { action: string; at: string; userName?: string | null; role?: string | null } | null;
}

export type HolidayKind = 'fixed' | 'religious' | 'other';
export type HolidayStatus = 'confirmed' | 'provisional';

/** A holiday and where its date comes from (SIGAO-API WorkCalendarService.HolidayDto). */
export interface Holiday {
  id: string;
  date: string;
  label: string;
  kind: HolidayKind;
  status: HolidayStatus;
  source?: string | null;
  groupKey?: string | null;
  dayIndex: number;
  estimatedDate?: string | null;
  confirmedAt?: string | null;
}

/** What the calendar proposes for a year, against what it holds (GET work-calendar/holidays/proposal/{year}). */
export interface HolidayProposal {
  year: number;
  days: {
    groupKey: string;
    dayIndex: number;
    date: string;
    label: string;
    kind: HolidayKind;
    estimated: boolean;
    state: 'missing' | 'present' | 'different' | 'taken';
    existing?: Holiday | null;
  }[];
  externalEnabled: boolean;
  externalSource?: string | null;
  externalError?: string | null;
  external: { date: string; name: string; inCalendar: boolean }[];
}

/** A dossier whose current wait a holiday change moved. */
export interface HolidayImpactRow {
  projectId: string;
  reference?: string | null;
  title: string;
  stage: string;
  holder: string;
  workingDaysBefore: number;
  workingDaysAfter: number;
  levelBefore: HoldLevel;
  levelAfter: HoldLevel;
  warningBefore: string;
  warningAfter: string;
  criticalBefore: string;
  criticalAfter: string;
}

export interface HolidayChange<T> {
  result: T;
  impact: { checked: number; moved: HolidayImpactRow[] };
}

export interface WorkCalendar {
  holidays: Holiday[];
  thresholds: { stage: string; warningDays: number; criticalDays: number; isDefault: boolean }[];
  defaultWarningDays: number;
  defaultCriticalDays: number;
}

const WORKFLOW_ROLES = ['ST', 'SM', 'CE', 'SB'];

/** A holder party that is one of SIGAO's roles (ST, SM, CE, SB), as opposed to an outside party or the legal window. */
export const isRoleParty = (party: string): party is UserRole => WORKFLOW_ROLES.includes(party);

/** The holder is this role, or an outside party whose step this role records. */
export const isHeldBy = (hold: Hold, role: string | undefined) =>
  !!role && (hold.party === role || hold.recordedBy === role);

/** « 1 j. ouvré », « 12 j. ouvrés »: every duration says its unit. */
export function workingDaysText(days: number): string {
  return days === 0 ? 'aujourd’hui' : `${days} j. ouvré${days > 1 ? 's' : ''}`;
}

/** « 1 jour calendaire », « 7 jours calendaires » */
export function calendarDaysText(days: number): string {
  return `${days} jour${days > 1 ? 's' : ''} calendaire${days > 1 ? 's' : ''}`;
}

/** The wait of a holder, said with its unit: working days, or the legal window's end. */
export function holdDuration(hold: Hold): string {
  if (hold.kind === 'legal')
    return hold.until ? `délai légal jusqu’au ${formatDay(hold.until)}` : 'délai légal en cours';
  return hold.workingDays === 0 ? 'depuis aujourd’hui' : `depuis ${workingDaysText(hold.workingDays)}`;
}

/** The thresholds applied, said plainly (and whether they are the defaults nobody has set yet). */
export function thresholdText(hold: Hold): string {
  return `Attente longue à partir de ${hold.warningDays} j. ouvrés, bloqué à partir de ${hold.criticalDays}${
    hold.defaultThresholds ? ' (seuils par défaut)' : ''
  }`;
}

export const LEVEL_LABELS: Record<HoldLevel, string> = {
  normal: 'Dans les délais',
  warning: 'Attente longue',
  critical: 'Bloqué',
};

/** The worst level first. */
export const LEVEL_RANK: Record<HoldLevel, number> = { critical: 0, warning: 1, normal: 2 };

/** dd/MM/yyyy of an API date, read as the calendar day it names (no time-zone shift). */
export function formatDay(value: string | null | undefined): string {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('fr-FR');
}

/** « Délais et goulets » (SIGAO-API BottleneckReportDto): current waits and time per stage over a period. */
export interface DossierRef {
  projectId: string;
  reference?: string | null;
  title: string;
  workingDays: number;
}

export interface BottleneckReport {
  from: string;
  to: string;
  generatedAt: string;
  dossiers: number;
  visits: number;
  reconstructedVisits: number;
  minSample: number;
  backlog: {
    party: string;
    label: string;
    kind: HoldKind;
    dossiers: number;
    warning: number;
    critical: number;
    buckets: number[];
    accumulatedDays: number;
    oldest?: DossierRef | null;
  }[];
  oldest: {
    dossier: DossierRef;
    stage: string;
    holderLabel: string;
    holderKind: HoldKind;
    level: HoldLevel;
    since: string;
  }[];
  stageDurations: {
    stage: string;
    holder: string;
    holderKind: 'service' | 'outside' | 'mixed';
    current: number;
    currentAccumulatedDays: number;
    completed: number;
    median?: number | null;
    p90?: number | null;
    max?: number | null;
    totalDays: number;
    share?: number | null;
    reconstructed: number;
    /** Every completed visit, in working days, ascending. */
    values: number[];
  }[];
  holderDurations: {
    holder: string;
    holderKind: 'service' | 'outside' | 'mixed';
    stages: string[];
    completed: number;
    median?: number | null;
    p90?: number | null;
    max?: number | null;
    totalDays: number;
    share?: number | null;
    reconstructed: number;
    values: number[];
  }[];
  returns: {
    fromStage: string;
    toStage: string;
    reviewerRole?: string | null;
    reviewer?: string | null;
    count: number;
  }[];
  reworkedDossiers: number;
  trend: { month: string; count: number; median?: number | null; max: number }[];
}

/**
 * Who holds a dossier at each stage, as the « Délais et goulets » report and the « Parcours » group it: the same map
 * as SIGAO-API BottleneckService.StageHolders (change both). A lane of the parcours is one holder; the Service des
 * marchés holds two stages (validation, publication).
 */
export const STAGE_HOLDERS: Record<string, { lane: string; kind: 'service' | 'outside' | 'mixed' }> = {
  ELABORATION: { lane: 'Service technique', kind: 'service' },
  EXAMEN_SM: { lane: 'Service des marchés', kind: 'service' },
  VALIDATION_CE: { lane: 'Contrôleur d’État', kind: 'outside' },
  VALIDATION_ESTIMATION_SB: { lane: 'Service budget', kind: 'service' },
  READY_FOR_PUBLICATION: { lane: 'Service des marchés', kind: 'service' },
  TENDERING: { lane: 'Délai légal, puis service des marchés', kind: 'mixed' },
  AWARDING: { lane: 'Commission d’appel d’offres', kind: 'service' },
  CONTRACTING: { lane: 'Contractualisation (ST, SB, SM, titulaire, visa)', kind: 'mixed' },
};

/** The lanes in workflow order (a holder appears once, where it first acts). */
export const HOLDER_LANES = [...new Set(Object.values(STAGE_HOLDERS).map(h => h.lane))];

/**
 * How a finished or current stay compares with its stage's thresholds (working days, the values of /admin/calendrier).
 * The bid window is legal time: never late. Stays the API already measured; nothing is recounted here.
 */
export function stayLevel(
  stage: string,
  workingDays: number,
  thresholds: WorkCalendar['thresholds'] | undefined
): HoldLevel | 'legal' {
  if (stage === 'TENDERING') return 'legal';
  const t = thresholds?.find(x => x.stage === stage);
  if (!t) return 'normal';
  return workingDays >= t.criticalDays ? 'critical' : workingDays >= t.warningDays ? 'warning' : 'normal';
}
