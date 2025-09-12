import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { 
  DocumentActions,
  DocumentItem,
  BulkOperationProgress,
  PermissionLoadingIndicator,
  PermissionValidationStatus,
  usePermissionLoading,
  useBulkPermissionLoading,
  useDocumentOperationsWithLoading,
  usePermissionValidation
} from '@/components/shared/document-management';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import { Trash2, Edit, Download, RefreshCw, CheckCircle2 } from 'lucide-react';
import type { Document, User } from '@/lib/types';

// Mock data
const mockUser: User = {
  id: 'user-1',
  name: 'Jean Dupont',
  email: 'jean.dupont@example.com',
  role: 'st'
};

const mockDocuments: Document[] = [
  {
    id: 'doc-1',
    name: 'Document 1.pdf',
    category: 'DossierAppelOffres',
    size: 1024000,
    uploadedAt: '2024-01-15T10:00:00Z',
    uploadedBy: 'user-1',
    uploadedByUser: mockUser,
    url: '#'
  },
  {
    id: 'doc-2',
    name: 'Document 2.pdf',
    category: 'CahierClausesTechniquesParticulieres',
    size: 2048000,
    uploadedAt: '2024-01-16T11:00:00Z',
    uploadedBy: 'user-2',
    uploadedByUser: {
      id: 'user-2',
      name: 'Marie Martin',
      email: 'marie.martin@example.com',
      role: 'user'
    },
    url: '#'
  },
  {
    id: 'doc-3',
    name: 'Document 3.pdf',
    category: 'ReglementsConsultation',
    size: 512000,
    uploadedAt: '2024-01-17T12:00:00Z',
    uploadedBy: 'user-1',
    uploadedByUser: mockUser,
    url: '#'
  }
];

/**
 * Example 1: Basic permission loading states
 */
export function BasicPermissionLoadingExample() {
  const { loadingStates, setPermissionLoading, setActionLoading, clearLoading } = usePermissionLoading();

  const simulatePermissionCheck = async () => {
    setPermissionLoading(true, 'doc-1');
    await new Promise(resolve => setTimeout(resolve, 2000));
    clearLoading('doc-1');
  };

  const simulateAction = async (actionType: 'edit' | 'delete') => {
    setActionLoading(true, actionType, 'doc-1');
    await new Promise(resolve => setTimeout(resolve, 1500));
    clearLoading('doc-1');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>États de chargement des permissions</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Button onClick={simulatePermissionCheck} disabled={loadingStates.isCheckingPermissions}>
            Vérifier les permissions
          </Button>
          <Button onClick={() => simulateAction('edit')} disabled={loadingStates.isPerformingAction}>
            Simuler modification
          </Button>
          <Button onClick={() => simulateAction('delete')} disabled={loadingStates.isPerformingAction}>
            Simuler suppression
          </Button>
        </div>

        <PermissionLoadingIndicator
          isLoading={loadingStates.isCheckingPermissions || loadingStates.isPerformingAction}
          variant="badge"
        />

        <PermissionValidationStatus
          isValidating={loadingStates.isCheckingPermissions}
          hasPermission={!loadingStates.isCheckingPermissions ? true : undefined}
        />

        <Alert>
          <AlertDescription>
            État actuel: {JSON.stringify(loadingStates, null, 2)}
          </AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  );
}

/**
 * Example 2: Document actions with loading states
 */
export function DocumentActionsWithLoadingExample() {
  const [selectedDocument] = useState(mockDocuments[0]);

  const { wrappedHandlers, loadingStates } = useDocumentOperationsWithLoading({
    onView: async (doc) => {
      console.log('Viewing document:', doc.name);
      await new Promise(resolve => setTimeout(resolve, 1000));
    },
    onDownload: async (doc) => {
      console.log('Downloading document:', doc.name);
      await new Promise(resolve => setTimeout(resolve, 2000));
    },
    onEditMetadata: async (doc) => {
      console.log('Editing metadata:', doc.name);
      await new Promise(resolve => setTimeout(resolve, 1500));
    },
    onUpdateFile: async (doc) => {
      console.log('Updating file:', doc.name);
      await new Promise(resolve => setTimeout(resolve, 3000));
    },
    onDelete: async (doc) => {
      console.log('Deleting document:', doc.name);
      await new Promise(resolve => setTimeout(resolve, 2000));
    },
  });

  return (
    <DocumentOwnershipProvider currentUser={mockUser}>
      <Card>
        <CardHeader>
          <CardTitle>Actions de document avec états de chargement</CardTitle>
        </CardHeader>
        <CardContent>
          <DocumentActions
            document={selectedDocument}
            managementMode="overview"
            loadingStates={loadingStates}
            onView={wrappedHandlers.onView}
            onDownload={wrappedHandlers.onDownload}
            onEditMetadata={wrappedHandlers.onEditMetadata}
            onUpdateFile={wrappedHandlers.onUpdateFile}
            onDelete={wrappedHandlers.onDelete}
          />
          
          <div className="mt-4">
            <Badge variant="outline">
              État: {loadingStates.isPerformingAction ? `${loadingStates.actionType} en cours...` : 'Prêt'}
            </Badge>
          </div>
        </CardContent>
      </Card>
    </DocumentOwnershipProvider>
  );
}

/**
 * Example 3: Bulk operations with progress
 */
