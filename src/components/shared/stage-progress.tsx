'use client';

import type { HistoryEvent, ProjectStage } from '@/lib/types';
import { LifecycleTracker } from '@/components/shared/lifecycle-tracker';
import type { JourneyStep } from '@/lib/follow-up';
import { useJourney } from '@/components/shared/journey-context';

/**
 * The dossier's progress card on the DAO page: the stage-by-stage tracker. Its header says how the dossier ended once
 * closed. `onSelectStage` (when the user can read the history) opens the actions recorded at a stage.
 */
export function StageProgress({
  currentStage,
  history,
  onSelectStage,
  moves,
  collapsible,
  contracted,
}: {
  currentStage: ProjectStage;
  history: HistoryEvent[];
  onSelectStage?: (stage: ProjectStage) => void;
  /** The server-recorded stage moves (GET projects/{id}/journey), when loaded */
  moves?: JourneyStep[];
  /** Folded to its heading and summary until opened (the DAO page: the task comes first) */
  collapsible?: boolean;
  /** « Contractualisé » by the markets (lib/dao-follow-up isContracted), until the journey's follow-up says it */
  contracted?: boolean;
}) {
  // inside the DAO page, the recorded moves of its journey
  const journey = useJourney();
  return (
    <LifecycleTracker
      currentStage={currentStage}
      history={history}
      variant="full"
      onSelectStage={onSelectStage}
      moves={moves ?? journey?.steps}
      collapsible={collapsible}
      contracted={journey?.followUp.contracted ?? contracted}
      contractedAt={journey?.followUp.contractedAt}
    />
  );
}
