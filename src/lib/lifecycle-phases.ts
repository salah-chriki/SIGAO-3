import type { ProjectStage } from '@/lib/types';
import { PROJECT_STAGES } from '@/lib/organization';

/**
 * The 4 macro-phases of the project lifecycle, shared by LifecycleTracker and StageProgress.
 * Each phase groups several sequential stages and has its own color theme.
 *
 * Phase 1: Préparation        → ELABORATION → READY_FOR_PUBLICATION
 * Phase 2: Passation Marché   → TENDERING → CONTRACTING
 * Phase 3: Exécution          → EXECUTION → RECEPTION
 * Phase 4: Paiement & Clôture → LIQUIDATION → CLOSED
 */
export const PHASES: {
  title: string;
  stages: ProjectStage[];
  colorClass: string;
  borderColorClass: string;
  textColorClass: string;
}[] = [
  {
    title: "Préparation de l'appel d'offres",
    stages: [
      PROJECT_STAGES.ELABORATION,
      PROJECT_STAGES.VALIDATION_SM,
      PROJECT_STAGES.VALIDATION_CE,
      PROJECT_STAGES.VALIDATION_ESTIMATION_SB,
      PROJECT_STAGES.READY_FOR_PUBLICATION,
    ],
    colorClass: 'bg-phase-preparation/5',
    borderColorClass: 'border-phase-preparation/50',
    textColorClass: 'text-phase-preparation',
  },
  {
    title: 'Passation Marché',
    stages: [PROJECT_STAGES.TENDERING, PROJECT_STAGES.AWARDING, PROJECT_STAGES.CONTRACTING],
    colorClass: 'bg-phase-passation/5',
    borderColorClass: 'border-phase-passation/50',
    textColorClass: 'text-phase-passation',
  },
  {
    title: 'Exécution',
    stages: [PROJECT_STAGES.EXECUTION, PROJECT_STAGES.RECEPTION],
    colorClass: 'bg-phase-execution/10',
    borderColorClass: 'border-phase-execution/50',
    textColorClass: 'text-phase-execution',
  },
  {
    title: 'Paiement & Clôture',
    stages: [PROJECT_STAGES.LIQUIDATION, PROJECT_STAGES.CLOSED],
    colorClass: 'bg-phase-payment/5',
    borderColorClass: 'border-phase-payment/50',
    textColorClass: 'text-phase-payment',
  },
];
