/**
 * Gating utilities for phase transitions based on document requirements
 * 
 * Two separate concerns:
 * 1. Document PRESENCE: Are all required document categories uploaded? (REQUIRED_DOCUMENTS_BY_STAGE)
 * 2. Document CONSULTATION: Has the user downloaded/viewed all documents? (CONSULTATION_REQUIRED_BY_STAGE)
 */

import type { Document, ProjectStage } from '@/lib/types';
import { getRequiredDocumentsForStage, areAllRequiredDocumentsPresent, isConsultationRequiredForStage } from './required-documents-config';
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
 * @param validationStatus - Optional map of document validation statuses (currently disabled)
 * @param currentUserId - Current user ID (to skip own uploads from consultation check)
 * @returns Gating check result with details
 */
export function checkPhaseGating(
  documents: Document[] = [],
  currentStage: ProjectStage,
  consuledDocumentIds: Set<string>,
  validationStatus?: Map<string, DocumentValidationStatus>,
  currentUserId?: string
): PhaseGatingCheck {

  // ─── Check 1: Document PRESENCE ───
  // Are all required document categories uploaded for this stage?
  const requiredCategories = getRequiredDocumentsForStage(currentStage);

  if (requiredCategories.length > 0) {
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
  }

  // Document validation check disabled — validation feature is currently turned off
  // Uncomment when DocumentValidationControl is re-enabled
  // if (validationStatus) {
  //   const rejectedDocs = ...
  // }

  // ─── Check 2: Document CONSULTATION ───
  // Has the user consulted (downloaded/viewed) all documents?
  // This checks ALL existing documents, not just required categories.
  const mustConsult = isConsultationRequiredForStage(currentStage);

  if (mustConsult && documents.length > 0) {
    const unconsuledDocs = documents
      .filter(doc => {
        const docKey = doc.id || doc.name || '';
        // Skip documents the user uploaded themselves, but only if currentUserId is defined
        if (currentUserId && doc.uploadedBy === currentUserId) return false;
        // Check if consulted
        return !consuledDocumentIds.has(docKey);
      })
      .map(doc => doc.name || 'Unknown');

    if (unconsuledDocs.length > 0) {
      return {
        canAdvance: false,
        reason: `Veuillez consulter tous les documents avant de continuer. Documents non consultés: ${unconsuledDocs.join(', ')}`,
        missingDocuments: [],
        unconsuledDocuments: unconsuledDocs,
        rejectedDocuments: [],
      };
    }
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