export function BulkOperationsWithProgressExample() {
  const {
    bulkLoadingState,
    startBulkValidation,
    startBulkAction,
    updateProgress,
    completeBulkOperation,
    resetBulkState
  } = useBulkPermissionLoading();

  const simulateBulkDelete = async () => {
    // Start validation
    startBulkValidation(mockDocuments.length);
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Start bulk action
    startBulkAction('delete', mockDocuments.length);

    // Simulate processing each document
    for (let i = 0; i < mockDocuments.length; i++) {
      await new Promise(resolve => setTimeout(resolve, 800));
      
      // Simulate some failures and skips
      const failed = i === 1 ? [mockDocuments[i].id] : [];
      const skipped = i === 0 && mockDocuments[i].uploadedBy !== mockUser.id ? [mockDocuments[i].id] : [];
      
      updateProgress(i + 1, failed, skipped);
    }

    // Complete operation
    await new Promise(resolve => setTimeout(resolve, 500));
    completeBulkOperation();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Opérations en lot avec indicateurs de progression</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Button 
            onClick={simulateBulkDelete}
            disabled={bulkLoadingState.isValidatingPermissions || bulkLoadingState.isPerformingBulkAction}
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Supprimer en lot
          </Button>
          <Button onClick={resetBulkState} variant="outline">
            <RefreshCw className="h-4 w-4 mr-2" />
            Réinitialiser
          </Button>
        </div>

        <BulkOperationProgress loadingState={bulkLoadingState} />

        <div className="text-sm text-muted-foreground">
          Documents sélectionnés: {mockDocuments.length}
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Example 4: Permission validation hook
 */
export function PermissionValidationExample() {
  const { validatePermissions, isValidating, validatingDocumentId } = usePermissionValidation();
  const [validationResults, setValidationResults] = useState<Record<string, boolean>>({});

  const checkDocumentPermission = async (documentId: string) => {
    const hasPermission = await validatePermissions(documentId, async () => {
      // Simulate API call to check permissions
      await new Promise(resolve => setTimeout(resolve, 1500));
      return Math.random() > 0.3; // 70% chance of having permission
    });

    setValidationResults(prev => ({
      ...prev,
      [documentId]: hasPermission
    }));
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Validation des permissions</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          {mockDocuments.map(doc => (
            <div key={doc.id} className="flex items-center justify-between p-2 border rounded">
              <span className="text-sm">{doc.name}</span>
              <div className="flex items-center gap-2">
                {validationResults[doc.id] !== undefined && (
                  <Badge variant={validationResults[doc.id] ? 'success' : 'destructive'}>
                    {validationResults[doc.id] ? (
                      <>
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                        Autorisé
                      </>
                    ) : (
                      'Non autorisé'
                    )}
                  </Badge>
                )}
                <Button
                  size="sm"
                  onClick={() => checkDocumentPermission(doc.id)}
                  disabled={isValidating && validatingDocumentId === doc.id}
                >
                  {isValidating && validatingDocumentId === doc.id ? (
                    'Vérification...'
                  ) : (
                    'Vérifier'
                  )}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Example 5: Document list with loading states
 */
export function DocumentListWithLoadingExample() {
  const { wrappedHandlers, loadingStates } = useDocumentOperationsWithLoading({
    onView: async (doc) => {
      console.log('Viewing:', doc.name);
      await new Promise(resolve => setTimeout(resolve, 1000));
    },
    onDownload: async (doc) => {
      console.log('Downloading:', doc.name);
      await new Promise(resolve => setTimeout(resolve, 2000));
    },
    onEditMetadata: async (doc) => {
      console.log('Editing:', doc.name);
      await new Promise(resolve => setTimeout(resolve, 1500));
    },
    onUpdateFile: async (doc) => {
      console.log('Updating:', doc.name);
      await new Promise(resolve => setTimeout(resolve, 2500));
    },
    onDelete: async (doc) => {
      console.log('Deleting:', doc.name);
      await new Promise(resolve => setTimeout(resolve, 2000));
    },
  });

  return (
    <DocumentOwnershipProvider currentUser={mockUser}>
      <Card>
        <CardHeader>
          <CardTitle>Liste de documents avec états de chargement</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {mockDocuments.map(doc => (
            <DocumentItem
              key={doc.id}
              document={doc}
              managementMode="overview"
              onView={wrappedHandlers.onView}
              onDownload={wrappedHandlers.onDownload}
              onEditMetadata={wrappedHandlers.onEditMetadata}
              onUpdateFile={wrappedHandlers.onUpdateFile}
              onDelete={wrappedHandlers.onDelete}
            />
          ))}
        </CardContent>
      </Card>
    </DocumentOwnershipProvider>
  );
}

/**
 * Main example component showcasing all loading state features
 */
export default function PermissionLoadingStatesUsage() {
  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto">
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold">États de chargement des permissions</h1>
        <p className="text-muted-foreground">
          Exemples d'utilisation des composants et hooks pour gérer les états de chargement 
          lors des vérifications de permissions et des opérations sur les documents.
        </p>
      </div>

      <Separator />

      <BasicPermissionLoadingExample />
      <DocumentActionsWithLoadingExample />
      <BulkOperationsWithProgressExample />
      <PermissionValidationExample />
      <DocumentListWithLoadingExample />
    </div>
  );
}