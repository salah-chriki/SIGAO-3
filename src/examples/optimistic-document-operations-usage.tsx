/**
 * Example usage of optimistic document operations with rollback functionality
 * 
 * This example demonstrates how to integrate optimistic UI updates with
 * document operations, including error handling and smooth transitions.
 */

import React, { useState, useCallback } from 'react';
import { 
  useOptimisticDocumentOperations,
  OptimisticDocumentOperationsProvider,
  useDocumentOperationsWithOptimisticUpdates
} from '@/hooks/use-optimistic-document-operations';
import {
  OptimisticTransition,
  OptimisticListTransition,
  ErrorRecoveryAlert,
  useErrorRecovery
} from '@/components/shared/document-management/optimistic-ui-transitions';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Trash2, Edit, Upload, RefreshCw } from 'lucide-react';
import type { Document } from '@/models/project';

// Mock documents for demonstration
const mockDocuments: Document[] = [
  {
    id: 'doc-1',
    name: 'Project Proposal.pdf',
    size: 1024000,
    category: 'plans techniques',
    uploadedAt: '2024-01-15T10:00:00Z',
    uploadedBy: 'user-123',
    uploadedByUser: {
      id: 'user-123',
      name: 'John Doe',
      email: 'john@example.com',
      role: 'ST'

    },
    projectId: 'project-1',
    url: '/documents/doc-1.pdf',
    mimeType: 'application/pdf'
  },
  {
    id: 'doc-2',
    name: 'Budget Analysis.xlsx',
    size: 512000,
    category: 'financial',
    uploadedAt: '2024-01-16T14:30:00Z',
    uploadedBy: 'user-456',
    uploadedByUser: {
      id: 'user-456',
      name: 'Jane Smith',
      email: 'jane@example.com',
      role: 'ST'
    },
    projectId: 'project-1',
    url: '/documents/doc-2.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  }
];

/**
 * Basic example of optimistic document operations
 */
export function BasicOptimisticExample() {
  const [documents, setDocuments] = useState<Document[]>(mockDocuments);
  const [projectId] = useState('project-1');
  
  const optimisticOps = useOptimisticDocumentOperations({
    optimisticTimeout: 3000,
    onRollback: (operation, documentId, error) => {
      console.log(`Operation ${operation} rolled back for document ${documentId}:`, error);
    },
    onConfirm: (operation, documentId) => {
      console.log(`Operation ${operation} confirmed for document ${documentId}`);
    }
  });
  
  const handleDelete = useCallback(async (document: Document) => {
    const success = await optimisticOps.optimisticDeleteDocument(
      projectId,
      document,
      documents,
      setDocuments
    );
    
    if (success) {
      console.log(`Document ${document.name} deleted successfully`);
    }
  }, [optimisticOps, projectId, documents]);
  
  const handleUpdate = useCallback(async (documentId: string, updates: Partial<Document>) => {
    const result = await optimisticOps.optimisticUpdateDocument(
      projectId,
      documentId,
      updates,
      documents,
      setDocuments
    );
    
    if (result) {
      console.log(`Document ${documentId} updated successfully`);
    }
  }, [optimisticOps, projectId, documents]);
  
  return (
    <Card className="w-full max-w-4xl">
      <CardHeader>
        <CardTitle>Optimistic Document Operations - Basic Example</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {documents.map((document) => (
            <OptimisticTransition
              key={document.id}
              isOptimistic={optimisticOps.isDocumentOptimistic(document.id)}
              isLoading={optimisticOps.getDocumentLoadingState(document.id, 'delete') || 
                        optimisticOps.getDocumentLoadingState(document.id, 'update')}
              operation="delete"
            >
              <div className="flex items-center justify-between p-4 border rounded-lg">
                <div>
                  <h3 className="font-medium">{document.name}</h3>
                  <p className="text-sm text-gray-500">
                    Uploaded by {document.uploadedByUser?.name}
                  </p>
                  {optimisticOps.isDocumentOptimistic(document.id) && (
                    <Badge variant="outline" className="mt-1">
                      Optimistic State
                    </Badge>
                  )}
                </div>
                
                <div className="flex space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleUpdate(document.id, { 
                      name: `${document.name} (Updated)` 
                    })}
                    disabled={optimisticOps.getDocumentLoadingState(document.id, 'update')}
                  >
                    <Edit className="h-4 w-4 mr-1" />
                    Update
                  </Button>
                  
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleDelete(document)}
                    disabled={optimisticOps.getDocumentLoadingState(document.id, 'delete')}
                  >
                    <Trash2 className="h-4 w-4 mr-1" />
                    Delete
                  </Button>
                </div>
              </div>
            </OptimisticTransition>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Advanced example with error recovery and bulk operations
 */
export function AdvancedOptimisticExample() {
  const [documents, setDocuments] = useState<Document[]>(mockDocuments);
  const [selectedDocuments, setSelectedDocuments] = useState<Set<string>>(new Set());
  const [projectId] = useState('project-1');
  
  const optimisticOps = useOptimisticDocumentOperations({
    optimisticTimeout: 5000,
    showLoadingStates: true
  });
  
  const errorRecovery = useErrorRecovery();
  
  const handleBulkDelete = useCallback(async () => {
    const documentsToDelete = documents.filter(doc => selectedDocuments.has(doc.id));
    
    try {
      const result = await optimisticOps.optimisticBulkDeleteDocuments(
        projectId,
        documentsToDelete,
        documents,
        setDocuments
      );
      
      if (result.failed.length > 0) {
        errorRecovery.showError(new Error(
          `${result.failed.length} documents could not be deleted`
        ));
      } else {
        setSelectedDocuments(new Set());
      }
    } catch (error) {
      errorRecovery.showError(error);
    }
  }, [optimisticOps, projectId, documents, selectedDocuments, errorRecovery]);
  
  const handleFileUpload = useCallback(async (file: File) => {
    try {
      const result = await optimisticOps.optimisticUploadDocument(
        projectId,
        file,
        documents,
        setDocuments,
        'other',
        'Uploaded via optimistic UI'
      );
      
      if (!result) {
        errorRecovery.showError(new Error('Upload failed'));
      }
    } catch (error) {
      errorRecovery.showError(error);
    }
  }, [optimisticOps, projectId, documents, errorRecovery]);
  
  const toggleDocumentSelection = (documentId: string) => {
    setSelectedDocuments(prev => {
      const newSet = new Set(prev);
      if (newSet.has(documentId)) {
        newSet.delete(documentId);
      } else {
        newSet.add(documentId);
      }
      return newSet;
    });
  };
  
  // Prepare items for optimistic list transition
  const listItems = documents.map(doc => ({
    ...doc,
    isOptimistic: optimisticOps.isDocumentOptimistic(doc.id),
    isLoading: optimisticOps.getDocumentLoadingState(doc.id, 'delete') ||
               optimisticOps.getDocumentLoadingState(doc.id, 'update') ||
               optimisticOps.getDocumentLoadingState(doc.id, 'bulk-delete'),
    operation: 'delete' as const
  }));
  
  return (
    <Card className="w-full max-w-4xl">
      <CardHeader>
        <CardTitle>Advanced Optimistic Operations with Error Recovery</CardTitle>
      </CardHeader>
      <CardContent>
        <ErrorRecoveryAlert
          show={!!errorRecovery.error}
          error={errorRecovery.error}
          operation="document operation"
          onRetry={() => errorRecovery.retry(handleBulkDelete)}
          onDismiss={errorRecovery.clearError}
          canRetry={errorRecovery.canRetry}
        />
        
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Button
              variant="destructive"
              size="sm"
              onClick={handleBulkDelete}
              disabled={selectedDocuments.size === 0}
            >
              <Trash2 className="h-4 w-4 mr-1" />
              Delete Selected ({selectedDocuments.size})
            </Button>
            
            <input
              type="file"
              id="file-upload"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file);
              }}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => document.getElementById('file-upload')?.click()}
            >
              <Upload className="h-4 w-4 mr-1" />
              Upload File
            </Button>
          </div>
          
          <Button
            variant="ghost"
            size="sm"
            onClick={optimisticOps.clearOptimisticStates}
          >
            <RefreshCw className="h-4 w-4 mr-1" />
            Clear States
          </Button>
        </div>
        
        <OptimisticListTransition
          items={listItems}
          renderItem={(document) => (
            <div className="flex items-center justify-between p-4 border rounded-lg">
              <div className="flex items-center space-x-3">
                <input
                  type="checkbox"
                  checked={selectedDocuments.has(document.id)}
                  onChange={() => toggleDocumentSelection(document.id)}
                  className="rounded"
                />
                
                <div>
                  <h3 className="font-medium">{document.name}</h3>
                  <p className="text-sm text-gray-500">
                    {document.uploadedByUser?.name} • {document.category}
                  </p>
                  
                  <div className="flex items-center space-x-2 mt-1">
                    {document.isOptimistic && (
                      <Badge variant="outline" className="text-xs">
                        Optimistic
                      </Badge>
                    )}
                    {document.isLoading && (
                      <Badge variant="secondary" className="text-xs">
                        Processing...
                      </Badge>
                    )}
                    {document.isUploading && (
                      <Badge variant="default" className="text-xs">
                        Uploading...
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        />
      </CardContent>
    </Card>
  );
}

/**
 * Provider wrapper example showing how to use the context
 */
export function OptimisticOperationsWithProvider() {
  return (
    <DocumentOwnershipProvider>
      <OptimisticDocumentOperationsProvider
        options={{
          optimisticTimeout: 4000,
          showLoadingStates: true,
          onRollback: (operation, documentId, error) => {
            console.log(`Rollback: ${operation} for ${documentId}`, error);
          },
          onConfirm: (operation, documentId) => {
            console.log(`Confirmed: ${operation} for ${documentId}`);
          }
        }}
      >
        <div className="space-y-8 p-6">
          <BasicOptimisticExample />
          <AdvancedOptimisticExample />
        </div>
      </OptimisticDocumentOperationsProvider>
    </DocumentOwnershipProvider>
  );
}

/**
 * Unified operations example using the combined hook
 */
export function UnifiedOptimisticExample() {
  const [documents, setDocuments] = useState<Document[]>(mockDocuments);
  const [projectId] = useState('project-1');
  
  // This hook provides both regular and optimistic operations
  const operations = useDocumentOperationsWithOptimisticUpdates({
    optimisticTimeout: 3000,
    showLoadingStates: true
  });
  
  const handleOptimisticDelete = useCallback(async (document: Document) => {
    // Uses optimistic update with state management
    await operations.optimisticDeleteDocument(
      projectId,
      document,
      documents,
      setDocuments
    );
  }, [operations, projectId, documents]);
  
  const handleRegularDelete = useCallback(async (document: Document) => {
    // Uses regular operation without state management
    await operations.deleteDocument(projectId, document.id, document.name);
    // You would need to manually refresh the document list here
  }, [operations, projectId]);
  
  return (
    <Card className="w-full max-w-4xl">
      <CardHeader>
        <CardTitle>Unified Operations Example</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {documents.map((document) => (
            <div key={document.id} className="flex items-center justify-between p-4 border rounded-lg">
              <div>
                <h3 className="font-medium">{document.name}</h3>
                <p className="text-sm text-gray-500">
                  Uploaded by {document.uploadedByUser?.name}
                </p>
              </div>
              
              <div className="flex space-x-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleOptimisticDelete(document)}
                >
                  Optimistic Delete
                </Button>
                
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => handleRegularDelete(document)}
                >
                  Regular Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}