/**
 * Example usage of the permission error handling system
 * 
 * This file demonstrates how to integrate the permission error handling
 * components and utilities into document-related components.
 */

import React, { useState } from 'react';
import { PermissionErrorHandler, usePermissionErrors, InlinePermissionError } from '@/components/shared/PermissionErrorHandler';
import { useDocumentOperations, canUserModifyDocument, getOperationRestrictionMessage } from '@/lib/api-middleware/document-operations';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Trash2, Edit, Upload, AlertTriangle } from 'lucide-react';

// Example document type
interface ExampleDocument {
  id: string;
  name: string;
  uploadedBy?: string;
  uploadedByUser?: {
    id: string;
    name: string;
    email: string;
    role:string;
  };
}

// Example current user
interface ExampleUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'user';
}

/**
 * Example 1: Document list with permission-aware actions
 */
export function DocumentListExample() {
  const [documents] = useState<ExampleDocument[]>([
    {
      id: 'doc-1',
      name: 'My Document.pdf',
      uploadedBy: 'user-123',
      uploadedByUser: { id: 'user-123', name: 'Current User', email: 'user@example.com',role: 'st' }
    },
    {
      id: 'doc-2', 
      name: 'Other Document.pdf',
      uploadedBy: 'user-456',
      uploadedByUser: { id: 'user-456', name: 'Other User', email: 'other@example.com',role: 'st' }
    }
  ]);

  const [currentUser] = useState<ExampleUser>({
    id: 'user-123',
    name: 'Current User',
    email: 'user@example.com',
    role: 'user'
  });

  const { deleteDocument, updateDocument } = useDocumentOperations();

  const handleDelete = async (doc: ExampleDocument) => {
    const success = await deleteDocument('project-1', doc.id, doc.name);
    if (success) {
      console.log('Document deleted successfully');
    }
  };

  const handleEdit = async (doc: ExampleDocument) => {
    const updated = await updateDocument('project-1', doc.id, { name: 'Updated Name' }, doc.name);
    if (updated) {
      console.log('Document updated successfully');
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold">Document List with Permission Handling</h2>
      
      {documents.map((doc) => {
        const canModify = canUserModifyDocument(doc, currentUser.id, currentUser.role === 'admin');
        const restrictionMessage = getOperationRestrictionMessage(doc, currentUser.id, currentUser.role === 'admin');
        
        return (
          <Card key={doc.id}>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>{doc.name}</span>
                <div className="flex space-x-2">
                  {canModify ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEdit(doc)}
                      >
                        <Edit className="h-4 w-4 mr-1" />
                        Modifier
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleDelete(doc)}
                      >
                        <Trash2 className="h-4 w-4 mr-1" />
                        Supprimer
                      </Button>
                    </>
                  ) : (
                    <div className="flex items-center space-x-2">
                      <Button variant="outline" size="sm" disabled title={restrictionMessage || undefined}>
                        <Edit className="h-4 w-4 mr-1" />
                        Modifier
                      </Button>
                      <Button variant="destructive" size="sm" disabled title={restrictionMessage || undefined}>
                        <Trash2 className="h-4 w-4 mr-1" />
                        Supprimer
                      </Button>
                    </div>
                  )}
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Propriétaire: {doc.uploadedByUser?.name || 'Inconnu'}
              </p>
              {restrictionMessage && (
                <Alert className="mt-2">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription className="text-xs">
                    {restrictionMessage}
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

/**
 * Example 2: Component with inline error handling
 */
export function DocumentActionsWithInlineErrors() {
  const { currentError, clearError } = usePermissionErrors();
  const { deleteDocument } = useDocumentOperations();
  
  const handleDeleteWithInlineError = async () => {
    // This will trigger a permission error for demonstration
    await deleteDocument('project-1', 'restricted-doc', 'Restricted Document.pdf');
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold">Inline Error Handling Example</h2>
      
      <Button onClick={handleDeleteWithInlineError} variant="destructive">
        Delete Restricted Document (Will Fail)
      </Button>
      
      {/* Inline error display */}
      <InlinePermissionError 
        error={currentError} 
        onDismiss={clearError}
        className="mt-4"
      />
    </div>
  );
}

/**
 * Example 3: Bulk operations with mixed permissions
 */
export function BulkOperationsExample() {
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const { bulkDeleteDocuments } = useDocumentOperations();
  
  const documents = [
    { id: 'doc-1', name: 'My Doc 1.pdf' },
    { id: 'doc-2', name: 'My Doc 2.pdf' },
    { id: 'doc-3', name: 'Other User Doc.pdf' }, // This will fail
  ];

  const handleBulkDelete = async () => {
    const docsToDelete = documents.filter(doc => selectedDocs.includes(doc.id));
    const result = await bulkDeleteDocuments('project-1', docsToDelete);
    
    console.log('Bulk delete result:', result);
    setSelectedDocs([]);
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold">Bulk Operations Example</h2>
      
      <div className="space-y-2">
        {documents.map((doc) => (
          <label key={doc.id} className="flex items-center space-x-2">
            <input
              type="checkbox"
              checked={selectedDocs.includes(doc.id)}
              onChange={(e) => {
                if (e.target.checked) {
                  setSelectedDocs([...selectedDocs, doc.id]);
                } else {
                  setSelectedDocs(selectedDocs.filter(id => id !== doc.id));
                }
              }}
            />
            <span>{doc.name}</span>
          </label>
        ))}
      </div>
      
      <Button 
        onClick={handleBulkDelete}
        disabled={selectedDocs.length === 0}
        variant="destructive"
      >
        Delete Selected ({selectedDocs.length})
      </Button>
    </div>
  );
}

/**
 * Example 4: Complete page with global error handler
 */
export function CompletePageExample() {
  return (
    <div className="container mx-auto p-6 space-y-8">
      {/* Global error handler - typically in layout */}
      <PermissionErrorHandler 
        showAsToast={true}
        maxErrors={3}
        autoDismissTimeout={8000}
        className="fixed top-4 right-4 z-50 max-w-md"
      />
      
      <h1 className="text-2xl font-bold">Permission Error Handling Examples</h1>
      
      <DocumentListExample />
      <DocumentActionsWithInlineErrors />
      <BulkOperationsExample />
    </div>
  );
}