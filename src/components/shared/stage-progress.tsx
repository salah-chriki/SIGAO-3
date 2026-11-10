'use client';

import type { HistoryEvent, ProjectStage } from '@/lib/types';
import { LifecycleTracker } from '@/components/shared/lifecycle-tracker';

/**
 * The dossier's progress card on the DAO page: the stage-by-stage tracker. Its header says how the dossier ended once
 * closed. `onSelectStage` (when the user can read the history) opens the actions recorded at a stage.
 */
export function StageProgress({
  currentStage,
  history,
  onSelectStage,
}: {
  currentStage: ProjectStage;
  history: HistoryEvent[];
  onSelectStage?: (stage: ProjectStage) => void;
}) {
  return (
    <LifecycleTracker currentStage={currentStage} history={history} variant="full" onSelectStage={onSelectStage} />
  );
}
