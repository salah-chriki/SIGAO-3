/**
 * Gating utilities for phase transitions based on document requirements
 * Ensures users have reviewed all required documents before advancing phases
 */

import type { Document, ProjectStage } from '@/lib/types';
import { getRequiredDocumentsForStage, areAllRequiredDocumentsPresent } from './required-documents-config';
import type { DocumentValidationStatus } from '@/hooks/useDocumentValidation';

export interface PhaseGatingCheck {
  canAdvance: boolean;
  reason?: string;
  missingDocuments: string[];
  unconsuledDocuments: string[];
  rejectedDocuments: string[];
}

/**
 * Check if a phase transition is allowed based on document requirements
 * @param documents - Array of documents in the project
 * @param currentStage - The current project stage
 * @param consuledDocumentIds - Set of document IDs that have been consulted by user
 * @param validationStatus - Optional map of document validation statuses
 * @returns Gating check result with details
 */
export function checkPhaseGating(
  documents: Document[],
  currentStage: ProjectStage,
  consuledDocumentIds: Set<string>,
  validationStatus?: Map<string, DocumentValidationStatus>,
  currentUserId?: string
): PhaseGatingCheck {
  const requiredCategories = getRequiredDocumentsForStage(currentStage);

  // If no requirements for this stage, allow advance
  if (requiredCategories.length === 0) {
    return {
      canAdvance: true,
      missingDocuments: [],
      unconsuledDocuments: [],
      rejectedDocuments: [],
    };
  }

  // Check if all required documents are present
  const hasAllDocuments = areAllRequiredDocumentsPresent(currentStage, documents);

  if (!hasAllDocuments) {
    const missingDocs = requiredCategories.filter(
      cat => !documents.some(d => d.category === cat)
    );
    return {
      canAdvance: false,
      reason: `Documents manquants: ${missingDocs.join(', ')}`,
      missingDocuments: missingDocs,
      unconsuledDocuments: [],
      rejectedDocuments: [],
    };
  }

  // Check if any required documents have been rejected
  if (validationStatus) {
    const rejectedDocs = requiredCategories
      .map(cat => documents.find(d => d.category === cat))
      .filter((doc): doc is Document => !!doc)
      .filter(doc => validationStatus.get(doc.id || doc.name || '') === 'rejected')
      .map(doc => doc.name || 'Unknown');

    if (rejectedDocs.length > 0) {
      return {
        canAdvance: false,
        reason: `Documents rejetés: ${rejectedDocs.join(', ')}. Veuillez corriger ou remplacer ces documents.`,
        missingDocuments: [],
        unconsuledDocuments: [],
        rejectedDocuments: rejectedDocs,
      };
    }
  }

  // Check if all required documents have been consulted
  // Users do not need to consult documents they uploaded themselves
  const unconsuledDocs = requiredCategories
    .map(cat => documents.find(d => d.category === cat))
    .filter((doc): doc is Document => !!doc)
    .filter(doc => !consuledDocumentIds.has(doc.id || doc.name || '') && doc.uploadedBy !== currentUserId)
    .map(doc => doc.name || 'Unknown');

  if (unconsuledDocs.length > 0) {
    return {
      canAdvance: false,
      reason: `Veuillez consulter tous les documents requis avant de continuer. Documents non lus: ${unconsuledDocs.join(', ')}`,
      missingDocuments: [],
      unconsuledDocuments: unconsuledDocs,
      rejectedDocuments: [],
    };
  }

  return {
    canAdvance: true,
    missingDocuments: [],
    unconsuledDocuments: [],
    rejectedDocuments: [],
  };
}

/**
 * Get a user-friendly message for why a phase transition is blocked
 * @param gatingCheck - The gating check result
 * @returns User-friendly error message
 */
export function getPhaseGatingErrorMessage(gatingCheck: PhaseGatingCheck): string {
  if (gatingCheck.canAdvance) {
    return '';
  }

  if (gatingCheck.missingDocuments.length > 0) {
    return `Veuillez ajouter les documents manquants: ${gatingCheck.missingDocuments.join(', ')} avant de continuer à l'étape suivante.`;
  }

  if (gatingCheck.rejectedDocuments.length > 0) {
    return `Les documents suivants ont été rejetés et doivent être corrigés ou remplacés: ${gatingCheck.rejectedDocuments.join(', ')}.`;
  }

  if (gatingCheck.unconsuledDocuments.length > 0) {
    return `Veuillez consulter (ouvrir ou télécharger) les documents suivants avant de continuer: ${gatingCheck.unconsuledDocuments.join(', ')}.`;
  }

  return gatingCheck.reason || 'Impossible de continuer à l\'étape suivante.';
}
