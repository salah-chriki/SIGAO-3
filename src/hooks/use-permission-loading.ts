import { useState, useCallback } from 'react';

export interface PermissionLoadingState {
  isCheckingPermissions: boolean;
  isPerformingAction: boolean;
  actionType?: 'edit' | 'delete' | 'download' | 'view';
  documentId?: string;
}

export interface UsePermissionLoadingReturn {
  loadingStates: PermissionLoadingState;
  setPermissionLoading: (loading: boolean, documentId?: string) => void;
  setActionLoading: (
    loading: boolean,
    actionType?: 'edit' | 'delete' | 'download' | 'view',
    documentId?: string
  ) => void;
  clearLoading: (documentId?: string) => void;
  isDocumentLoading: (documentId: string) => boolean;
}

/**
 * Hook for managing permission check and action loading states
 * Provides granular control over loading states for document operations
 */
export function usePermissionLoading(): UsePermissionLoadingReturn {
  const [loadingStates, setLoadingStates] = useState<PermissionLoadingState>({
    isCheckingPermissions: false,
    isPerformingAction: false,
  });

  const setPermissionLoading = useCallback((loading: boolean, documentId?: string) => {
    setLoadingStates(prev => ({
      ...prev,
      isCheckingPermissions: loading,
      documentId: loading ? documentId : undefined,
    }));
  }, []);

  const setActionLoading = useCallback(
    (loading: boolean, actionType?: 'edit' | 'delete' | 'download' | 'view', documentId?: string) => {
      setLoadingStates(prev => ({
        ...prev,
        isPerformingAction: loading,
        actionType: loading ? actionType : undefined,
        documentId: loading ? documentId : undefined,
      }));
    },
    []
  );

  const clearLoading = useCallback((documentId?: string) => {
    setLoadingStates(prev => {
      // If documentId is specified, only clear if it matches
      if (documentId && prev.documentId !== documentId) {
        return prev;
      }

      return {
        isCheckingPermissions: false,
        isPerformingAction: false,
        actionType: undefined,
        documentId: undefined,
      };
    });
  }, []);

  const isDocumentLoading = useCallback(
    (documentId: string) => {
      return (
        loadingStates.documentId === documentId &&
        (loadingStates.isCheckingPermissions || loadingStates.isPerformingAction)
      );
    },
    [loadingStates]
  );

  return {
    loadingStates,
    setPermissionLoading,
    setActionLoading,
    clearLoading,
    isDocumentLoading,
  };
}

/**
 * Hook for managing bulk operation loading states
 * Handles loading states for operations affecting multiple documents
 */
export interface BulkOperationLoadingState {
  isValidatingPermissions: boolean;
  isPerformingBulkAction: boolean;
  actionType?: 'delete' | 'download' | 'edit';
  totalDocuments: number;
  processedDocuments: number;
  failedDocuments: string[]; // Document IDs that failed
  skippedDocuments: string[]; // Document IDs that were skipped due to permissions
}

export interface UseBulkPermissionLoadingReturn {
  bulkLoadingState: BulkOperationLoadingState;
  startBulkValidation: (totalDocuments: number) => void;
  startBulkAction: (actionType: 'delete' | 'download' | 'edit', totalDocuments: number) => void;
  updateProgress: (processed: number, failed?: string[], skipped?: string[]) => void;
  completeBulkOperation: () => void;
  resetBulkState: () => void;
}

export function useBulkPermissionLoading(): UseBulkPermissionLoadingReturn {
  const [bulkLoadingState, setBulkLoadingState] = useState<BulkOperationLoadingState>({
    isValidatingPermissions: false,
    isPerformingBulkAction: false,
    totalDocuments: 0,
    processedDocuments: 0,
    failedDocuments: [],
    skippedDocuments: [],
  });

  const startBulkValidation = useCallback((totalDocuments: number) => {
    setBulkLoadingState({
      isValidatingPermissions: true,
      isPerformingBulkAction: false,
      totalDocuments,
      processedDocuments: 0,
      failedDocuments: [],
      skippedDocuments: [],
    });
  }, []);

  const startBulkAction = useCallback((actionType: 'delete' | 'download' | 'edit', totalDocuments: number) => {
    setBulkLoadingState(prev => ({
      ...prev,
      isValidatingPermissions: false,
      isPerformingBulkAction: true,
      actionType,
      totalDocuments,
      processedDocuments: 0,
    }));
  }, []);

  const updateProgress = useCallback((processed: number, failed: string[] = [], skipped: string[] = []) => {
    setBulkLoadingState(prev => ({
      ...prev,
      processedDocuments: processed,
      failedDocuments: [...prev.failedDocuments, ...failed],
      skippedDocuments: [...prev.skippedDocuments, ...skipped],
    }));
  }, []);

  const completeBulkOperation = useCallback(() => {
    setBulkLoadingState(prev => ({
      ...prev,
      isValidatingPermissions: false,
      isPerformingBulkAction: false,
    }));
  }, []);

  const resetBulkState = useCallback(() => {
    setBulkLoadingState({
      isValidatingPermissions: false,
      isPerformingBulkAction: false,
      totalDocuments: 0,
      processedDocuments: 0,
      failedDocuments: [],
      skippedDocuments: [],
    });
  }, []);

  return {
    bulkLoadingState,
    startBulkValidation,
    startBulkAction,
    updateProgress,
    completeBulkOperation,
    resetBulkState,
  };
}
