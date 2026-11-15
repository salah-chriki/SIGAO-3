/**
 * @file LifecycleTracker — where a DAO stands in its workflow, stage by stage.
 *
 *   - `full`    → the "Détail des étapes du dossier" card of the DAO page: phases, then stages, each with when it was
 *                 entered and left, how long it took, how many times it was entered (returns for corrections) and,
 *                 when `onSelectStage` is given, a way to open the actions recorded at that stage in the history.
 *   - `compact` → one line for the dashboard cards: previous → current → next stage.
 *
 * The stage model (dates, durations, statuses, unsuccessful tenders) is lib/stage-journey, read from the history.
 * The steps after contractualisation are listed only for a dossier that went there: the application workflow stops at
 * contractualisation.
 */

'use client';

import React, { useId, useMemo, useState } from 'react';
import {
  CheckCircle,
  ChevronDown,
  ChevronRight,
  Circle,
  CircleDot,
  History,
  Info,
  MinusCircle,
  RotateCcw,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { differenceInCalendarDays, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import type { ProjectStage, HistoryEvent } from '@/lib/types';
import { PROJECT_STAGES, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import {
  buildStageJourney,
  type JourneyPhase,
  type JourneyStage,
  type StageJourney,
  type StageStatus,
} from '@/lib/stage-journey';
import { workingDaysText, type JourneyStep } from '@/lib/follow-up';

interface LifecycleTrackerProps {
  currentStage: ProjectStage;
  history: HistoryEvent[];
  variant?: 'full' | 'compact';
  /** Opens the actions recorded at a stage (the DAO page's history tab). Without it, stages are not clickable. */
  onSelectStage?: (stage: ProjectStage) => void;
  /** For tests: the day durations are counted to */
  now?: Date;
  /** The server-recorded stage moves (lib/follow-up): real visits and working days */
  moves?: JourneyStep[];
  /**
   * Full variant: folded to its heading and summary (« Étape 3 sur 8 · … ») until opened, so the page's task comes
   * first (the DAO page). The status strip above already says the current stage, who holds it and since when.
   */
  collapsible?: boolean;
  /** « Contractualisé »: every market has its ordre de service (lib/dao-follow-up isContracted) */
  contracted?: boolean;
  /** The day the last ordre de service was notified */
  contractedAt?: string | Date | null;
}

const day = (date: Date) => format(date, 'd MMM yyyy', { locale: fr });
// A stage entered and left the same day took less than a day, not zero
const days = (n: number) => (n === 0 ? '< 1 j' : `${n} j`);
/** French quotes, kept on one line with their text */
const quoted = (text: string) => `« ${text} »`;
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** "3 janv. → 10 févr. 2026", without repeating the year when both dates share it */
function range(start: Date, end: Date) {
  if (day(start) === day(end)) return day(end);
  const sameYear = start.getFullYear() === end.getFullYear();
  return `${format(start, sameYear ? 'd MMM' : 'd MMM yyyy', { locale: fr })} → ${day(end)}`;
}

function stageName(stage: JourneyStage, journey: StageJourney) {
  if (stage.stage === PROJECT_STAGES.CLOSED) return journey.unsuccessful ? 'Infructueux' : 'Clôturé';
  return STAGE_DISPLAY_NAMES[stage.stage];
}

const STATUS: Record<StageStatus, { icon: LucideIcon; iconClass: string; text: string; sr: string }> = {
  done: { icon: CheckCircle, iconClass: 'text-success', text: 'text-foreground', sr: 'terminée' },
  current: { icon: CircleDot, iconClass: 'text-primary', text: 'font-semibold text-primary-text', sr: 'en cours' },
  upcoming: { icon: Circle, iconClass: 'text-muted-foreground', text: 'text-muted-foreground', sr: 'à venir' },
  stopped: {
    icon: XCircle,
    iconClass: 'text-destructive',
    text: 'font-semibold text-destructive',
    sr: 'arrêtée : appel d’offres infructueux',
  },
  not_reached: {
    icon: MinusCircle,
    iconClass: 'text-muted-foreground',
    text: 'text-muted-foreground',
    sr: 'non atteinte',
  },
};

/** The line under a stage's name: its dates and duration, or why it has none */
function stageMeta(stage: JourneyStage, journey: StageJourney): React.ReactNode {
  // working days when the recorded moves give them (the unit is said), else calendar days from the history
  const duration =
    stage.workingDays !== undefined
      ? ` · ${stage.workingDays === 0 ? '< 1 j. ouvré' : workingDaysText(stage.workingDays)}`
      : stage.days !== undefined
        ? ` · ${days(stage.days)}`
        : '';
  if (stage.stage === PROJECT_STAGES.CLOSED) {
    if (!stage.enteredAt) return null;
    return journey.unsuccessful ? `Déclaré le ${day(stage.enteredAt)}` : `Le ${day(stage.enteredAt)}`;
  }
  switch (stage.status) {
    case 'current':
      return stage.enteredAt ? `Depuis le ${day(stage.enteredAt)}${duration}` : 'Date d’entrée non enregistrée';
    case 'done':
    case 'stopped':
      if (stage.enteredAt && stage.leftAt) return `${range(stage.enteredAt, stage.leftAt)}${duration}`;
      if (stage.enteredAt) return `Depuis le ${day(stage.enteredAt)}`;
      return 'Aucune date enregistrée';
    case 'not_reached':
      return 'Non atteinte';
    default:
      return null;
  }
}

function StageRow({
  stage,
  journey,
  onSelectStage,
}: {
  stage: JourneyStage;
  journey: StageJourney;
  onSelectStage?: (stage: ProjectStage) => void;
}) {
  // An unsuccessful closure is an outcome to notice, not a success
  const failedClosure = journey.unsuccessful && stage.stage === PROJECT_STAGES.CLOSED;
  const {
    icon: Icon,
    iconClass,
    text,
    sr,
  } = failedClosure ? { ...STATUS.stopped, sr: 'appel d’offres déclaré infructueux' } : STATUS[stage.status];
  const name = stageName(stage, journey);
  const meta = stageMeta(stage, journey);
  const returns = stage.visits.length - 1;
  const clickable = !!onSelectStage && stage.eventCount > 0;

  const body = (
    <>
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', iconClass)} aria-hidden="true" />
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
        <span className={cn('break-words', text, stage.status === 'not_reached' && 'line-through')}>
          {name}
          <span className="sr-only">, {sr}</span>
        </span>
        {(meta || returns > 0) && (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            {meta && <span className="tabular-nums">{meta}</span>}
            {returns > 0 && (
              <span
                className="inline-flex items-center gap-1 rounded-sm border border-warning-border bg-warning-subtle px-1 font-medium text-warning-text"
                title={`Étape reprise ${returns > 1 ? `${returns} fois` : 'une fois'} après un retour pour corrections`}
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                {stage.visits.length} passages
              </span>
            )}
          </span>
        )}
      </span>
      {clickable && (
        <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground group-hover:text-primary-text">
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          {stage.eventCount}
          <span className="sr-only">{stage.eventCount > 1 ? ' actions' : ' action'} : voir dans l’historique</span>
        </span>
      )}
    </>
  );

  return (
    <li aria-current={stage.status === 'current' ? 'step' : undefined}>
      {clickable ? (
        <button
          type="button"
          onClick={() => onSelectStage!(stage.stage)}
          title={`Voir ${plural(stage.eventCount, 'action')} de l’étape ${quoted(name)} dans l’historique`}
          className="group -mx-2 flex w-[calc(100%+1rem)] items-start gap-2 rounded-md px-2 py-1 text-left text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {body}
        </button>
      ) : (
        <div className="flex items-start gap-2 py-1 text-sm">{body}</div>
      )}
    </li>
  );
}

const PHASE_STYLE: Record<JourneyPhase['status'], string> = {
  current: 'border-primary-border bg-primary-subtle',
  stopped: 'border-destructive-border bg-destructive-subtle',
  done: 'border-border bg-card',
  upcoming: 'border-border bg-card',
};

function phaseDates(phase: JourneyPhase) {
  if (!phase.start) return phase.status === 'upcoming' ? 'À venir' : 'Aucune date enregistrée';
  if (phase.end) return range(phase.start, phase.end);
  return `Depuis le ${day(phase.start)}`;
}

function PhaseCard({
  phase,
  index,
  journey,
  onSelectStage,
}: {
  phase: JourneyPhase;
  index: number;
  journey: StageJourney;
  onSelectStage?: (stage: ProjectStage) => void;
}) {
  const headingId = `stage-phase-${index}`;
  const marker =
    journey.unsuccessful && phase.stages.every(s => s.stage === PROJECT_STAGES.CLOSED) ? (
      <XCircle className="h-5 w-5 text-destructive" aria-hidden="true" />
    ) : phase.status === 'done' ? (
      <CheckCircle className="h-5 w-5 text-success" aria-hidden="true" />
    ) : phase.status === 'stopped' ? (
      <XCircle className="h-5 w-5 text-destructive" aria-hidden="true" />
    ) : (
      <span
        className={cn(
          'flex h-5 w-5 items-center justify-center rounded-full border text-xs font-semibold tabular-nums',
          phase.status === 'current'
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-border text-muted-foreground'
        )}
        aria-hidden="true"
      >
        {index + 1}
      </span>
    );
  const phaseState =
    phase.status === 'done'
      ? 'terminée'
      : phase.status === 'current'
        ? 'en cours'
        : phase.status === 'stopped'
          ? 'arrêtée'
          : 'à venir';
  const total = phase.stages.length;

  return (
    <li
      aria-labelledby={headingId}
      data-active-phase={phase.status === 'current' ? 'true' : undefined}
      className={cn('min-w-0 rounded-md border px-3 py-2', PHASE_STYLE[phase.status])}
    >
      <div className="flex items-start gap-2">
        <span className="shrink-0">{marker}</span>
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
          <h3
            id={headingId}
            className={cn(
              'text-sm font-semibold leading-tight',
              phase.status === 'current'
                ? 'text-primary-text'
                : phase.status === 'stopped'
                  ? 'text-destructive'
                  : phase.status === 'upcoming'
                    ? 'text-muted-foreground'
                    : 'text-foreground'
            )}
          >
            {phase.title}
            <span className="sr-only">, phase {phaseState}</span>
          </h3>
          <p className="text-xs tabular-nums text-muted-foreground">{phaseDates(phase)}</p>
        </div>
        {total > 1 && (
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {phase.doneCount}/{total}
            <span className="sr-only"> étapes terminées</span>
          </span>
        )}
      </div>
      <ol className="mt-1">
        {phase.stages.map(stage => (
          <StageRow key={stage.stage} stage={stage} journey={journey} onSelectStage={onSelectStage} />
        ))}
      </ol>
    </li>
  );
}

/** The tracker's header line: where the dossier is overall, or how it ended */
function summary(journey: StageJourney, now: Date): string {
  const total = journey.stages.filter(s => s.stage !== PROJECT_STAGES.CLOSED).length;
  const opened = journey.openedAt;
  const age = (end: Date) => (opened ? ` après ${days(Math.max(0, differenceInCalendarDays(end, opened)))}` : '');
  if (journey.unsuccessful) {
    const stopped = journey.stages.find(s => s.status === 'stopped');
    const at = stopped ? ` à l’étape ${quoted(STAGE_DISPLAY_NAMES[stopped.stage])}` : '';
    return journey.closedAt
      ? `Déclaré infructueux le ${day(journey.closedAt)}${at}${age(journey.closedAt)}`
      : `Déclaré infructueux${at}`;
  }
  if (journey.closed) {
    return journey.closedAt ? `Clôturé le ${day(journey.closedAt)}${age(journey.closedAt)}` : 'Dossier clôturé';
  }
  if (journey.contracted) {
    return journey.contractedAt
      ? `Contractualisé le ${day(journey.contractedAt)}${age(journey.contractedAt)}`
      : 'Contractualisé : tous les marchés ont leur ordre de service';
  }
  const parts = [
    journey.current
      ? `Étape ${journey.current.position} sur ${total}`
      : `${journey.doneCount} étapes sur ${total} terminées`,
  ];
  if (opened) parts.push(`ouvert le ${day(opened)} (${days(Math.max(0, differenceInCalendarDays(now, opened)))})`);
  return parts.join(' · ');
}

// Phases side by side once there is room; no sideways scrolling, which hid the later phases on small screens
const GRID: Record<number, string> = {
  1: '',
  2: 'md:grid-cols-2',
  3: 'md:grid-cols-3',
  4: 'md:grid-cols-2 xl:grid-cols-4',
};

export function LifecycleTracker({
  currentStage,
  history,
  variant = 'full',
  onSelectStage,
  now: nowProp,
  moves,
  collapsible = false,
  contracted = false,
  contractedAt,
}: LifecycleTrackerProps) {
  const now = useMemo(() => nowProp ?? new Date(), [nowProp]);
  const [open, setOpen] = useState(!collapsible);
  const contentId = useId();
  const journey = useMemo(
    () =>
      buildStageJourney(currentStage, history, now, moves, {
        contracted,
        at: contractedAt ? new Date(contractedAt) : null,
      }),
    [currentStage, history, now, moves, contracted, contractedAt]
  );

  // ─── COMPACT VARIANT ─────────────────────────────────────────────────
  if (variant === 'compact') {
    if (journey.contracted) {
      return (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground w-full overflow-hidden">
          <CheckCircle className="h-4 w-4 text-success shrink-0" aria-hidden="true" />
          <span className="font-semibold text-success truncate">Contractualisé</span>
        </div>
      );
    }
    if (journey.closed) {
      return (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground w-full overflow-hidden">
          {journey.unsuccessful ? (
            <>
              <XCircle className="h-4 w-4 text-destructive shrink-0" aria-hidden="true" />
              <span className="font-semibold text-destructive truncate">Infructueux</span>
            </>
          ) : (
            <>
              <CheckCircle className="h-4 w-4 text-success shrink-0" aria-hidden="true" />
              <span className="font-semibold text-success truncate">Terminé</span>
            </>
          )}
        </div>
      );
    }

    // Previous and next among the stages shown: past contractualisation, there is no "next" in the application
    const index = journey.stages.findIndex(s => s.stage === currentStage);
    const prevStage = index > 0 ? journey.stages[index - 1].stage : null;
    const nextStage = index >= 0 && index < journey.stages.length - 1 ? journey.stages[index + 1].stage : null;

    return (
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground w-full">
        {prevStage && (
          <>
            <CheckCircle className="h-3 w-3 text-success shrink-0" aria-hidden="true" />
            <span className="truncate">{STAGE_DISPLAY_NAMES[prevStage]}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </>
        )}
        <CircleDot className="h-3 w-3 text-primary shrink-0" aria-hidden="true" />
        <span className="font-semibold text-primary-text truncate">{STAGE_DISPLAY_NAMES[currentStage]}</span>
        {nextStage && (
          <>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <Circle className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{STAGE_DISPLAY_NAMES[nextStage]}</span>
          </>
        )}
      </div>
    );
  }

  // ─── FULL VARIANT ────────────────────────────────────────────────────
  const reworked = journey.stages.filter(s => s.visits.length > 1).length;

  return (
    <section aria-label="Détail des étapes du dossier" className="space-y-2">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
        <h2 className="text-base font-semibold">
          {collapsible ? (
            // the whole heading opens and closes it, not a small chevron (as the Dossier tab's sections)
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-md text-left hover:text-primary-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-expanded={open}
              aria-controls={contentId}
              onClick={() => setOpen(v => !v)}
            >
              <ChevronDown
                className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', !open && '-rotate-90')}
                aria-hidden="true"
              />
              Étapes du dossier
            </button>
          ) : (
            'Étapes du dossier'
          )}
        </h2>
        <p
          className={cn(
            'text-sm tabular-nums',
            journey.unsuccessful
              ? 'font-medium text-destructive'
              : journey.closed || journey.contracted
                ? 'font-medium text-success'
                : 'text-muted-foreground'
          )}
        >
          {summary(journey, now)}
        </p>
      </div>

      <div id={contentId} hidden={!open} className="space-y-2">
        <ol className={cn('grid gap-2', GRID[journey.phases.length] ?? 'md:grid-cols-2')}>
          {journey.phases.map((phase, index) => (
            <PhaseCard key={phase.title} phase={phase} index={index} journey={journey} onSelectStage={onSelectStage} />
          ))}
        </ol>

        {(reworked > 0 || onSelectStage || (journey.endsAtContracting && !journey.closed)) && (
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            {reworked > 0 && (
              <li className="flex items-start gap-2">
                <RotateCcw className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {reworked > 1 ? `${reworked} étapes ont été reprises` : 'Une étape a été reprise'} après un retour
                  pour corrections : les durées cumulent tous les passages.
                </span>
              </li>
            )}
            {onSelectStage && (
              <li className="flex items-start gap-2">
                <History className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Sélectionnez une étape pour voir les actions enregistrées dans l’historique.</span>
              </li>
            )}
            {journey.endsAtContracting && !journey.closed && (
              <li className="flex items-start gap-2">
                <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Le circuit SIGAO s’arrête à la contractualisation : l’exécution et le paiement sont suivis hors de
                  l’application.
                </span>
              </li>
            )}
          </ul>
        )}
      </div>
    </section>
  );
}
