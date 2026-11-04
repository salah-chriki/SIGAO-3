'use client';

import { useMemo, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { HistoryEvent, ProjectStage } from '@/lib/types';
import { PROJECT_STAGES, STAGES, STAGE_DISPLAY_NAMES, isClosedUnsuccessful } from '@/lib/organization';
import { LifecycleTracker } from '@/components/shared/lifecycle-tracker';
import { PHASES } from '@/lib/lifecycle-phases';

type PhaseState = 'done' | 'current' | 'upcoming' | 'skipped';

const PHASE_STATE_TEXT: Record<PhaseState, string> = {
  done: 'terminée',
  current: 'en cours',
  upcoming: 'à venir',
  skipped: 'non atteinte',
};

/**
 * The dossier's progress in one row: the 4 phases, the current one naming its stage ("Étape 7 sur 12"), and the
 * full stage-by-stage tracker behind a disclosure. Fits any width without scrolling sideways.
 */
export function StageProgress({ currentStage, history }: { currentStage: ProjectStage; history: HistoryEvent[] }) {
  const [detailOpen, setDetailOpen] = useState(false);
  const unsuccessful = currentStage === PROJECT_STAGES.CLOSED && isClosedUnsuccessful(history);
  const currentIndex = STAGES.indexOf(currentStage);

  // For an unsuccessful tender, the last stage the dossier really reached (CLOSED itself is recorded at the end)
  const lastReachedIndex = useMemo(() => {
    if (!unsuccessful) return currentIndex;
    const reached = new Set(history.map(event => event.stage).filter(Boolean));
    let last = 0;
    STAGES.forEach((stage, index) => {
      if (stage !== PROJECT_STAGES.CLOSED && reached.has(stage)) last = index;
    });
    return last;
  }, [unsuccessful, history, currentIndex]);

  const finished = currentStage === PROJECT_STAGES.CLOSED;
  // The visible step count leaves out CLOSED, which is the end state rather than a step
  const stepCount = STAGES.length - 1;

  const phases = PHASES.map(phase => {
    const indices = phase.stages.map(stage => STAGES.indexOf(stage));
    const first = Math.min(...indices);
    const last = Math.max(...indices);
    let state: PhaseState;
    if (unsuccessful) state = first > lastReachedIndex ? 'skipped' : 'done';
    else if (finished || last < currentIndex) state = 'done';
    else if (first <= currentIndex) state = 'current';
    else state = 'upcoming';
    return { ...phase, state };
  });

  return (
    <div className="space-y-3">
      <ol aria-label="Avancement du dossier" className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {phases.map((phase, index) => (
          <li
            key={phase.title}
            aria-current={phase.state === 'current' ? 'step' : undefined}
            className={cn(
              'flex min-w-0 flex-col gap-1 rounded-md border px-3 py-2',
              phase.state === 'current' && 'border-primary bg-primary/5',
              phase.state === 'done' && 'border-success/40 bg-success/5',
              phase.state === 'skipped' && 'border-destructive/30 bg-destructive/5',
              phase.state === 'upcoming' && 'border-dashed text-muted-foreground'
            )}
          >
            <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <span
                aria-hidden="true"
                className={cn(
                  'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px]',
                  phase.state === 'done' && 'border-success bg-success text-success-foreground',
                  phase.state === 'current' && 'border-primary bg-primary text-primary-foreground',
                  phase.state === 'skipped' && 'border-destructive text-destructive'
                )}
              >
                {phase.state === 'done' ? (
                  <Check className="h-3 w-3" />
                ) : phase.state === 'skipped' ? (
                  <X className="h-3 w-3" />
                ) : (
                  index + 1
                )}
              </span>
              <span className="truncate">Phase {index + 1}</span>
              <span className="sr-only">, {PHASE_STATE_TEXT[phase.state]}</span>
            </span>
            <span className={cn('text-sm font-semibold leading-snug', phase.state === 'current' && 'text-primary')}>
              {phase.title}
            </span>
            {phase.state === 'current' && (
              <span className="text-xs text-foreground">
                Étape {currentIndex + 1} sur {stepCount} : {STAGE_DISPLAY_NAMES[currentStage]}
              </span>
            )}
          </li>
        ))}
      </ol>
      {finished && (
        <p className={cn('text-sm font-medium', unsuccessful ? 'text-destructive' : 'text-success')}>
          {unsuccessful ? "Appel d'offres déclaré infructueux : dossier clôturé." : 'Dossier terminé et clôturé.'}
        </p>
      )}
      <details className="group" onToggle={event => setDetailOpen(event.currentTarget.open)}>
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-md text-sm font-medium text-primary hover:underline [&::-webkit-details-marker]:hidden">
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
          Voir le détail des étapes
        </summary>
        {/* Remounted when opened: hidden, it has no layout, so it measures itself and scrolls to the current phase then */}
        <div className="mt-3">
          <LifecycleTracker
            key={detailOpen ? 'open' : 'closed'}
            currentStage={currentStage}
            history={history}
            variant="full"
          />
        </div>
      </details>
    </div>
  );
}
