import type { ProjectStage } from './types';
import type { VariantProps } from 'class-variance-authority';
import { badgeVariants } from '@/components/ui/badge';

export const PROJECT_STAGES = {
  ELABORATION: 'ELABORATION',
  VALIDATION_SM: 'VALIDATION_SM',
  VALIDATION_CE: 'VALIDATION_CE',
  VALIDATION_ESTIMATION_SB: 'VALIDATION_ESTIMATION_SB',
  READY_FOR_PUBLICATION: 'READY_FOR_PUBLICATION',
  TENDERING: 'TENDERING',
  AWARDING: 'AWARDING',
  CONTRACTING: 'CONTRACTING',
  EXECUTION: 'EXECUTION',
  RECEPTION: 'RECEPTION',
  LIQUIDATION: 'LIQUIDATION',
  CLOSED: 'CLOSED',
} as const;

export const STAGES: ProjectStage[] = Object.values(PROJECT_STAGES);

export const STAGE_DISPLAY_NAMES: Record<ProjectStage, string> = {
  [PROJECT_STAGES.ELABORATION]: 'Élaboration',
  [PROJECT_STAGES.VALIDATION_SM]: 'Validation SM',
  [PROJECT_STAGES.VALIDATION_CE]: 'Validation CE',
  [PROJECT_STAGES.VALIDATION_ESTIMATION_SB]: 'Validation estimation SB',
  [PROJECT_STAGES.READY_FOR_PUBLICATION]: 'Prêt pour publication',
  [PROJECT_STAGES.TENDERING]: 'Appel d’offres',
  [PROJECT_STAGES.AWARDING]: 'Attribution',
  [PROJECT_STAGES.CONTRACTING]: 'Contractualisation',
  [PROJECT_STAGES.EXECUTION]: 'Exécution',
  [PROJECT_STAGES.RECEPTION]: 'Réception',
  [PROJECT_STAGES.LIQUIDATION]: 'Liquidation',
  [PROJECT_STAGES.CLOSED]: 'Clôturé',
};

// Same meaning as stageTones in components/ui/status-badge.tsx (prefer <StageBadge>): draft = neutral, waiting for a
// validation = pending (warning tint), in progress = info, closed = success.
export const stageVariantMap: Record<ProjectStage, VariantProps<typeof badgeVariants>['variant']> = {
  [PROJECT_STAGES.ELABORATION]: 'secondary',
  [PROJECT_STAGES.VALIDATION_SM]: 'warning',
  [PROJECT_STAGES.VALIDATION_CE]: 'warning',
  [PROJECT_STAGES.VALIDATION_ESTIMATION_SB]: 'warning',
  [PROJECT_STAGES.READY_FOR_PUBLICATION]: 'default',
  [PROJECT_STAGES.TENDERING]: 'default',
  [PROJECT_STAGES.AWARDING]: 'default',
  [PROJECT_STAGES.CONTRACTING]: 'default',
  [PROJECT_STAGES.EXECUTION]: 'default',
  [PROJECT_STAGES.RECEPTION]: 'default',
  [PROJECT_STAGES.LIQUIDATION]: 'default',
  [PROJECT_STAGES.CLOSED]: 'success',
};

