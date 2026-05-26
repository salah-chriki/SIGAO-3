/**
 * Configuration for required document types per project phase
 * Defines which document categories must be present before advancing to each phase
 */

import type { ProjectStage, DocumentCategory } from './types';
import { PROJECT_STAGES } from './organization';

/**
 * Maps each project stage to required document categories
 * Empty array means no specific document requirements for that stage
 */
export const REQUIRED_DOCUMENTS_BY_STAGE: Record<ProjectStage, DocumentCategory[]> = {
  [PROJECT_STAGES.ELABORATION]: [
    'CPS',
    'RC',
    "Avis de l’appel d’offre",
  ],
  [PROJECT_STAGES.VALIDATION_SM]: [],
  [PROJECT_STAGES.VALIDATION_CE]: [],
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
  return REQUIRED_DOCUMENTS_BY_STAGE[stage] || [];
}

/**
 * Check if all required documents are present for a stage
 * @param stage - The project stage
 * @param documents - Array of documents or document categories to check
 * @returns true if all required document categories are present
 */
export function areAllRequiredDocumentsPresent(
  stage: ProjectStage,
  documents: any[] = []
): boolean {
  const requiredCategories = getRequiredDocumentsForStage(stage);

  if (requiredCategories.length === 0) {
    return true; // No requirements for this stage
  }

  // Handle both document objects and category strings
  const documentCategories = new Set(
    documents.map(doc => typeof doc === 'string' ? doc : doc.category).filter(Boolean)
  );

  return requiredCategories.every(category => documentCategories.has(category));
}

/**
 * Get missing required documents for a stage
 * @param stage - The project stage
 * @param documents - Array of documents or document categories to check
 * @returns Array of missing required document categories
 */
export function getMissingRequiredDocuments(
  stage: ProjectStage,
  documents: any[] = []
): DocumentCategory[] {
  const requiredCategories = getRequiredDocumentsForStage(stage);

  // Handle both document objects and category strings
  const documentCategories = new Set(
    documents.map(doc => typeof doc === 'string' ? doc : doc.category).filter(Boolean)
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
