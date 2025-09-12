/**
 * Example usage of DocumentFilters component
 * This file demonstrates how to integrate document ownership-based filtering
 * into existing document list components.
 */

import React, { useState } from 'react';
import { DocumentFilters, useDocumentFilter, useDocumentFilterState } from '@/components/shared/document-management/document-filters';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { FileText, User, Calendar } from 'lucide-react';
import type { Document } from '@/lib/types';

// Example documents with ownership information
const exampleDocuments: Document[] = [
  {
    id: 'doc-1',
    name: 'Cahier des Charges Technique.pdf',
    url: '#',
    size: 2048576,
    category: 'Cahier des Clauses Techniques Particulières (CCTP)',
    uploadedBy: 'user-1',
    uploadedByUser: {
      id: 'user-1',
      name: 'Marie Dubois',
      email: 'marie.dubois@example.com',
    },
  },
  {
    id: 'doc-2',
    name: 'Plans Architecturaux.dwg',
    url: '#',
    size: 5242880,
    category: 'Plans Techniques',
    uploadedBy: 'user-2',
    uploadedByUser: {
      id: 'user-2',
      name: 'Jean Martin',
      email: 'jean.martin@example.com',
    },
  },
  {
    id: 'doc-3',
    name: 'Règlement de Consultation.pdf',
    url: '#',
    size: 1048576,
    category: 'Règlement de Consultation (RC)',
    uploadedBy: 'user-1',
    uploadedByUser: {
      id: 'user-1',
      name: 'Marie Dubois',
      email: 'marie.dubois@example.com',
    },
  },
  {
    id: 'doc-4',
    name: 'Spécifications Fonctionnelles.docx',
    url: '#',
    size: 3145728,
    category: 'Spécifications Fonctionnelles',
    uploadedBy: 'user-3',
    uploadedByUser: {
      id: 'user-3',
      name: 'Pierre Leroy',
      email: 'pierre.leroy@example.com',
    },
  },
  {
    id: 'doc-5',
    name: 'Document Orphelin.pdf',
    url: '#',
    size: 512000,
    category: 'Autre',
    // No ownership information (orphaned document)
  },
];

/**
 * Example 1: Basic DocumentFilters integration with existing document list
 */
