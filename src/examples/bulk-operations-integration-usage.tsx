/**
 * Example usage of bulk operations integration with existing document lists
 * 
 * This file demonstrates how to integrate the bulk operations functionality
 * into existing document list components with proper ownership validation.
 */

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  BulkOperations 
} from '@/components/shared/document-management/bulk-operations';
import { 
  BulkSelectionToolbar,
  DocumentSelectionCheckbox 
} from '@/components/shared/document-management/bulk-selection-toolbar';
import { useBulkDocumentSelection } from '@/hooks/use-bulk-document-selection';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import { OwnershipBadge } from '@/components/shared/document-management/ownership-badge';
import { DocumentActions } from '@/components/shared/document-management/document-actions';
import type { Document } from '@/models/project';

// Mock documents for examples
const mockDocuments: Document[] = [
  {
    id: 'doc-1',
    name: 'Cahier des charges.pdf',
    url: '#',
    size: 2048000,
    category: 'Cahier des Clauses Techniques Particulières (CCTP)',
    uploadedBy: 'user-1',
    uploadedByUser: {
      id: 'user-1',
      name: 'Jean Dupont',
      email: 'jean.dupont@example.com'
    }
  },
  {
    id: 'doc-2',
    name: 'Plans techniques.dwg',
    url: '#',
    size: 5120000,
    category: 'Plans Techniques',
    uploadedBy: 'user-1',
    uploadedByUser: {
      id: 'user-1',
      name: 'Jean Dupont',
      email: 'jean.dupont@example.com'
    }
  },
  {
    id: 'doc-3',
    name: 'Contrat final.pdf',
    url: '#',
    size: 1024000,
    category: 'Contrat',
    uploadedBy: 'user-2',
    uploadedByUser: {
      id: 'user-2',
      name: 'Marie Martin',
      email: 'marie.martin@example.com'
    }
  },
  {
    id: 'doc-4',
    name: 'Spécifications.docx',
    url: '#',
    size: 512000,
    category: 'Spécifications Fonctionnelles',
    uploadedBy: 'user-3',
    uploadedByUser: {
      id: 'user-3',
      name: 'Pierre Durand',
      email: 'pierre.durand@example.com'
    }
  },
  {
    id: 'doc-5',
    name: 'Document orphelin.pdf',
    url: '#',
    size: 256000,
    category: 'Autre',
    uploadedBy: undefined,
    uploadedByUser: undefined
  }
];

/**
 * Example 1: Full-featured bulk operations component
 */
export function FullBulkOperationsExample() {
  const [documents, setDocuments] = useState(mockDocuments);

  const handleDocumentsUpdated = () => {
    // Simulate document refresh
    console.log('Documents updated, refreshing list...');
    // In real app, this would refetch documents from API
  };

  return (
    <DocumentOwnershipProvider>
      <Card>
        <CardHeader>
          <CardTitle>Gestion en lot des documents</CardTitle>
        </CardHeader>
        <CardContent>
          <BulkOperations
            documents={documents}
            projectId="project-1"
            onDocumentsUpdated={handleDocumentsUpdated}
          />
        </CardContent>
      </Card>
    </DocumentOwnershipProvider>
  );
}

/**
 * Example 2: Document list with integrated bulk selection toolbar
 */
export function DocumentListWithBulkToolbar() {
  const [documents, setDocuments] = useState(mockDocuments);

  const handleDocumentsUpdated = () => {
    console.log('Documents updated');
  };

  return (
    <DocumentOwnershipProvider>
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Documents du projet</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Bulk Selection Toolbar */}
            <BulkSelectionToolbar
              documents={documents}
              projectId="project-1"
              onDocumentsUpdated={handleDocumentsUpdated}
              showEditAction={true}
            />

            {/* Document List */}
            <DocumentListWithSelection documents={documents} />
          </CardContent>
        </Card>
      </div>
    </DocumentOwnershipProvider>
  );
}

/**
 * Document list component with individual selection checkboxes
 */
