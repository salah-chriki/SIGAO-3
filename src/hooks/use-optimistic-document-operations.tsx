/**
 * Optimistic UI updates with rollback for document operations
 *
 * This hook provides optimistic update patterns for document operations,
 * automatically rolling back changes when permission errors occur.
 */

import React, { useState, useCallback, useRef, useContext, createContext, useEffect } from 'react';
import { useDocumentOperations } from '@/lib/api-middleware/document-operations';
import { useToast } from '@/hooks/use-toast';
import { isOwnershipError } from '@/lib/api-middleware/permission-interceptor';
import type { Document } from '@/models/project';

interface OptimisticState<T> {
  isOptimistic: boolean;
  originalValue?: T;
  rollbackTimeout?: NodeJS.Timeout;
}

interface OptimisticDocumentOperationsOptions {
  /**
   * Timeout in milliseconds before optimistic updates are considered permanent
   * Default: 5000ms (5 seconds)
   */
  optimisticTimeout?: number;

  /**
   * Whether to show loading states during optimistic operations
   * Default: true
   */
  showLoadingStates?: boolean;

  /**
   * Callback when an optimistic update is rolled back
   */
  onRollback?: (operation: string, documentId: string, error: any) => void;

  /**
   * Callback when an optimistic update is confirmed
   */
  onConfirm?: (operation: string, documentId: string) => void;
}

interface OptimisticDocumentOperationsReturn {
  /**
   * Optimistically delete a document from the UI, rolling back on error
   */
  optimisticDeleteDocument: (
    projectId: string,
    document: Document,
    documents: Document[],
    setDocuments: (docs: Document[]) => void
  ) => Promise<boolean>;

  /**
   * Optimistically update a document in the UI, rolling back on error
   */
  optimisticUpdateDocument: (
    projectId: string,
    documentId: string,
    updates: Partial<Document>,
    documents: Document[],
    setDocuments: (docs: Document[]) => void
  ) => Promise<Document | null>;

  /**
   * Optimistically replace a document file in the UI, rolling back on error
   */
  optimisticReplaceDocument: (
    projectId: string,
    documentId: string,
    file: File,
    documents: Document[],
    setDocuments: (docs: Document[]) => void
  ) => Promise<Document | null>;

  /**
   * Optimistically add a new document to the UI, rolling back on error
   */
  optimisticUploadDocument: (
    projectId: string,
    file: File,
    documents: Document[],
    setDocuments: (docs: Document[]) => void,
    category?: string,
    description?: string
  ) => Promise<Document | null>;

  /**
   * Optimistically perform bulk delete operations with rollback
   */
  optimisticBulkDeleteDocuments: (
    projectId: string,
    documentsToDelete: Document[],
    allDocuments: Document[],
    setDocuments: (docs: Document[]) => void
  ) => Promise<{
    successful: string[];
    failed: Array<{ documentId: string; documentName?: string; error: any }>;
  }>;

  /**
   * Check if a document is currently in an optimistic state
   */
  isDocumentOptimistic: (documentId: string) => boolean;

  /**
   * Get loading state for a specific document operation
   */
  getDocumentLoadingState: (documentId: string, operation: string) => boolean;

  /**
   * Clear all optimistic states (useful for cleanup)
   */
  clearOptimisticStates: () => void;
}

