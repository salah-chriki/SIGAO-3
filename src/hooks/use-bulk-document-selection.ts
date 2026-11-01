/**
 * Hook for managing bulk document selection with ownership validation
 *
 * This hook provides state management and utilities for bulk document operations
 * with proper ownership validation and permission checking.
 */

import { useState, useMemo, useCallback } from 'react';
import { useDocumentOwnership } from '@/lib/document-ownership-context';
import type { Document, DocumentPermissions } from '@/models/project';

export interface BulkSelectionState {
  selectedDocuments: Set<string>;
  selectableDocuments: Document[];
  restrictedDocuments: Document[];
  adminOverrideDocuments: Document[];
}

export interface BulkSelectionActions {
  selectDocument: (documentId: string) => void;
  deselectDocument: (documentId: string) => void;
  toggleDocument: (documentId: string) => void;
  selectAll: () => void;
  deselectAll: () => void;
  clearSelection: () => void;
  isDocumentSelected: (documentId: string) => boolean;
  canSelectDocument: (document: Document) => boolean;
}

export interface BulkSelectionStats {
  totalDocuments: number;
  selectableCount: number;
  restrictedCount: number;
  selectedCount: number;
  adminOverrideCount: number;
  isAllSelected: boolean;
  isSomeSelected: boolean;
}

export interface UseBulkDocumentSelectionReturn {
  state: BulkSelectionState;
  actions: BulkSelectionActions;
  stats: BulkSelectionStats;
  getSelectedDocuments: () => Document[];
  getOperableDocuments: () => Document[];
  validateBulkOperation: (operation: 'delete' | 'edit') => {
    canProceed: boolean;
    warnings: string[];
    errors: string[];
  };
}

/**
 * Hook for managing bulk document selection with ownership validation
 */
