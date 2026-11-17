/**
 * Gating utilities for phase transitions based on document requirements
 *
 * Two separate concerns:
 * 1. Document PRESENCE: Are all required document categories uploaded? (REQUIRED_DOCUMENTS_BY_STAGE)
 * 2. Document CONSULTATION: Has the user downloaded/viewed all documents? (CONSULTATION_REQUIRED_BY_STAGE)
 */

import React, { type ReactNode } from 'react';
import type { Document, ProjectStage } from '@/lib/types';
import {
  getRequiredDocumentsForStage,
  areAllRequiredDocumentsPresent,
  isConsultationRequiredForStage,
  getConsultationDocumentsForStage,
} from './required-documents-config';
import type { DocumentValidationStatus } from '@/hooks/useDocumentValidation';
import { undecidedPieces, type DossierReviews } from './document-review';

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
      const missingDocs = requiredCategories.filter(cat => !documents.some(d => d.category === cat));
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
    // Scope the consultation check to the categories relevant to this stage.
    // Empty list means "all documents" (legacy behavior, no category scoping).
    const consultCategories = getConsultationDocumentsForStage(currentStage);
    const scopedDocuments =
      consultCategories.length > 0
        ? documents.filter(doc => doc.category && consultCategories.includes(doc.category))
        : documents;

    const unconsuledDocs = scopedDocuments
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
/**
 * Why a decision button is disabled, in one short line to show next to it, or null when the gate passes.
 * `loadFailed`: the documents could not be loaded, so their reading can't be checked.
 */
export function gateBlockedReason(gatingCheck: PhaseGatingCheck, loadFailed = false): string | null {
  if (loadFailed) return 'Les documents n’ont pas pu être chargés : rechargez la page pour pouvoir décider.';
  if (gatingCheck.canAdvance) return null;
  const missing = gatingCheck.missingDocuments.length;
  if (missing > 0) return `Pièce${missing > 1 ? 's' : ''} manquante${missing > 1 ? 's' : ''} : ${gatingCheck.missingDocuments.join(', ')}.`;
  const unread = gatingCheck.unconsuledDocuments.length;
  if (unread > 0)
    return `Consultez encore ${unread} document${unread > 1 ? 's' : ''} pour pouvoir décider.`;
  return gatingCheck.reason ?? 'Conditions de l’étape non remplies.';
}

export function getPhaseGatingErrorMessage(gatingCheck: PhaseGatingCheck): string {
  if (gatingCheck.canAdvance) {
    return '';
  }

  if (gatingCheck.missingDocuments.length > 0) {
    return `Veuillez ajouter les documents manquants: ${gatingCheck.missingDocuments.join(', ')} avant de continuer à l’étape suivante.`;
  }

  if (gatingCheck.rejectedDocuments.length > 0) {
    return `Les documents suivants ont été rejetés et doivent être corrigés ou remplacés: ${gatingCheck.rejectedDocuments.join(', ')}.`;
  }

  if (gatingCheck.unconsuledDocuments.length > 0) {
    return `Veuillez consulter (ouvrir ou télécharger) les documents suivants avant de continuer: ${gatingCheck.unconsuledDocuments.join(', ')}.`;
  }

  return gatingCheck.reason || "Impossible de continuer à l’étape suivante.";
}

/**
 * Build a user-friendly warning message for blocked phase transitions.
 * Includes the stage requirements so the UI can explain what is missing.
 */
export function getPhaseGatingWarningMessage(gatingCheck: PhaseGatingCheck, stage: ProjectStage): ReactNode {
  if (gatingCheck.canAdvance) {
    return '';
  }

  const requiredDocuments = getRequiredDocumentsForStage(stage);

  const renderList = (items: string[]) =>
    React.createElement(
      'ul',
      { className: 'mt-1 list-disc space-y-1 pl-5' },
      items.map(item => React.createElement('li', { key: item }, item))
    );

  const sections: ReactNode[] = [];

  sections.push(
    React.createElement(
      'p',
      { key: 'intro', className: 'font-medium' },
      "Avant de passer à l’étape suivante, veuillez vérifier les éléments ci-dessous."
    )
  );

  if (requiredDocuments.length > 0) {
    sections.push(
      React.createElement(
        'div',
        { key: 'required' },
        React.createElement('p', { className: 'text-sm font-medium' }, 'Fichiers requis pour cette étape'),
        renderList(requiredDocuments)
      )
    );
  }

  if (gatingCheck.missingDocuments.length > 0) {
    sections.push(
      React.createElement(
        'div',
        { key: 'missing' },
        React.createElement('p', { className: 'text-sm font-medium' }, 'Documents manquants'),
        renderList(gatingCheck.missingDocuments)
      )
    );
  }

  if (gatingCheck.unconsuledDocuments.length > 0) {
    sections.push(
      React.createElement(
        'div',
        { key: 'consult' },
        React.createElement('p', { className: 'text-sm font-medium' }, 'Documents à consulter'),
        React.createElement(
          'p',
          { className: 'text-sm text-muted-foreground' },
          'Veuillez consulter chaque document ci-dessous avant de continuer.'
        ),
        renderList(gatingCheck.unconsuledDocuments)
      )
    );
  }

  return React.createElement('div', { className: 'space-y-3' }, sections);
}

/**
 * How many pieces this user still has to deal with before deciding at `stage`, each counted once: not read yet (the
 * consultation gate's documents), or read but still waiting for their decision on it. For the « Documents » tab's hint.
 */
export function documentsTodoCount(
  documents: Document[] = [],
  stage: ProjectStage,
  consultedIds: Set<string>,
  reviews: DossierReviews | null,
  userId?: string,
  uploaders?: Map<string, string>
): number {
  if (!isConsultationRequiredForStage(stage)) return 0;
  const categories = getConsultationDocumentsForStage(stage);
  const scoped = categories.length > 0 ? documents.filter(d => d.category && categories.includes(d.category)) : documents;
  const todo = new Set(scoped.map(d => d.id || d.name || '').filter(key => key && !consultedIds.has(key)));
  for (const piece of undecidedPieces(reviews, userId, uploaders)) todo.add(piece.documentId);
  return todo.size;
}