export function useOptimisticDocumentOperations(
  options: OptimisticDocumentOperationsOptions = {}
): OptimisticDocumentOperationsReturn {
  const { optimisticTimeout = 5000, showLoadingStates = true, onRollback, onConfirm } = options;

  const documentOperations = useDocumentOperations();
  const { toast } = useToast();

  // Track optimistic states for documents
  const [optimisticStates, setOptimisticStates] = useState<Map<string, OptimisticState<any>>>(new Map());

  // Track loading states for operations
  const [loadingStates, setLoadingStates] = useState<Map<string, Set<string>>>(new Map());

  // Ref to track mounted state to prevent state updates after unmount
  const isMountedRef = useRef(true);

  // Cleanup function
  const clearOptimisticStates = useCallback(() => {
    optimisticStates.forEach(state => {
      if (state.rollbackTimeout) {
        clearTimeout(state.rollbackTimeout);
      }
    });
    setOptimisticStates(new Map());
    setLoadingStates(new Map());
  }, [optimisticStates]);

  // Helper to set loading state
  const setDocumentLoading = useCallback((documentId: string, operation: string, loading: boolean) => {
    if (!isMountedRef.current) return;

    setLoadingStates(prev => {
      const newStates = new Map(prev);
      const docStates = newStates.get(documentId) || new Set();

      if (loading) {
        docStates.add(operation);
      } else {
        docStates.delete(operation);
      }

      if (docStates.size === 0) {
        newStates.delete(documentId);
      } else {
        newStates.set(documentId, docStates);
      }

      return newStates;
    });
  }, []);

  // Helper to create optimistic state
  const createOptimisticState = useCallback(
    (documentId: string, originalValue: any, rollbackFn: () => void) => {
      const rollbackTimeout = setTimeout(() => {
        if (isMountedRef.current) {
          setOptimisticStates(prev => {
            const newStates = new Map(prev);
            newStates.delete(documentId);
            return newStates;
          });
          onConfirm?.('timeout', documentId);
        }
      }, optimisticTimeout);

      setOptimisticStates(prev => {
        const newStates = new Map(prev);
        newStates.set(documentId, {
          isOptimistic: true,
          originalValue,
          rollbackTimeout,
        });
        return newStates;
      });

      return rollbackTimeout;
    },
    [optimisticTimeout, onConfirm]
  );

  // Helper to rollback optimistic state
  const rollbackOptimisticState = useCallback(
    (documentId: string, operation: string, error: any, rollbackFn: () => void) => {
      if (!isMountedRef.current) return;

      const state = optimisticStates.get(documentId);
      if (state?.rollbackTimeout) {
        clearTimeout(state.rollbackTimeout);
      }

      setOptimisticStates(prev => {
        const newStates = new Map(prev);
        newStates.delete(documentId);
        return newStates;
      });

      rollbackFn();
      onRollback?.(operation, documentId, error);

      // Show rollback notification for permission errors
      if (isOwnershipError(error)) {
        toast({
          title: 'Action annulée',
          description: "L'opération a été annulée en raison de permissions insuffisantes.",
          variant: 'destructive',
        });
      }
    },
    [optimisticStates, onRollback, toast]
  );

  // Helper to confirm optimistic state
  const confirmOptimisticState = useCallback(
    (documentId: string, operation: string) => {
      if (!isMountedRef.current) return;

      const state = optimisticStates.get(documentId);
      if (state?.rollbackTimeout) {
        clearTimeout(state.rollbackTimeout);
      }

      setOptimisticStates(prev => {
        const newStates = new Map(prev);
        newStates.delete(documentId);
        return newStates;
      });

      onConfirm?.(operation, documentId);
    },
    [optimisticStates, onConfirm]
  );

  // Optimistic delete document
  const optimisticDeleteDocument = useCallback(
    async (
      projectId: string,
      document: Document,
      documents: Document[],
      setDocuments: (docs: Document[]) => void
    ): Promise<boolean> => {
      const documentId = document.id;

      if (showLoadingStates) {
        setDocumentLoading(documentId, 'delete', true);
      }

      // Store original documents array for rollback
      const originalDocuments = [...documents];

      // Optimistically remove document from UI
      const optimisticDocuments = documents.filter(doc => doc.id !== documentId);
      setDocuments(optimisticDocuments);

      // Create rollback function
      const rollback = () => {
        setDocuments(originalDocuments);
      };

      // Set up optimistic state with rollback timeout
      createOptimisticState(documentId, originalDocuments, rollback);

      try {
        // Perform actual delete operation
        const success = await documentOperations.deleteDocument(projectId, documentId, document.name);

        if (success) {
          confirmOptimisticState(documentId, 'delete');
          return true;
        } else {
          // Operation failed but not due to permission error
          rollbackOptimisticState(documentId, 'delete', new Error('Delete failed'), rollback);
          return false;
        }
      } catch (error) {
        // Operation failed with error
        rollbackOptimisticState(documentId, 'delete', error, rollback);
        return false;
      } finally {
        if (showLoadingStates) {
          setDocumentLoading(documentId, 'delete', false);
        }
      }
    },
    [
      documentOperations,
      showLoadingStates,
      setDocumentLoading,
      createOptimisticState,
      confirmOptimisticState,
      rollbackOptimisticState,
    ]
  );

  // Optimistic update document
  const optimisticUpdateDocument = useCallback(
    async (
      projectId: string,
      documentId: string,
      updates: Partial<Document>,
      documents: Document[],
      setDocuments: (docs: Document[]) => void
    ): Promise<Document | null> => {
      if (showLoadingStates) {
        setDocumentLoading(documentId, 'update', true);
      }

      // Store original documents array for rollback
      const originalDocuments = [...documents];

      // Find the document to update
      const documentIndex = documents.findIndex(doc => doc.id === documentId);
      if (documentIndex === -1) {
        if (showLoadingStates) {
          setDocumentLoading(documentId, 'update', false);
        }
        return null;
      }

      // Optimistically update document in UI
      const optimisticDocuments = [...documents];
      optimisticDocuments[documentIndex] = {
        ...optimisticDocuments[documentIndex],
        ...updates,
      };
      setDocuments(optimisticDocuments);

      // Create rollback function
      const rollback = () => {
        setDocuments(originalDocuments);
      };

      // Set up optimistic state with rollback timeout
      createOptimisticState(documentId, originalDocuments, rollback);

      try {
        // Perform actual update operation
        const updatedDocument = await documentOperations.updateDocument(
          projectId,
          documentId,
          updates,
          documents[documentIndex].name
        );

        if (updatedDocument) {
          // Update with actual server response
          const finalDocuments = [...documents];
          finalDocuments[documentIndex] = updatedDocument;
          setDocuments(finalDocuments);

          confirmOptimisticState(documentId, 'update');
          return updatedDocument;
        } else {
          // Operation failed but not due to permission error
          rollbackOptimisticState(documentId, 'update', new Error('Update failed'), rollback);
          return null;
        }
      } catch (error) {
        // Operation failed with error
        rollbackOptimisticState(documentId, 'update', error, rollback);
        return null;
      } finally {
        if (showLoadingStates) {
          setDocumentLoading(documentId, 'update', false);
        }
      }
    },
    [
      documentOperations,
      showLoadingStates,
      setDocumentLoading,
      createOptimisticState,
      confirmOptimisticState,
      rollbackOptimisticState,
    ]
  );

  // Optimistic replace document
  const optimisticReplaceDocument = useCallback(
    async (
      projectId: string,
      documentId: string,
      file: File,
      documents: Document[],
      setDocuments: (docs: Document[]) => void
    ): Promise<Document | null> => {
      if (showLoadingStates) {
        setDocumentLoading(documentId, 'replace', true);
      }

      // Store original documents array for rollback
      const originalDocuments = [...documents];

      // Find the document to replace
      const documentIndex = documents.findIndex(doc => doc.id === documentId);
      if (documentIndex === -1) {
        if (showLoadingStates) {
          setDocumentLoading(documentId, 'replace', false);
        }
        return null;
      }

      // Optimistically update document with new file info
      const optimisticDocuments = [...documents];
      optimisticDocuments[documentIndex] = {
        ...optimisticDocuments[documentIndex],
        name: file.name,
        size: file.size,
        // Add a visual indicator that this is being processed
        isUploading: true,
      } as Document;
      setDocuments(optimisticDocuments);

      // Create rollback function
      const rollback = () => {
        setDocuments(originalDocuments);
      };

      // Set up optimistic state with rollback timeout
      createOptimisticState(documentId, originalDocuments, rollback);

      try {
        // Perform actual replace operation
        const replacedDocument = await documentOperations.replaceDocument(
          projectId,
          documentId,
          file,
          documents[documentIndex].name
        );

        if (replacedDocument) {
          // Update with actual server response
          const finalDocuments = [...documents];
          finalDocuments[documentIndex] = {
            ...replacedDocument,
            isUploading: false,
          } as Document;
          setDocuments(finalDocuments);

          confirmOptimisticState(documentId, 'replace');
          return replacedDocument;
        } else {
          // Operation failed but not due to permission error
          rollbackOptimisticState(documentId, 'replace', new Error('Replace failed'), rollback);
          return null;
        }
      } catch (error) {
        // Operation failed with error
        rollbackOptimisticState(documentId, 'replace', error, rollback);
        return null;
      } finally {
        if (showLoadingStates) {
          setDocumentLoading(documentId, 'replace', false);
        }
      }
    },
    [
      documentOperations,
      showLoadingStates,
      setDocumentLoading,
      createOptimisticState,
      confirmOptimisticState,
      rollbackOptimisticState,
    ]
  );

  // Optimistic upload document
  const optimisticUploadDocument = useCallback(
    async (
      projectId: string,
      file: File,
      documents: Document[],
      setDocuments: (docs: Document[]) => void,
      category?: string,
      description?: string
    ): Promise<Document | null> => {
      // Generate temporary ID for optimistic document
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

      if (showLoadingStates) {
        setDocumentLoading(tempId, 'upload', true);
      }

      // Store original documents array for rollback
      const originalDocuments = [...documents];

      // Create optimistic document
      const optimisticDocument: Document = {
        id: tempId,
        name: file.name,
        size: file.size,
        category: category || 'other',
        description: description || '',
        uploadedAt: new Date().toISOString(),
        isUploading: true,
        // Add other required fields with temporary values
        projectId,
        url: '',
        mimeType: file.type,
        uploadedBy: 'current-user', // Will be set by server
      } as Document;

      // Optimistically add document to UI
      const optimisticDocuments = [...documents, optimisticDocument];
      setDocuments(optimisticDocuments);

      // Create rollback function
      const rollback = () => {
        setDocuments(originalDocuments);
      };

      // Set up optimistic state with rollback timeout
      createOptimisticState(tempId, originalDocuments, rollback);

      try {
        // Perform actual upload operation
        const uploadedDocument = await documentOperations.uploadDocument(projectId, file, category, description);

        if (uploadedDocument) {
          // Replace optimistic document with actual server response
          const finalDocuments = documents.filter(doc => doc.id !== tempId);
          finalDocuments.push({
            ...uploadedDocument,
            isUploading: false,
          } as Document);
          setDocuments(finalDocuments);

          confirmOptimisticState(tempId, 'upload');
          return uploadedDocument;
        } else {
          // Operation failed but not due to permission error
          rollbackOptimisticState(tempId, 'upload', new Error('Upload failed'), rollback);
          return null;
        }
      } catch (error) {
        // Operation failed with error
        rollbackOptimisticState(tempId, 'upload', error, rollback);
        return null;
      } finally {
        if (showLoadingStates) {
          setDocumentLoading(tempId, 'upload', false);
        }
      }
    },
    [
      documentOperations,
      showLoadingStates,
      setDocumentLoading,
      createOptimisticState,
      confirmOptimisticState,
      rollbackOptimisticState,
    ]
  );
  // Optimistic bulk delete documents
  const optimisticBulkDeleteDocuments = useCallback(
    async (
      projectId: string,
      documentsToDelete: Document[],
      allDocuments: Document[],
      setDocuments: (docs: Document[]) => void
    ): Promise<{
      successful: string[];
      failed: Array<{ documentId: string; documentName?: string; error: any }>;
    }> => {
      const documentIds = documentsToDelete.map(doc => doc.id);
      const bulkOperationId = `bulk-delete-${Date.now()}`;

      if (showLoadingStates) {
        documentIds.forEach(id => setDocumentLoading(id, 'bulk-delete', true));
      }

      // Store original documents array for rollback
      const originalDocuments = [...allDocuments];

      // Optimistically remove documents from UI
      const optimisticDocuments = allDocuments.filter(doc => !documentIds.includes(doc.id));
      setDocuments(optimisticDocuments);

      // Create rollback function
      const rollback = () => {
        setDocuments(originalDocuments);
      };

      // Set up optimistic state for the bulk operation
      createOptimisticState(bulkOperationId, originalDocuments, rollback);

      try {
        // Perform actual bulk delete operation
        const result = await documentOperations.bulkDeleteDocuments(
          projectId,
          documentsToDelete.map(doc => ({ id: doc.id, name: doc.name }))
        );

        if (result.successful.length > 0 || result.failed.length === 0) {
          // Some or all operations succeeded
          if (result.failed.length > 0) {
            // Partial success - restore failed documents to UI
            const failedIds = result.failed.map(f => f.documentId);
            const documentsToRestore = originalDocuments.filter(doc => failedIds.includes(doc.id));
            const finalDocuments = [...optimisticDocuments, ...documentsToRestore];
            setDocuments(finalDocuments);
          }

          confirmOptimisticState(bulkOperationId, 'bulk-delete');
          return result;
        } else {
          // All operations failed
          rollbackOptimisticState(bulkOperationId, 'bulk-delete', new Error('All bulk operations failed'), rollback);
          return result;
        }
      } catch (error) {
        // Bulk operation failed with error
        rollbackOptimisticState(bulkOperationId, 'bulk-delete', error, rollback);
        return {
          successful: [],
          failed: documentsToDelete.map(doc => ({
            documentId: doc.id,
            documentName: doc.name,
            error,
          })),
        };
      } finally {
        if (showLoadingStates) {
          documentIds.forEach(id => setDocumentLoading(id, 'bulk-delete', false));
        }
      }
    },
    [
      documentOperations,
      showLoadingStates,
      setDocumentLoading,
      createOptimisticState,
      confirmOptimisticState,
      rollbackOptimisticState,
    ]
  );

  // Check if document is in optimistic state
  const isDocumentOptimistic = useCallback(
    (documentId: string): boolean => {
      return optimisticStates.has(documentId);
    },
    [optimisticStates]
  );

  // Get loading state for document operation
  const getDocumentLoadingState = useCallback(
    (documentId: string, operation: string): boolean => {
      const docStates = loadingStates.get(documentId);
      return docStates ? docStates.has(operation) : false;
    },
    [loadingStates]
  );

  // Cleanup on unmount
  React.useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      clearOptimisticStates();
    };
  }, [clearOptimisticStates]);

  return {
    optimisticDeleteDocument,
    optimisticUpdateDocument,
    optimisticReplaceDocument,
    optimisticUploadDocument,
    optimisticBulkDeleteDocuments,
    isDocumentOptimistic,
    getDocumentLoadingState,
    clearOptimisticStates,
  };
}