export function useBulkDocumentSelection(documents: Document[]): UseBulkDocumentSelectionReturn {
  const { calculatePermissions, isAdmin } = useDocumentOwnership();
  const [selectedDocuments, setSelectedDocuments] = useState<Set<string>>(new Set());

  // Calculate document categories based on permissions
  const bulkSelectionState = useMemo((): BulkSelectionState => {
    const selectableDocuments: Document[] = [];
    const restrictedDocuments: Document[] = [];
    const adminOverrideDocuments: Document[] = [];

    documents.forEach(doc => {
      if (!doc.id) return;

      const permissions = calculatePermissions(doc);

      if (permissions.canDelete || permissions.canEdit) {
        selectableDocuments.push(doc);

        // Track admin override documents (admin can modify but doesn't own)
        if (permissions.isAdmin && !permissions.isOwner && selectedDocuments.has(doc.id)) {
          adminOverrideDocuments.push(doc);
        }
      } else {
        restrictedDocuments.push(doc);
      }
    });

    return {
      selectedDocuments,
      selectableDocuments,
      restrictedDocuments,
      adminOverrideDocuments,
    };
  }, [documents, calculatePermissions, selectedDocuments, isAdmin]);

  // Selection actions
  const actions = useMemo(
    (): BulkSelectionActions => ({
      selectDocument: (documentId: string) => {
        setSelectedDocuments(prev => new Set([...prev, documentId]));
      },

      deselectDocument: (documentId: string) => {
        setSelectedDocuments(prev => {
          const newSet = new Set(prev);
          newSet.delete(documentId);
          return newSet;
        });
      },

      toggleDocument: (documentId: string) => {
        setSelectedDocuments(prev => {
          const newSet = new Set(prev);
          if (newSet.has(documentId)) {
            newSet.delete(documentId);
          } else {
            newSet.add(documentId);
          }
          return newSet;
        });
      },

      selectAll: () => {
        const selectableIds = bulkSelectionState.selectableDocuments.filter(doc => doc.id).map(doc => doc.id!);
        setSelectedDocuments(new Set(selectableIds));
      },

      deselectAll: () => {
        setSelectedDocuments(new Set());
      },

      clearSelection: () => {
        setSelectedDocuments(new Set());
      },

      isDocumentSelected: (documentId: string) => {
        return selectedDocuments.has(documentId);
      },

      canSelectDocument: (document: Document) => {
        if (!document.id) return false;
        const permissions = calculatePermissions(document);
        return permissions.canDelete || permissions.canEdit;
      },
    }),
    [bulkSelectionState.selectableDocuments, selectedDocuments, calculatePermissions]
  );

  // Selection statistics
  const stats = useMemo((): BulkSelectionStats => {
    const selectableCount = bulkSelectionState.selectableDocuments.length;
    const selectedCount = selectedDocuments.size;
    const isAllSelected =
      selectableCount > 0 &&
      bulkSelectionState.selectableDocuments.every(doc => doc.id && selectedDocuments.has(doc.id));
    const isSomeSelected = bulkSelectionState.selectableDocuments.some(doc => doc.id && selectedDocuments.has(doc.id));

    return {
      totalDocuments: documents.length,
      selectableCount,
      restrictedCount: bulkSelectionState.restrictedDocuments.length,
      selectedCount,
      adminOverrideCount: bulkSelectionState.adminOverrideDocuments.length,
      isAllSelected,
      isSomeSelected,
    };
  }, [documents.length, bulkSelectionState, selectedDocuments]);

  // Get selected documents
  const getSelectedDocuments = useCallback((): Document[] => {
    return documents.filter(doc => doc.id && selectedDocuments.has(doc.id));
  }, [documents, selectedDocuments]);

  // Get documents that can actually be operated on (selected + have permissions)
  const getOperableDocuments = useCallback((): Document[] => {
    return bulkSelectionState.selectableDocuments.filter(doc => doc.id && selectedDocuments.has(doc.id));
  }, [bulkSelectionState.selectableDocuments, selectedDocuments]);

  // Validate bulk operation
  const validateBulkOperation = useCallback(
    (operation: 'delete' | 'edit') => {
      const operableDocuments = getOperableDocuments();
      const warnings: string[] = [];
      const errors: string[] = [];

      // Check if any documents are selected
      if (selectedDocuments.size === 0) {
        errors.push('Aucun document sélectionné');
        return { canProceed: false, warnings, errors };
      }

      // Check if selected documents can be operated on
      if (operableDocuments.length === 0) {
        errors.push('Aucun document sélectionné ne peut être modifié');
        return { canProceed: false, warnings, errors };
      }

      // Check for admin override situations
      if (bulkSelectionState.adminOverrideDocuments.length > 0) {
        warnings.push(
          `${bulkSelectionState.adminOverrideDocuments.length} document(s) appartiennent à d'autres utilisateurs. ` +
            "Cette action sera enregistrée dans les logs d'audit."
        );
      }

      // Check if some selected documents will be skipped
      const skippedCount = selectedDocuments.size - operableDocuments.length;
      if (skippedCount > 0) {
        warnings.push(
          `${skippedCount} document(s) sélectionné(s) seront ignorés car vous n'avez pas les permissions nécessaires.`
        );
      }

      return {
        canProceed: operableDocuments.length > 0,
        warnings,
        errors,
      };
    },
    [selectedDocuments, getOperableDocuments, bulkSelectionState.adminOverrideDocuments]
  );

  return {
    state: bulkSelectionState,
    actions,
    stats,
    getSelectedDocuments,
    getOperableDocuments,
    validateBulkOperation,
  };
}

/**
 * Utility hook for bulk operations with integrated permission validation
 */
export function useBulkOperationValidation(documents: Document[]) {
  const { calculatePermissions } = useDocumentOwnership();

  const validateDocumentsForOperation = useCallback(
    (documentIds: string[], operation: 'delete' | 'edit') => {
      const results = {
        allowed: [] as Document[],
        restricted: [] as Document[],
        adminOverride: [] as Document[],
      };

      documentIds.forEach(id => {
        const document = documents.find(doc => doc.id === id);
        if (!document) return;

        const permissions = calculatePermissions(document);
        const canPerformOperation = operation === 'delete' ? permissions.canDelete : permissions.canEdit;

        if (canPerformOperation) {
          if (permissions.isAdmin && !permissions.isOwner) {
            results.adminOverride.push(document);
          } else {
            results.allowed.push(document);
          }
        } else {
          results.restricted.push(document);
        }
      });

      return results;
    },
    [documents, calculatePermissions]
  );

  return { validateDocumentsForOperation };
}
