import { useCallback } from 'react';
import { usePermissionLoading, type UsePermissionLoadingReturn } from './use-permission-loading';
import { usePermissionErrors } from '@/components/shared/PermissionErrorHandler';
import { permissionErrorHandler } from '@/lib/api-middleware/permission-interceptor';
import type { Document } from '@/lib/types';
import type { OwnershipError } from '@/lib/error-handling';

interface DocumentOperationHandlers {
  onView: (doc: Document) => void | Promise<void>;
  onDownload: (doc: Document) => void | Promise<void>;
  onEditMetadata: (doc: Document) => void | Promise<void>;
  onUpdateFile: (doc: Document) => void | Promise<void>;
  onDelete: (doc: Document) => void | Promise<void>;
}

interface UseDocumentOperationsWithLoadingReturn extends UsePermissionLoadingReturn {
  wrappedHandlers: DocumentOperationHandlers;
}

/**
 * Hook that wraps document operation handlers with loading states and error handling
 * Provides automatic loading state management for document actions
 */
export function useDocumentOperationsWithLoading(
  handlers: DocumentOperationHandlers
): UseDocumentOperationsWithLoadingReturn {
  const permissionLoading = usePermissionLoading();
  const { clearError } = usePermissionErrors();

  const handlePermissionError = useCallback((error: Error, documentId?: string) => {
    // Extract document info from error if available
    const documentName = (error as any).documentName || undefined;
    
    // Create ownership error and notify listeners
    const ownershipError = permissionErrorHandler.handleError(
      error,
      documentId,
      documentName
    );
    
    return ownershipError;
  }, []);

  const createWrappedHandler = useCallback((
    handler: (doc: Document) => void | Promise<void>,
    actionType: 'view' | 'download' | 'edit' | 'delete'
  ) => {
    return async (document: Document) => {
      try {
        // Clear any previous errors
        clearError();
        
        // Set loading state
        permissionLoading.setActionLoading(true, actionType, document.id);
        
        // Execute the handler
        await handler(document);
        
      } catch (error) {
        // Handle permission errors
        if (error instanceof Error) {
          handlePermissionError(error, document.id);
        }
        throw error;
      } finally {
        // Clear loading state
        permissionLoading.clearLoading(document.id);
      }
    };
  }, [permissionLoading, handlePermissionError, clearError]);

  const wrappedHandlers: DocumentOperationHandlers = {
    onView: createWrappedHandler(handlers.onView, 'view'),
    onDownload: createWrappedHandler(handlers.onDownload, 'download'),
    onEditMetadata: createWrappedHandler(handlers.onEditMetadata, 'edit'),
    onUpdateFile: createWrappedHandler(handlers.onUpdateFile, 'edit'),
    onDelete: createWrappedHandler(handlers.onDelete, 'delete'),
  };

  return {
    ...permissionLoading,
    wrappedHandlers,
  };
}

/**
 * Hook for handling permission checks with loading states
 * Useful for validating permissions before showing UI elements
 */
export function usePermissionValidation() {
  const { setPermissionLoading, clearLoading, loadingStates } = usePermissionLoading();
  const { clearError } = usePermissionErrors();

  const handlePermissionError = useCallback((error: Error, documentId?: string) => {
    // Extract document info from error if available
    const documentName = (error as any).documentName || undefined;
    
    // Create ownership error and notify listeners
    const ownershipError = permissionErrorHandler.handleError(
      error,
      documentId,
      documentName
    );
    
    return ownershipError;
  }, []);

  const validatePermissions = useCallback(async (
    documentId: string,
    validationFn: () => Promise<boolean>
  ): Promise<boolean> => {
    try {
      clearError();
      setPermissionLoading(true, documentId);
      
      const hasPermission = await validationFn();
      return hasPermission;
      
    } catch (error) {
      if (error instanceof Error) {
        handlePermissionError(error, documentId);
      }
      return false;
    } finally {
      clearLoading(documentId);
    }
  }, [setPermissionLoading, clearLoading, handlePermissionError, clearError]);

  return {
    validatePermissions,
    isValidating: loadingStates.isCheckingPermissions,
    validatingDocumentId: loadingStates.documentId,
  };
}

/**
 * Hook for handling optimistic updates with rollback on permission errors
 */
export function useOptimisticDocumentOperations() {
  const { setActionLoading, clearLoading } = usePermissionLoading();
  const { clearError } = usePermissionErrors();

  const handlePermissionError = useCallback((error: Error, documentId?: string) => {
    // Extract document info from error if available
    const documentName = (error as any).documentName || undefined;
    
    // Create ownership error and notify listeners
    const ownershipError = permissionErrorHandler.handleError(
      error,
      documentId,
      documentName
    );
    
    return ownershipError;
  }, []);

  const performOptimisticOperation = useCallback(async <T>(
    documentId: string,
    actionType: 'edit' | 'delete',
    optimisticUpdate: () => void,
    rollbackUpdate: () => void,
    operation: () => Promise<T>
  ): Promise<T | null> => {
    try {
      // Apply optimistic update immediately
      optimisticUpdate();
      
      // Set loading state
      setActionLoading(true, actionType, documentId);
      
      // Perform the actual operation
      const result = await operation();
      
      return result;
      
    } catch (error) {
      // Rollback the optimistic update
      rollbackUpdate();
      
      // Handle the error
      if (error instanceof Error) {
        handlePermissionError(error, documentId);
      }
      
      return null;
    } finally {
      clearLoading(documentId);
    }
  }, [setActionLoading, clearLoading, handlePermissionError, clearError]);

  return {
    performOptimisticOperation,
  };
}