/**
 * @file LifecycleTracker — Visual stepper component for project lifecycle.
 *
 * Displays the progression of an "Appel d'Offres" project through its stages,
 * grouped into 4 phases. Supports two rendering modes:
 *   - `full`    → 4 horizontal cards, one per phase, each listing its sub-stages.
 *   - `compact` → Single-line summary (previous → current → next stage).
 *
 * Special behaviour:
 *   When a project is declared "infructueux" (unsuccessful), stages that were
 *   never reached are shown with red ✗ icons instead of green ✓ icons.
 *
 * Used in:
 *   - `stage-progress.tsx` (full variant — the progress card on the DAO page)
 *   - `project-card.tsx`   (compact variant — dashboard card footer)
 */

'use client';

import { cn } from '@/lib/utils';
import type { ProjectStage, HistoryEvent } from '@/lib/types';
import { CheckCircle, CircleDotDashed, Circle, ChevronRight, XCircle } from 'lucide-react';
import React, { useEffect, useMemo, useRef } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { STAGES, STAGE_DISPLAY_NAMES, PROJECT_STAGES, HISTORY_ACTIONS } from '@/lib/organization';
import { PHASES } from '@/lib/lifecycle-phases';

/**
 * Props for the LifecycleTracker component.
 * @property currentStage - The project's current stage (e.g. "AWARDING", "CLOSED").
 * @property history      - Array of history events, each containing an action, stage, and dates.
 * @property variant      - Rendering mode: 'full' (4-card stepper) or 'compact' (single-line).
 */
interface LifecycleTrackerProps {
  currentStage: ProjectStage;
  history: HistoryEvent[];
  variant?: 'full' | 'compact';
}