// History Actions
export const HISTORY_ACTIONS = {
  DAO_CREATED: 'DAO_CREATED',
  DAO_DRAFT_SAVED: 'DAO_DRAFT_SAVED',
  DAO_SUBMITTED_SM: 'DAO_SUBMITTED_SM',
  DAO_RETURNED_TO_ST: 'DAO_RETURNED_TO_ST',
  DAO_SENT_TO_CE: 'DAO_SENT_TO_CE',
  DAO_REVISION_REQUEST_CE: 'DAO_REVISION_REQUEST_CE',
  DAO_VALIDATED_CE: 'DAO_VALIDATED_CE',
  DAO_ESTIMATION_VALIDATED_SB: 'DAO_ESTIMATION_VALIDATED_SB',
  DAO_ESTIMATION_REJECTED_SB: 'DAO_ESTIMATION_REJECTED_SB',
  DAO_SIGNED_SM: 'DAO_SIGNED_SM',
  TENDER_PUBLISHED: 'TENDER_PUBLISHED',
  DAO_TRANSMITTED_COMMISSION: 'DAO_TRANSMITTED_COMMISSION',
  BIDDING_CLOSED_OPENING_PLIS: 'BIDDING_CLOSED_OPENING_PLIS',
  MANUAL_BID_ADDED: 'MANUAL_BID_ADDED',
  TENDER_UNSUCCESSFUL: 'TENDER_UNSUCCESSFUL',
  DEFINITIVE_JUDGEMENT: 'DEFINITIVE_JUDGEMENT',
  AWARD_NOTIFICATION: 'AWARD_NOTIFICATION',
  MARKET_ESTABLISHMENT: 'MARKET_ESTABLISHMENT',
  CONTRACT_SIGNED_ST: 'CONTRACT_SIGNED_ST',
  MARKET_SIGNED_HOLDER: 'MARKET_SIGNED_HOLDER',
  BUDGET_APPROVED: 'BUDGET_APPROVED',
  BUDGET_REJECTED: 'BUDGET_REJECTED',
  MARKET_APPROVED_SM: 'MARKET_APPROVED_SM',
  MARKET_VISA_SM: 'MARKET_VISA_SM',
  APPROVAL_NOTIFIED_PROVIDER: 'APPROVAL_NOTIFIED_PROVIDER',
  MARKET_HANDOVER_CONFIRMED: 'MARKET_HANDOVER_CONFIRMED',
  FINAL_GUARANTEE_CONFIRMED: 'FINAL_GUARANTEE_CONFIRMED',
  SERVICE_ORDER_ISSUED: 'SERVICE_ORDER_ISSUED',
  EXECUTION_SUSPENSION_REQUEST: 'EXECUTION_SUSPENSION_REQUEST',
  EXECUTION_STOP_ORDER: 'EXECUTION_STOP_ORDER',
  EXECUTION_RESUME_ORDER: 'EXECUTION_RESUME_ORDER',
  EXECUTION_TERMINATION_REQUEST: 'EXECUTION_TERMINATION_REQUEST',
  MISE_EN_DEMEURE: 'MISE_EN_DEMEURE',
  RECEPTION_REQUESTED: 'RECEPTION_REQUESTED',
  RECEPTION_COMMISSION_DESIGNATED: 'RECEPTION_COMMISSION_DESIGNATED',
  PROVISIONAL_RECEPTION_VALIDATED: 'PROVISIONAL_RECEPTION_VALIDATED',
  PROVISIONAL_RECEPTION_REJECTED: 'PROVISIONAL_RECEPTION_REJECTED',
  INVOICE_CERTIFIED: 'INVOICE_CERTIFIED',
  PAYMENT_FILE_SENT_TO_SOR: 'PAYMENT_FILE_SENT_TO_SOR',
  PAYMENT_FILE_RESUBMITTED_TO_SOR: 'PAYMENT_FILE_RESUBMITTED_TO_SOR',
  PAYMENT_FILE_REJECTED_SOR: 'PAYMENT_FILE_REJECTED_SOR',
  PAYMENT_FILE_VALIDATED_SOR: 'PAYMENT_FILE_VALIDATED_SOR',
  PAYMENT_REJECTED_TP: 'PAYMENT_REJECTED_TP',
  PAYMENT_VALIDATED_TP: 'PAYMENT_VALIDATED_TP',
  PAYMENT_CORRECTIONS_SUBMITTED: 'PAYMENT_CORRECTIONS_SUBMITTED',
  DEFINITIVE_RECEPTION: 'DEFINITIVE_RECEPTION',
  // Coded since audit R9 (these used to be written as free text; the sentence now goes in `details`)
  LOT_AWARDED: 'LOT_AWARDED',
  LOT_AWARD_UPDATED: 'LOT_AWARD_UPDATED',
  LOT_UNSUCCESSFUL: 'LOT_UNSUCCESSFUL',
  PASS_TO_CONTRACTING: 'PASS_TO_CONTRACTING',
  SB_COMMENT_ADDED: 'SB_COMMENT_ADDED',
  // Publication decided by the SM although the SB's latest estimation verdict was a réserve (audit R6)
  TENDER_PUBLISHED_OVER_SB_RESERVE: 'TENDER_PUBLISHED_OVER_SB_RESERVE',
} as const;

