import type { ProjectStage } from '@/lib/types';
import { PROJECT_STAGES } from '@/lib/organization';

/**
 * The 4 macro-phases of the project lifecycle, used by the stage journey (lib/stage-journey) and its tracker. Phases 3
 * and 4 are shown only for a dossier that went past contractualisation, where the application workflow stops.
 * Each phase groups several sequential stages. Phases are not colour-coded: the tracker shows the state of a phase
 * (current = primary, done = check icons, skipped = danger), so a colour always means the same thing.
 *
 * Phase 1: Préparation        → ELABORATION → READY_FOR_PUBLICATION
 * Phase 2: Passation du marché→ TENDERING → CONTRACTING
 * Phase 3: Exécution          → EXECUTION → RECEPTION
 * Phase 4: Paiement & clôture → LIQUIDATION → CLOSED
 */
export const PHASES: {
  title: string;
  stages: ProjectStage[];
  /**
   * The phase's id in the /daos stage filter (SIGAO-API DaoFollowUp.PhaseStages holds the same stages: change both)
   * and its short name there. Only the phases of SIGAO's circuit have one.
   */
  filter?: { value: 'PHASE_PREPARATION' | 'PHASE_PASSATION'; label: string };
}[] = [
  {
    title: 'Préparation de l’appel d’offres',
    filter: { value: 'PHASE_PREPARATION', label: 'Préparation' },
    stages: [
      PROJECT_STAGES.ELABORATION,
      PROJECT_STAGES.VALIDATION_SM,
      PROJECT_STAGES.VALIDATION_CE,
      PROJECT_STAGES.VALIDATION_ESTIMATION_SB,
      PROJECT_STAGES.READY_FOR_PUBLICATION,
    ],
  },
  {
    title: 'Passation du marché',
    filter: { value: 'PHASE_PASSATION', label: 'Passation' },
    stages: [PROJECT_STAGES.TENDERING, PROJECT_STAGES.AWARDING, PROJECT_STAGES.CONTRACTING],
  },
  {
    title: 'Exécution',
    stages: [PROJECT_STAGES.EXECUTION, PROJECT_STAGES.RECEPTION],
  },
  {
    title: 'Paiement & clôture',
    stages: [PROJECT_STAGES.LIQUIDATION, PROJECT_STAGES.CLOSED],
  },
];