export function LifecycleTracker({ currentStage, history, variant = 'full' }: LifecycleTrackerProps) {
  const currentStageIndex = STAGES.indexOf(currentStage);

  /**
   * Detect if the project was closed due to unsuccessful tender declaration.
   * True only when: stage is CLOSED *and* history contains a TENDER_UNSUCCESSFUL event.
   */
  const isUnsuccessful = useMemo(() => {
    return (
      currentStage === PROJECT_STAGES.CLOSED &&
      history.some(event => event.action === HISTORY_ACTIONS.TENDER_UNSUCCESSFUL)
    );
  }, [currentStage, history]);

  /**
   * For unsuccessful projects, determine the last stage that was genuinely reached
   * before the project was terminated.
   *
   * How it works:
   *  1. Collect all stage values present in the history into a Set (O(1) lookup).
   *  2. Walk through the ordered STAGES array.
   *  3. For each stage that appears in the history (excluding CLOSED itself),
   *     update lastIndex to that stage's position.
   *  4. The final lastIndex is the highest stage the project actually progressed to.
   *
   * CLOSED is excluded because the TENDER_UNSUCCESSFUL event is recorded with
   * stage: CLOSED — including it would set lastIndex to 10 (the max), making
   * every stage appear as "completed" which defeats the purpose.
   *
   * Example: history has stages [ELABORATION, VALIDATION_CE, TENDERING, AWARDING, CLOSED]
   *   → lastIndex = 5 (AWARDING)
   *   → stages 0–5 show green ✓, stages 6–10 show red ✗
   */
  const lastReachedStageIndex = useMemo(() => {
    if (!isUnsuccessful) return currentStageIndex;
    const stagesWithHistory = new Set(history.map(e => e.stage).filter(Boolean));
    let lastIndex = 0;
    STAGES.forEach((stage, index) => {
      if (stage !== PROJECT_STAGES.CLOSED && stagesWithHistory.has(stage)) {
        lastIndex = index;
      }
    });
    return lastIndex;
  }, [isUnsuccessful, history, currentStageIndex]);

  // Hooks stay above the compact variant's early return: moving them below made the number of hooks depend on
  // `variant`, and React threw when it changed on a mounted instance.
  // Builds a Map of stage → { start, end } dates from the history events.
  // Used to display date ranges under each phase card.
  const stageDates = useMemo(() => {
    const dates = new Map<ProjectStage, { start?: Date; end?: Date }>();
    history.forEach(event => {
      if (event.stage) {
        if (!dates.has(event.stage)) {
          dates.set(event.stage, {});
        }
        const entry = dates.get(event.stage)!;
        if (event.actionDate && !entry.start) {
          entry.start = new Date(event.actionDate);
        }
        if (event.endDate) {
          entry.end = new Date(event.endDate);
        }
      }
    });
    return dates;
  }, [history]);

  // The full variant scrolls sideways on narrow screens: bring the current phase into view, without moving the page
  const scrollerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroller = scrollerRef.current;
    const active = scroller?.querySelector<HTMLElement>('[data-active-phase="true"]');
    if (!scroller || !active) return;
    scroller.scrollLeft = active.offsetLeft - 8; // the scroller is `relative`, so this offset is inside it
  }, [currentStage, variant]);

  // ─── COMPACT VARIANT ─────────────────────────────────────────────────
  // Shows: [prev ✓] → [current ◎] → [next ○]
  // For completed/unsuccessful projects, shows a single status badge.
  if (variant === 'compact') {
    const prevStage = currentStageIndex > 0 ? STAGES[currentStageIndex - 1] : null;
    const nextStage = currentStageIndex < STAGES.length - 1 ? STAGES[currentStageIndex + 1] : null;

    const stageText = (stage: ProjectStage) => (stage === 'CLOSED' ? 'Terminé' : STAGE_DISPLAY_NAMES[stage]);
    const isCompleted = currentStage === 'CLOSED';

    if (isCompleted) {
      return (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground w-full overflow-hidden">
          {isUnsuccessful ? (
            <>
              <XCircle className="h-4 w-4 text-destructive shrink-0" />
              <span className="font-semibold text-destructive truncate">Infructueux</span>
            </>
          ) : (
            <>
              <CheckCircle className="h-4 w-4 text-success shrink-0" />
              <span className="font-semibold text-success truncate">{stageText(currentStage)}</span>
            </>
          )}
        </div>
      );
    }

    return (
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground w-full">
        {prevStage && (
          <>
            <CheckCircle className="h-3 w-3 text-success shrink-0" />
            <span className="truncate">{stageText(prevStage)}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </>
        )}
        <CircleDotDashed className="h-3 w-3 text-primary shrink-0" aria-hidden="true" />
        <span className="font-semibold text-primary-text truncate">{stageText(currentStage)}</span>
        {nextStage && (
          <>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <Circle className="h-3 w-3 shrink-0" />
            <span className="truncate">{stageText(nextStage)}</span>
          </>
        )}
      </div>
    );
  }

  // ─── FULL VARIANT ────────────────────────────────────────────────────
  return (
    <div
      ref={scrollerRef}
      role="region"
      aria-label="Détail des étapes du dossier"
      tabIndex={0}
      className="scrollbar-themed relative flex items-stretch justify-between gap-2 overflow-x-auto p-1 -mx-1"
    >
      {PHASES.map((phase, phaseIndex) => {
        const phaseStagesIndices = phase.stages.map(s => STAGES.indexOf(s));
        const isPhaseActive = phaseStagesIndices.includes(currentStageIndex);
        // ── Phase-level state ──
        // isPhaseActive:    the current stage belongs to this phase
        // isPhaseCompleted: all stages in this phase are behind the current (or reached) stage
        // isPhaseSkipped:   (unsuccessful only) the entire phase was never reached
        const isPhaseCompleted = isUnsuccessful
          ? Math.max(...phaseStagesIndices) <= lastReachedStageIndex
          : Math.max(...phaseStagesIndices) < currentStageIndex;
        const isPhaseSkipped = isUnsuccessful && Math.min(...phaseStagesIndices) > lastReachedStageIndex;

        const phaseDates = phase.stages
          .map(stage => stageDates.get(stage)?.start)
          .filter((date): date is Date => !!date);

        const phaseEndDates = phase.stages
          .map(stage => stageDates.get(stage)?.end)
          .filter((date): date is Date => !!date);

        let dateRange = '';
        if (phaseDates.length > 0) {
          const startDate = new Date(Math.min(...phaseDates.map(d => d.getTime())));
          dateRange = format(startDate, 'd MMM yyyy', { locale: fr });

          if (isPhaseCompleted && phaseEndDates.length > 0) {
            const endDate = new Date(Math.max(...phaseEndDates.map(d => d.getTime())));
            if (startDate.getTime() !== endDate.getTime()) {
              dateRange += ` - ${format(endDate, 'd MMM yyyy', { locale: fr })}`;
            }
          } else if (isPhaseActive) {
            dateRange += ` - en cours`;
          }
        }

        return (
          <React.Fragment key={phase.title}>
            <div
              data-active-phase={isPhaseActive ? 'true' : undefined}
              className={cn(
                'flex-1 min-w-56 rounded-lg border px-3 py-3',
                // One meaning per colour: the current phase is primary, a skipped one is danger, the rest stays neutral
                isPhaseSkipped
                  ? 'border-destructive-border bg-destructive-subtle'
                  : isPhaseActive
                    ? 'border-primary-border bg-primary-subtle'
                    : 'border-border bg-card'
              )}
            >
              <p
                className={cn(
                  'text-sm font-semibold leading-tight',
                  isPhaseSkipped
                    ? 'text-destructive'
                    : isPhaseActive
                      ? 'text-primary-text'
                      : isPhaseCompleted
                        ? 'text-foreground'
                        : 'text-muted-foreground'
                )}
              >
                {phase.title}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{dateRange || 'À venir'}</p>
              <ul className="mt-2 space-y-1">
                {phase.stages.map(stage => {
                  const stageIndex = STAGES.indexOf(stage);
                  // ── Stage-level state ──
                  // isCompleted: this stage was passed (green ✓)
                  // isActive:    this is the current in-progress stage (spinning ◎)
                  // isSkipped:   (unsuccessful only) this stage was never reached (red ✗)
                  const isCompleted = isUnsuccessful
                    ? stageIndex <= lastReachedStageIndex && stage !== PROJECT_STAGES.CLOSED
                    : stageIndex < currentStageIndex;
                  const isActive = !isUnsuccessful && stage === currentStage;
                  const isSkipped = isUnsuccessful && stageIndex > lastReachedStageIndex;
                  const stageEndDate = stageDates.get(stage)?.end;
                  const stageText =
                    stage === 'CLOSED' ? (isUnsuccessful ? 'Infructueux' : 'Terminé') : STAGE_DISPLAY_NAMES[stage];

                  const Icon = isSkipped ? XCircle : isActive ? CircleDotDashed : isCompleted ? CheckCircle : Circle;
                  const iconColor = isSkipped
                    ? 'text-destructive'
                    : isActive
                      ? 'text-primary'
                      : isCompleted
                        ? 'text-success'
                        : 'text-muted-foreground';
                  const textColor = isSkipped
                    ? 'text-destructive'
                    : isActive
                      ? 'text-primary-text font-semibold'
                      : !isCompleted
                        ? 'text-muted-foreground'
                        : '';

                  const stateText = isSkipped
                    ? 'non atteinte'
                    : isActive
                      ? 'en cours'
                      : isCompleted
                        ? 'terminée'
                        : 'à venir';

                  return (
                    <li
                      key={stage}
                      aria-current={isActive ? 'step' : undefined}
                      className="flex items-center justify-between gap-2 text-sm leading-5"
                    >
                      <div className={cn('flex min-w-0 items-center gap-2', textColor)}>
                        <Icon className={cn('h-3.5 w-3.5 shrink-0', iconColor)} aria-hidden="true" />
                        {stageText}
                        <span className="sr-only">, {stateText}</span>
                      </div>
                      {stageEndDate && isCompleted && (
                        <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                          {format(stageEndDate, 'd MMM yyyy', { locale: fr })}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
            {phaseIndex < PHASES.length - 1 && (
              <ChevronRight className="h-4 w-4 shrink-0 self-center text-muted-foreground" aria-hidden="true" />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