/**
 * Full name of the CE role, used wherever the UI spells it out: the Contrôleur d'État (confirmed by the
 * business on 2026-11-01; the application had also called it "Commission d'Évaluation"). Masculine:
 * sentences use "au", "du", "par le" (audit R9).
 */
export const CE_FULL_NAME = "Contrôleur d’État";

export const HISTORY_ACTION_DISPLAY_NAMES: Record<keyof typeof HISTORY_ACTIONS, string> = {
  [HISTORY_ACTIONS.DAO_CREATED]: "DAO créé et en cours d’élaboration",
  [HISTORY_ACTIONS.DAO_DRAFT_SAVED]: 'Brouillon du DAO enregistré',
  [HISTORY_ACTIONS.DAO_SUBMITTED_SM]: 'DAO soumis pour validation SM',
  [HISTORY_ACTIONS.DAO_RETURNED_TO_ST]: 'Retourné au ST pour corrections',
  [HISTORY_ACTIONS.DAO_SENT_TO_CE]: "Appel d’offres transmis au CE pour validation",
  [HISTORY_ACTIONS.DAO_REVISION_REQUEST_CE]: 'Demande de révision (CE)',
  [HISTORY_ACTIONS.DAO_VALIDATED_CE]:
    "Appel d’offres validé par le CE. Transmis au SB pour validation de l’estimation.",
  [HISTORY_ACTIONS.DAO_ESTIMATION_VALIDATED_SB]:
    "Estimation de l’appel d’offres validée par le SB. Transmis au SM pour publication.",
  [HISTORY_ACTIONS.DAO_ESTIMATION_REJECTED_SB]: "Réserve du SB sur l’estimation. Transmis au SM pour décision.",
  [HISTORY_ACTIONS.DAO_TRANSMITTED_COMMISSION]: "l’appel d’offres transmis à la commission d’Appel d’Offres",
  [HISTORY_ACTIONS.DAO_SIGNED_SM]: "Signature de l’appel d’offres",
  [HISTORY_ACTIONS.TENDER_PUBLISHED]: 'Projet AO publié',
  [HISTORY_ACTIONS.BIDDING_CLOSED_OPENING_PLIS]: 'Ouverture des plis',
  [HISTORY_ACTIONS.MANUAL_BID_ADDED]: 'Soumission ajoutée manuellement',
  [HISTORY_ACTIONS.TENDER_UNSUCCESSFUL]: "Déclaration d’infructuosité",
  [HISTORY_ACTIONS.DEFINITIVE_JUDGEMENT]: 'Jugement définitif',
  [HISTORY_ACTIONS.AWARD_NOTIFICATION]: 'Information de l’attributaire',
  [HISTORY_ACTIONS.MARKET_ESTABLISHMENT]: 'Etablissement du marché',
  [HISTORY_ACTIONS.CONTRACT_SIGNED_ST]: 'Contrat signé (Signature Technique)',
  [HISTORY_ACTIONS.MARKET_SIGNED_HOLDER]: 'Signature du titulaire',
  [HISTORY_ACTIONS.BUDGET_APPROVED]: 'Engagement budgétaire approuvé',
  [HISTORY_ACTIONS.BUDGET_REJECTED]: 'Engagement budgétaire rejeté',
  [HISTORY_ACTIONS.MARKET_APPROVED_SM]: 'Approbation du marché',
  [HISTORY_ACTIONS.MARKET_VISA_SM]: 'Visa du marché',
  [HISTORY_ACTIONS.APPROVAL_NOTIFIED_PROVIDER]: 'Notification de l’approbation du marché au titulaire',
  [HISTORY_ACTIONS.MARKET_HANDOVER_CONFIRMED]: 'Remise du marché au prestataire confirmée',
  [HISTORY_ACTIONS.FINAL_GUARANTEE_CONFIRMED]: 'Dépôt de la caution définitive confirmé',
  [HISTORY_ACTIONS.SERVICE_ORDER_ISSUED]: 'Information de la notification OS',
  [HISTORY_ACTIONS.EXECUTION_SUSPENSION_REQUEST]: "Demande de suspendre l’exécution des prestations",
  [HISTORY_ACTIONS.EXECUTION_STOP_ORDER]: "Transmission de l’Ordre d’arrêt",
  [HISTORY_ACTIONS.EXECUTION_RESUME_ORDER]: "Transmission de l’Ordre de reprise",
  [HISTORY_ACTIONS.EXECUTION_TERMINATION_REQUEST]: 'Demande de résiliation',
  [HISTORY_ACTIONS.MISE_EN_DEMEURE]: 'Élaboration de la lettre de mise en demeure',
  [HISTORY_ACTIONS.RECEPTION_REQUESTED]: 'Demande de réception des prestations',
  [HISTORY_ACTIONS.RECEPTION_COMMISSION_DESIGNATED]: 'Désignation de commission de réception',
  [HISTORY_ACTIONS.PROVISIONAL_RECEPTION_VALIDATED]: 'Réception des prestations (validé)',
  [HISTORY_ACTIONS.PROVISIONAL_RECEPTION_REJECTED]: 'Réception des prestations (Non validé)',
  [HISTORY_ACTIONS.INVOICE_CERTIFIED]: 'Certification de la facture',
  [HISTORY_ACTIONS.PAYMENT_FILE_SENT_TO_SOR]: 'Dossier de paiement transmis au SOR',
  [HISTORY_ACTIONS.PAYMENT_FILE_RESUBMITTED_TO_SOR]: 'Dossier de paiement corrigé et resoumis au SOR',
  [HISTORY_ACTIONS.PAYMENT_FILE_REJECTED_SOR]: 'Dossier de paiement rejeté par le SOR',
  [HISTORY_ACTIONS.PAYMENT_FILE_VALIDATED_SOR]: 'Dossier de paiement validé et transmis au TP',
  [HISTORY_ACTIONS.PAYMENT_REJECTED_TP]: 'Dossier de paiement rejeté par le TP',
  [HISTORY_ACTIONS.PAYMENT_VALIDATED_TP]: 'Paiement validé et signé',
  [HISTORY_ACTIONS.PAYMENT_CORRECTIONS_SUBMITTED]: 'Corrections du dossier de paiement soumises',
  [HISTORY_ACTIONS.DEFINITIVE_RECEPTION]: 'Réception définitive',
  [HISTORY_ACTIONS.LOT_AWARDED]: "Attribution d’un lot",
  [HISTORY_ACTIONS.LOT_AWARD_UPDATED]: "Attribution d’un lot corrigée",
  [HISTORY_ACTIONS.LOT_UNSUCCESSFUL]: 'Lot déclaré infructueux',
  [HISTORY_ACTIONS.PASS_TO_CONTRACTING]: 'Passage à la contractualisation',
  [HISTORY_ACTIONS.SB_COMMENT_ADDED]: 'Commentaire du SB',
  [HISTORY_ACTIONS.TENDER_PUBLISHED_OVER_SB_RESERVE]: 'Publication malgré la réserve du SB',
};

/** A CLOSED dossier that was closed by a declaration of infructuosité rather than by completion. */
export function isClosedUnsuccessful(history: { action: string }[] | undefined): boolean {
  return !!history?.some(h => h.action.startsWith(HISTORY_ACTIONS.TENDER_UNSUCCESSFUL));
}
