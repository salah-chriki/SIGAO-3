/**
 * Configuration for required document types per project phase
 * Defines which document categories must be present before advancing to each phase
 */

import type { ProjectStage, DocumentCategory } from './types';
import { PROJECT_STAGES } from './organization';
import { isFlagOn } from './feature-flags';
import { requiredToSubmit } from './document-categories';

/**
 * Maps each project stage to required document categories
 * Empty array means no specific document requirements for that stage
 */
export const REQUIRED_DOCUMENTS_BY_STAGE: Record<ProjectStage, DocumentCategory[]> = {
  [PROJECT_STAGES.ELABORATION]: ['CPS', 'RC', 'Avis de l’appel d’offre'],
  [PROJECT_STAGES.VALIDATION_SM]: [],
  [PROJECT_STAGES.VALIDATION_CE]: [],
  [PROJECT_STAGES.VALIDATION_ESTIMATION_SB]: [],
  [PROJECT_STAGES.READY_FOR_PUBLICATION]: [],
  [PROJECT_STAGES.TENDERING]: [],
  [PROJECT_STAGES.AWARDING]: [],
  [PROJECT_STAGES.CONTRACTING]: [],
  [PROJECT_STAGES.EXECUTION]: [],
  [PROJECT_STAGES.RECEPTION]: [],
  [PROJECT_STAGES.LIQUIDATION]: [],
  [PROJECT_STAGES.CLOSED]: [],
};

/**
 * Get required documents for a given stage
 * @param stage - The project stage
 * @returns Array of required document categories
 */
export function getRequiredDocumentsForStage(stage: ProjectStage): DocumentCategory[] {
  // v2 (decision 4): the note is required too; the list then comes from lib/document-categories.ts
  if (isFlagOn('DAO_DOCUMENTS_V2')) return requiredToSubmit(stage);
  return REQUIRED_DOCUMENTS_BY_STAGE[stage] || [];
}

/**
 * Check if all required documents are present for a stage
 * @param stage - The project stage
 * @param documents - Array of documents or document categories to check
 * @returns true if all required document categories are present
 */
export function areAllRequiredDocumentsPresent(stage: ProjectStage, documents: any[] = []): boolean {
  const requiredCategories = getRequiredDocumentsForStage(stage);

  if (requiredCategories.length === 0) {
    return true; // No requirements for this stage
  }

  // Handle both document objects and category strings
  const documentCategories = new Set(
    documents.map(doc => (typeof doc === 'string' ? doc : doc.category)).filter(Boolean)
  );

  return requiredCategories.every(category => documentCategories.has(category));
}

/**
 * Get missing required documents for a stage
 * @param stage - The project stage
 * @param documents - Array of documents or document categories to check
 * @returns Array of missing required document categories
 */
export function getMissingRequiredDocuments(stage: ProjectStage, documents: any[] = []): DocumentCategory[] {
  const requiredCategories = getRequiredDocumentsForStage(stage);

  // Handle both document objects and category strings
  const documentCategories = new Set(
    documents.map(doc => (typeof doc === 'string' ? doc : doc.category)).filter(Boolean)
  );

  return requiredCategories.filter(category => !documentCategories.has(category));
}

/**
 * Configuration for which stages require the user to consult (download/view)
 * ALL existing documents before advancing.
 *
 * This is SEPARATE from REQUIRED_DOCUMENTS_BY_STAGE:
 * - REQUIRED_DOCUMENTS_BY_STAGE = which categories must be *uploaded/present*
 * - CONSULTATION_REQUIRED_BY_STAGE = must the user *download/view* documents before advancing
 *
 * When true, the user must have consulted every document in the project
 * (except documents they uploaded themselves).
 */
export const CONSULTATION_REQUIRED_BY_STAGE: Record<ProjectStage, boolean> = {
  [PROJECT_STAGES.ELABORATION]: false,
  [PROJECT_STAGES.VALIDATION_SM]: true,
  [PROJECT_STAGES.VALIDATION_CE]: true,
  [PROJECT_STAGES.VALIDATION_ESTIMATION_SB]: true,
  [PROJECT_STAGES.READY_FOR_PUBLICATION]: false,
  [PROJECT_STAGES.TENDERING]: false,
  [PROJECT_STAGES.AWARDING]: false,
  [PROJECT_STAGES.CONTRACTING]: false,
  [PROJECT_STAGES.EXECUTION]: false,
  [PROJECT_STAGES.RECEPTION]: false,
  [PROJECT_STAGES.LIQUIDATION]: false,
  [PROJECT_STAGES.CLOSED]: false,
};

/**
 * Check if consultation of all documents is required for a given stage
 * @param stage - The project stage
 * @returns true if the user must consult all documents before advancing
 */
export function isConsultationRequiredForStage(stage: ProjectStage): boolean {
  return CONSULTATION_REQUIRED_BY_STAGE[stage] ?? false;
}

/**
 * Configuration for WHICH document categories must be consulted (downloaded/viewed)
 * before advancing from a given stage.
 *
 * This refines CONSULTATION_REQUIRED_BY_STAGE: when consultation is required for a
 * stage, only documents in these categories block the transition — not every
 * document that happens to exist on the project. This prevents forward-looking
 * artifacts pre-uploaded on earlier stages (e.g. "Accord du DG", which is formally
 * recorded at publication) from blocking an unrelated gate.
 *
 * An empty array for a stage means "all documents must be consulted" (legacy
 * behavior) — used when consultation matters but the relevant set isn't scoped.
 */
export const CONSULTATION_DOCUMENTS_BY_STAGE: Record<ProjectStage, DocumentCategory[]> = {
  [PROJECT_STAGES.ELABORATION]: [],
  // SM validates the DAO substance for the CE — read the tender content, not the
  // DG authorization (which belongs to the publication stage).
  [PROJECT_STAGES.VALIDATION_SM]: ['CPS', 'RC', 'Note de présentation', 'Avis de l’appel d’offre'],
  [PROJECT_STAGES.VALIDATION_CE]: ['CPS', 'RC', 'Note de présentation', 'Avis de l’appel d’offre'],
  // SB validates the estimation — must read the tender content bearing the estimate.
  [PROJECT_STAGES.VALIDATION_ESTIMATION_SB]: ['CPS', 'RC', 'Note de présentation', 'Avis de l’appel d’offre'],
  [PROJECT_STAGES.READY_FOR_PUBLICATION]: [],
  [PROJECT_STAGES.TENDERING]: [],
  [PROJECT_STAGES.AWARDING]: [],
  [PROJECT_STAGES.CONTRACTING]: [],
  [PROJECT_STAGES.EXECUTION]: [],
  [PROJECT_STAGES.RECEPTION]: [],
  [PROJECT_STAGES.LIQUIDATION]: [],
  [PROJECT_STAGES.CLOSED]: [],
};

/**
 * Get the document categories that must be consulted before advancing from a stage.
 * An empty array means "all documents" (no category scoping for this stage).
 * @param stage - The project stage
 * @returns Array of document categories that gate the transition via consultation
 */
export function getConsultationDocumentsForStage(stage: ProjectStage): DocumentCategory[] {
  return CONSULTATION_DOCUMENTS_BY_STAGE[stage] ?? [];
}
