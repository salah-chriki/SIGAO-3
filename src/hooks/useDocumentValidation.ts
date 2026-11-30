/**
 * Hook to track document validation/rejection status
 * Stores validation state for documents with green (validated) / red (rejected) feedback
 * Uses localStorage to persist validation state per project
 */

import { useCallback, useState } from 'react';
import { logger } from '@/lib/logger';
import { useHasHydrated } from '@/hooks/use-has-hydrated';

export type DocumentValidationStatus = 'validated' | 'rejected' | 'pending';

export interface DocumentValidation {
  documentId: string;
  status: DocumentValidationStatus;
  validatedAt?: string; // ISO timestamp
  rejectionReason?: string;
}

const STORAGE_KEY_PREFIX = 'document_validation_';

/**
 * Hook for managing document validation/rejection status
 * @param projectId - The project/DAO ID
 * @returns Object with validation tracking methods
 */
export function useDocumentValidation(projectId: string) {
  const [validations, setValidations] = useState<Map<string, DocumentValidation>>(new Map());

  // Get storage key for this project
  const getStorageKey = useCallback(() => {
    return `${STORAGE_KEY_PREFIX}${projectId}`;
  }, [projectId]);

  // Load validation records from localStorage once the page has hydrated (the server has no storage)
  const hydrated = useHasHydrated();
  const loadKey = hydrated ? getStorageKey() : null;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  if (loadKey !== loadedKey) {
    setLoadedKey(loadKey);
    const stored = loadKey !== null ? localStorage.getItem(loadKey) : null;
    if (stored) {
      try {
        const records: DocumentValidation[] = JSON.parse(stored);
        setValidations(new Map(records.map(r => [r.documentId, r])));
      } catch (error) {
        logger.warn('Failed to parse validation records:', error);
      }
    }
  }

  /**
   * Persist validations map to localStorage
   */
  const persistValidations = useCallback(
    (updatedMap: Map<string, DocumentValidation>) => {
      const storageKey = getStorageKey();
      const records = Array.from(updatedMap.values());
      localStorage.setItem(storageKey, JSON.stringify(records));
    },
    [getStorageKey]
  );

  /**
   * Mark a document as validated (green status)
   * @param documentId - The document ID or name
   */
  const validateDocument = useCallback(
    (documentId: string) => {
      setValidations(prev => {
        const updated = new Map(prev);
        updated.set(documentId, {
          documentId,
          status: 'validated',
          validatedAt: new Date().toISOString(),
        });
        persistValidations(updated);
        return updated;
      });
    },
    [persistValidations]
  );

  /**
   * Mark a document as rejected (red status) with optional reason
   * @param documentId - The document ID or name
   * @param reason - Optional rejection reason
   */
  const rejectDocument = useCallback(
    (documentId: string, reason?: string) => {
      setValidations(prev => {
        const updated = new Map(prev);
        updated.set(documentId, {
          documentId,
          status: 'rejected',
          rejectionReason: reason,
          validatedAt: new Date().toISOString(),
        });
        persistValidations(updated);
        return updated;
      });
    },
    [persistValidations]
  );

  /**
   * Clear validation status for a document (mark as pending)
   * @param documentId - The document ID or name
   */
  const clearValidation = useCallback(
    (documentId: string) => {
      setValidations(prev => {
        const updated = new Map(prev);
        updated.delete(documentId);
        persistValidations(updated);
        return updated;
      });
    },
    [persistValidations]
  );

  /**
   * Get validation status for a document
   * @param documentId - The document ID or name
   * @returns Validation status and details
   */
  const getValidationStatus = useCallback(
    (documentId: string): DocumentValidation | undefined => {
      return validations.get(documentId);
    },
    [validations]
  );

  /**
   * Get validation status as a simple string
   * @param documentId - The document ID or name
   * @returns 'validated' | 'rejected' | 'pending'
   */
  const getStatus = useCallback(
    (documentId: string): DocumentValidationStatus => {
      return validations.get(documentId)?.status || 'pending';
    },
    [validations]
  );

  /**
   * Check if all documents are validated (green)
   * @param documentIds - Array of document IDs to check
   * @returns true if all documents are validated
   */
  const areAllValidated = useCallback(
    (documentIds: string[]): boolean => {
      return documentIds.every(id => getStatus(id) === 'validated');
    },
    [getStatus]
  );

  /**
   * Check if any documents are rejected (red)
   * @param documentIds - Array of document IDs to check
   * @returns Array of rejected document IDs
   */
  const getRejectedDocuments = useCallback(
    (documentIds: string[]): string[] => {
      return documentIds.filter(id => getStatus(id) === 'rejected');
    },
    [getStatus]
  );

  /**
   * Get all validations for this project
   * @returns Map of all validations
   */
  const getAllValidations = useCallback(() => {
    return new Map(validations);
  }, [validations]);

  /**
   * Clear all validation data (for testing or reset)
   */
  const clearAllValidations = useCallback(() => {
    const storageKey = getStorageKey();
    localStorage.removeItem(storageKey);
    setValidations(new Map());
  }, [getStorageKey]);

  return {
    validateDocument,
    rejectDocument,
    clearValidation,
    getValidationStatus,
    getStatus,
    areAllValidated,
    getRejectedDocuments,
    getAllValidations,
    clearAllValidations,
  };
}