/**
 * Higher-order component that provides optimistic document operations
 * to child components through context
 */

const OptimisticDocumentOperationsContext = createContext<OptimisticDocumentOperationsReturn | null>(null);

interface OptimisticDocumentOperationsProviderProps {
  children: React.ReactNode;
  options?: OptimisticDocumentOperationsOptions;
}

export function OptimisticDocumentOperationsProvider({ children, options }: OptimisticDocumentOperationsProviderProps) {
  const optimisticOperations = useOptimisticDocumentOperations(options);

  return (
    <OptimisticDocumentOperationsContext.Provider value={optimisticOperations}>
      {children}
    </OptimisticDocumentOperationsContext.Provider>
  );
}

/**
 * Hook to access optimistic document operations from context
 */
export function useOptimisticDocumentOperationsContext(): OptimisticDocumentOperationsReturn {
  const context = useContext(OptimisticDocumentOperationsContext);

  if (!context) {
    throw new Error('useOptimisticDocumentOperationsContext must be used within OptimisticDocumentOperationsProvider');
  }

  return context;
}

/**
 * Utility hook that combines regular and optimistic document operations
 * Provides a unified interface that automatically uses optimistic updates when state setters are provided
 */
export function useDocumentOperationsWithOptimisticUpdates(options?: OptimisticDocumentOperationsOptions) {
  const regularOperations = useDocumentOperations();
  const optimisticOperations = useOptimisticDocumentOperations(options);

  return {
    // Regular operations (no state management)
    ...regularOperations,

    // Optimistic operations (with state management)
    ...optimisticOperations,

    // Utility functions
    isDocumentOptimistic: optimisticOperations.isDocumentOptimistic,
    getDocumentLoadingState: optimisticOperations.getDocumentLoadingState,
    clearOptimisticStates: optimisticOperations.clearOptimisticStates,
  };
}
