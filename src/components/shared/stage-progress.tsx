'use client';

import { cn } from '@/lib/utils';
import type { HistoryEvent, ProjectStage } from '@/lib/types';
import { PROJECT_STAGES, isClosedUnsuccessful } from '@/lib/organization';
import { LifecycleTracker } from '@/components/shared/lifecycle-tracker';

/** The dossier's progress: the stage-by-stage tracker, and how it ended once closed. */
export function StageProgress({ currentStage, history }: { currentStage: ProjectStage; history: HistoryEvent[] }) {
  const finished = currentStage === PROJECT_STAGES.CLOSED;
  const unsuccessful = finished && isClosedUnsuccessful(history);

  return (
    <div className="space-y-3">
      <LifecycleTracker currentStage={currentStage} history={history} variant="full" />
      {finished && (
        <p className={cn('text-sm font-medium', unsuccessful ? 'text-destructive' : 'text-success')}>
          {unsuccessful ? "Appel d'offres déclaré infructueux : dossier clôturé." : 'Dossier terminé et clôturé.'}
        </p>
      )}
    </div>
  );
}