export function BasicDocumentListWithFilters() {
  const [filter, setFilter] = useDocumentFilterState('all');
  const filteredDocuments = useDocumentFilter(exampleDocuments, filter);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Documents du Projet</h2>
        <DocumentFilters
          currentFilter={filter}
          onFilterChange={setFilter}
          documents={exampleDocuments}
        />
      </div>

      <div className="grid gap-3">
        {filteredDocuments.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <FileText className="h-12 w-12 mx-auto mb-2 opacity-50" />
            <p>Aucun document trouvé pour ce filtre.</p>
          </div>
        ) : (
          filteredDocuments.map((document) => (
            <Card key={document.id} className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <FileText className="h-5 w-5 text-muted-foreground" />
                  <div>
                    <h3 className="font-medium">{document.name}</h3>
                    <p className="text-sm text-muted-foreground">
                      {document.category}
                    </p>
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  {document.uploadedByUser ? (
                    <Badge variant="outline" className="text-xs">
                      <User className="h-3 w-3 mr-1" />
                      {document.uploadedByUser.name}
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="text-xs">
                      Orphelin
                    </Badge>
                  )}
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

/**
 * Example 2: Advanced integration with statistics and custom styling
 */
export function AdvancedDocumentListWithFilters() {
  const [filter, setFilter] = useDocumentFilterState('all');
  const filteredDocuments = useDocumentFilter(exampleDocuments, filter);

  // Calculate statistics
  const stats = {
    total: exampleDocuments.length,
    filtered: filteredDocuments.length,
    categories: [...new Set(exampleDocuments.map(doc => doc.category))].length,
    totalSize: exampleDocuments.reduce((sum, doc) => sum + (doc.size || 0), 0),
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="space-y-6">
      {/* Header with statistics */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Gestion des Documents</h2>
          <p className="text-muted-foreground">
            {stats.filtered} document{stats.filtered > 1 ? 's' : ''} affiché{stats.filtered > 1 ? 's' : ''} 
            sur {stats.total} • {stats.categories} catégorie{stats.categories > 1 ? 's' : ''} • {formatFileSize(stats.totalSize)}
          </p>
        </div>
        
        <DocumentFilters
          currentFilter={filter}
          onFilterChange={setFilter}
          documents={exampleDocuments}
          className="bg-background border rounded-lg p-2"
        />
      </div>

      {/* Statistics cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Documents
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Affichés
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.filtered}</div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Catégories
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.categories}</div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Taille Totale
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatFileSize(stats.totalSize)}</div>
          </CardContent>
        </Card>
      </div>

      {/* Document list */}
      <div className="space-y-3">
        {filteredDocuments.length === 0 ? (
          <Card className="p-8">
            <div className="text-center text-muted-foreground">
              <FileText className="h-16 w-16 mx-auto mb-4 opacity-30" />
              <h3 className="text-lg font-medium mb-2">Aucun document trouvé</h3>
              <p>
                {filter === 'mine' 
                  ? "Vous n'avez pas encore uploadé de documents pour ce projet."
                  : "Aucun document n'a été ajouté à ce projet."
                }
              </p>
            </div>
          </Card>
        ) : (
          filteredDocuments.map((document) => (
            <Card key={document.id} className="p-4 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-4">
                  <div className="p-2 bg-muted rounded-lg">
                    <FileText className="h-5 w-5 text-muted-foreground" />
                  </div>
                  
                  <div className="space-y-1">
                    <h3 className="font-medium">{document.name}</h3>
                    <p className="text-sm text-muted-foreground">
                      {document.category}
                    </p>
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <span>{document.size ? formatFileSize(document.size) : 'Taille inconnue'}</span>
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        Ajouté récemment
                      </span>
                    </div>
                  </div>
                </div>
                
                <div className="flex flex-col items-end gap-2">
                  {document.uploadedByUser ? (
                    <div className="text-right">
                      <Badge variant="outline" className="text-xs">
                        <User className="h-3 w-3 mr-1" />
                        {document.uploadedByUser.name}
                      </Badge>
                      <p className="text-xs text-muted-foreground mt-1">
                        {document.uploadedByUser.email}
                      </p>
                    </div>
                  ) : (
                    <Badge variant="secondary" className="text-xs">
                      <FileText className="h-3 w-3 mr-1" />
                      Document orphelin
                    </Badge>
                  )}
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

/**
 * Example 3: Integration with existing DocumentList component
 */
export function DocumentListIntegrationExample() {
  const [filter, setFilter] = useDocumentFilterState();
  const filteredDocuments = useDocumentFilter(exampleDocuments, filter);

  return (
    <div className="space-y-4">
      {/* Add filters above existing document list */}
      <div className="flex items-center justify-between border-b pb-4">
        <h2 className="text-lg font-semibold">Documents du Projet</h2>
        <DocumentFilters
          currentFilter={filter}
          onFilterChange={setFilter}
          documents={exampleDocuments}
        />
      </div>

      {/* This would be your existing DocumentList component */}
      <div className="space-y-2">
        {filteredDocuments.map((document) => (
          <div 
            key={document.id} 
            className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50"
          >
            <div className="flex items-center gap-3">
              <FileText className="h-4 w-4 text-muted-foreground" />
              <span className="font-medium">{document.name}</span>
            </div>
            
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs">
                {document.category}
              </Badge>
              {document.uploadedByUser && (
                <Badge variant="secondary" className="text-xs">
                  {document.uploadedByUser.name}
                </Badge>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Main example component that demonstrates all DocumentFilters usage patterns
 */
export function DocumentFiltersExample() {
  const [activeExample, setActiveExample] = useState<'basic' | 'advanced' | 'integration'>('basic');

  const examples = {
    basic: {
      title: 'Intégration Basique',
      description: 'Utilisation simple des filtres avec une liste de documents',
      component: <BasicDocumentListWithFilters />,
    },
    advanced: {
      title: 'Intégration Avancée',
      description: 'Filtres avec statistiques et styling personnalisé',
      component: <AdvancedDocumentListWithFilters />,
    },
    integration: {
      title: 'Intégration Existante',
      description: 'Ajout des filtres à un composant DocumentList existant',
      component: <DocumentListIntegrationExample />,
    },
  };

  return (
    <DocumentOwnershipProvider>
      <div className="max-w-6xl mx-auto p-6 space-y-6">
        <div>
          <h1 className="text-3xl font-bold mb-2">DocumentFilters - Exemples d'Usage</h1>
          <p className="text-muted-foreground">
            Démonstration des différentes façons d'intégrer les filtres de documents basés sur la propriété.
          </p>
        </div>

        {/* Example selector */}
        <div className="flex gap-2 border-b">
          {Object.entries(examples).map(([key, example]) => (
            <button
              key={key}
              onClick={() => setActiveExample(key as any)}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeExample === key
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {example.title}
            </button>
          ))}
        </div>

        {/* Active example */}
        <div className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold">{examples[activeExample].title}</h2>
            <p className="text-muted-foreground">{examples[activeExample].description}</p>
          </div>
          
          <div className="border rounded-lg p-6 bg-background">
            {examples[activeExample].component}
          </div>
        </div>

        {/* Usage notes */}
        <Card className="p-6">
          <CardHeader>
            <CardTitle>Notes d'Utilisation</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <h4 className="font-medium mb-2">Hooks Disponibles:</h4>
              <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                <li><code>useDocumentFilter(documents, filterType)</code> - Filtre les documents selon le type</li>
                <li><code>useDocumentFilterState(initialFilter)</code> - Gère l'état du filtre avec persistance</li>
              </ul>
            </div>
            
            <div>
              <h4 className="font-medium mb-2">Intégration:</h4>
              <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                <li>Envelopper votre composant avec <code>DocumentOwnershipProvider</code></li>
                <li>Utiliser <code>DocumentFilters</code> pour l'interface utilisateur</li>
                <li>Appliquer <code>useDocumentFilter</code> pour filtrer vos documents</li>
                <li>L'état du filtre est automatiquement persisté dans sessionStorage</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </DocumentOwnershipProvider>
  );
}