function DocumentListWithSelection({ documents }: { documents: Document[] }) {
  const { actions, stats } = useBulkDocumentSelection(documents);

  return (
    <div className="space-y-2">
      {documents.map((doc) => (
        <Card key={doc.id} className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              {/* Selection Checkbox */}
              <DocumentSelectionCheckbox
                document={doc}
                isSelected={actions.isDocumentSelected(doc.id!)}
                onSelectionChange={(id, selected) => {
                  if (selected) {
                    actions.selectDocument(id);
                  } else {
                    actions.deselectDocument(id);
                  }
                }}
                disabled={!actions.canSelectDocument(doc)}
              />

              {/* Document Info */}
              <div className="flex-1">
                <div className="font-medium">{doc.name}</div>
                <div className="text-sm text-muted-foreground">
                  {doc.category} • {formatFileSize(doc.size)}
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              {/* Ownership Badge */}
              <OwnershipBadge document={doc} variant="compact" />
              
              {/* Document Actions */}
              <DocumentActions
                document={doc}
                managementMode="overview"
                onEdit={() => console.log('Edit', doc.name)}
                onDelete={() => console.log('Delete', doc.name)}
              />
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

/**
 * Example 3: Tabbed interface with different bulk operation modes
 */
export function TabbedBulkOperationsExample() {
  const [documents, setDocuments] = useState(mockDocuments);

  return (
    <DocumentOwnershipProvider>
      <Card>
        <CardHeader>
          <CardTitle>Gestion avancée des documents</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="list" className="space-y-4">
            <TabsList>
              <TabsTrigger value="list">Liste simple</TabsTrigger>
              <TabsTrigger value="bulk">Opérations en lot</TabsTrigger>
              <TabsTrigger value="grid">Vue grille</TabsTrigger>
            </TabsList>

            <TabsContent value="list" className="space-y-4">
              <BulkSelectionToolbar
                documents={documents}
                projectId="project-1"
                showEditAction={true}
              />
              <SimpleDocumentList documents={documents} />
            </TabsContent>

            <TabsContent value="bulk">
              <BulkOperations
                documents={documents}
                projectId="project-1"
              />
            </TabsContent>

            <TabsContent value="grid">
              <BulkSelectionToolbar
                documents={documents}
                projectId="project-1"
              />
              <DocumentGrid documents={documents} />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </DocumentOwnershipProvider>
  );
}

/**
 * Simple document list without selection
 */
function SimpleDocumentList({ documents }: { documents: Document[] }) {
  return (
    <div className="space-y-2">
      {documents.map((doc) => (
        <div key={doc.id} className="flex items-center justify-between p-3 border rounded">
          <div>
            <div className="font-medium">{doc.name}</div>
            <div className="text-sm text-muted-foreground">{doc.category}</div>
          </div>
          <div className="flex items-center space-x-2">
            <OwnershipBadge document={doc} variant="compact" />
            <DocumentActions
              document={doc}
              managementMode="overview"
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Document grid with selection
 */
function DocumentGrid({ documents }: { documents: Document[] }) {
  const { actions } = useBulkDocumentSelection(documents);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {documents.map((doc) => (
        <Card key={doc.id} className="p-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between">
              <DocumentSelectionCheckbox
                document={doc}
                isSelected={actions.isDocumentSelected(doc.id!)}
                onSelectionChange={(id, selected) => {
                  if (selected) {
                    actions.selectDocument(id);
                  } else {
                    actions.deselectDocument(id);
                  }
                }}
                disabled={!actions.canSelectDocument(doc)}
              />
              <OwnershipBadge document={doc} variant="compact" />
            </div>
            
            <div>
              <div className="font-medium text-sm">{doc.name}</div>
              <div className="text-xs text-muted-foreground mt-1">
                {doc.category}
              </div>
              <div className="text-xs text-muted-foreground">
                {formatFileSize(doc.size)}
              </div>
            </div>

            <DocumentActions
              document={doc}
              managementMode="overview"
              size="sm"
            />
          </div>
        </Card>
      ))}
    </div>
  );
}

/**
 * Example 4: Bulk operations with custom validation
 */
export function CustomValidationBulkOperations() {
  const [documents, setDocuments] = useState(mockDocuments);
  const { 
    state, 
    actions, 
    stats, 
    validateBulkOperation,
    getOperableDocuments 
  } = useBulkDocumentSelection(documents);

  const handleCustomBulkAction = () => {
    const validation = validateBulkOperation('delete');
    
    if (!validation.canProceed) {
      alert(`Cannot proceed: ${validation.errors.join(', ')}`);
      return;
    }

    if (validation.warnings.length > 0) {
      const proceed = confirm(
        `Warnings: ${validation.warnings.join(', ')}\n\nDo you want to continue?`
      );
      if (!proceed) return;
    }

    const operableDocuments = getOperableDocuments();
    console.log('Performing custom bulk action on:', operableDocuments);
  };

  return (
    <DocumentOwnershipProvider>
      <Card>
        <CardHeader>
          <CardTitle>Opérations personnalisées</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Selection Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div className="text-center p-2 bg-muted rounded">
              <div className="font-bold">{stats.totalDocuments}</div>
              <div>Total</div>
            </div>
            <div className="text-center p-2 bg-green-50 rounded">
              <div className="font-bold text-green-700">{stats.selectableCount}</div>
              <div>Modifiables</div>
            </div>
            <div className="text-center p-2 bg-red-50 rounded">
              <div className="font-bold text-red-700">{stats.restrictedCount}</div>
              <div>Restreints</div>
            </div>
            <div className="text-center p-2 bg-blue-50 rounded">
              <div className="font-bold text-blue-700">{stats.selectedCount}</div>
              <div>Sélectionnés</div>
            </div>
          </div>

          {/* Selection Controls */}
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              size="sm"
              onClick={actions.selectAll}
              disabled={stats.selectableCount === 0}
            >
              Tout sélectionner
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={actions.deselectAll}
              disabled={stats.selectedCount === 0}
            >
              Tout désélectionner
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={handleCustomBulkAction}
              disabled={stats.selectedCount === 0}
            >
              Action personnalisée ({stats.selectedCount})
            </Button>
          </div>

          {/* Document List */}
          <DocumentListWithSelection documents={documents} />
        </CardContent>
      </Card>
    </DocumentOwnershipProvider>
  );
}

/**
 * Complete example page
 */
export function BulkOperationsExamplesPage() {
  return (
    <div className="container mx-auto p-6 space-y-8">
      <h1 className="text-3xl font-bold">Exemples d'opérations en lot</h1>
      
      <div className="space-y-8">
        <section>
          <h2 className="text-xl font-semibold mb-4">1. Composant complet</h2>
          <FullBulkOperationsExample />
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-4">2. Liste avec barre d'outils</h2>
          <DocumentListWithBulkToolbar />
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-4">3. Interface à onglets</h2>
          <TabbedBulkOperationsExample />
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-4">4. Validation personnalisée</h2>
          <CustomValidationBulkOperations />
        </section>
      </div>
    </div>
  );
}

// Utility function
function formatFileSize(bytes?: number): string {
  if (!bytes) return 'Taille inconnue';
  
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let unitIndex = 0;
  
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex++;
  }
  
  return `${size.toFixed(1)} ${units[unitIndex]}`;
}