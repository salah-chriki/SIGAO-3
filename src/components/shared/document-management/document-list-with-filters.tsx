'use client';

import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { FileText, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import { DocumentItem } from './document-item';
import { DocumentFilters, useDocumentFilter, useDocumentFilterState } from './document-filters';
import { useDocumentUtils } from './hooks';
import type { DocumentListProps } from './types';
import { Skeleton } from '@/components/ui/skeleton';

interface DocumentListWithFiltersProps extends DocumentListProps {
  isLoading?: boolean;
}

/**
 * Enhanced DocumentList component with integrated ownership-based filtering
 * This component combines the existing DocumentList functionality with DocumentFilters
 */
export function DocumentListWithFilters({
  documents,
  managementMode,
  stats,
  onView,
  onDownload,
  onEditMetadata,
  onUpdateFile,
  onDelete,
  showFilters = true,
  allDocuments,
  isLoading = false
}: DocumentListWithFiltersProps) {
  const { getManagementContent } = useDocumentUtils();
  const content = getManagementContent(managementMode);

  // Use filter state with session persistence
  const [filter, setFilter] = useDocumentFilterState('all');
  
  // Filter documents based on ownership
  const filteredDocuments = useDocumentFilter(documents, filter);
  
  // Use allDocuments for filter calculations if provided, otherwise use documents
  const documentsForFilterCounts = allDocuments || documents;

  // Don't show the management document list in add mode
  if (!content.showDocumentList || managementMode === 'add') {
    return null;
  }

  // Calculate updated stats for filtered documents
  const filteredStats = {
    ...stats,
    total: filteredDocuments.length,
  };

  // Show skeleton when loading
  if (isLoading) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            <Skeleton className="h-5 w-24" />
            <div className="flex items-center gap-2 flex-wrap">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-5 w-12" />
              <Skeleton className="h-5 w-12" />
              <Skeleton className="h-5 w-12" />
            </div>
          </div>
          
          {showFilters && (
            <Skeleton className="h-8 w-32" />
          )}
        </div>
        
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between gap-4 p-3 border rounded">
              <div className="flex items-center gap-3">
                <Skeleton className="h-8 w-8 rounded-full" />
                <div className="space-y-1">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-16" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-16" />
                <Skeleton className="h-8 w-8 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <>
      <Separator className="my-3" />
      <section className="space-y-3" aria-labelledby="documents-list-heading">
        {/* Header with statistics and filters */}
        <header className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            <h2 
              id="documents-list-heading"
              className="text-base font-medium flex items-center gap-1.5 text-gray-900"
            >
              <FileText className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Documents
            </h2>
            
            <div className="flex items-center gap-2 flex-wrap">
              <div className="text-xs text-muted-foreground">
                <span aria-label={`${filteredStats.total} documents affichés`}>
                  {filteredStats.total} document{filteredStats.total > 1 ? 's' : ''}
                  {filter === 'mine' ? ' (mes documents)' : ''}
                </span>
              </div>
              
              {/* Status badges with proper labels */}
              {stats.uploaded > 0 && (
                <Badge 
                  variant="success" 
                  className="text-xs px-1.5 py-0.5 flex items-center gap-1"
                  aria-label={`${stats.uploaded} documents enregistrés`}
                >
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  {stats.uploaded}
                </Badge>
              )}
              
              {stats.pending > 0 && (
                <Badge 
                  variant="warning" 
                  className="text-xs px-1.5 py-0.5 flex items-center gap-1"
                  aria-label={`${stats.pending} documents en attente`}
                >
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {stats.pending}
                </Badge>
              )}
              
              {stats.drafts > 0 && (
                <Badge 
                  variant="outline" 
                  className="text-xs px-1.5 py-0.5 flex items-center gap-1"
                  aria-label={`${stats.drafts} brouillons`}
                >
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  {stats.drafts}
                </Badge>
              )}
            </div>
          </div>
          
          {/* Document filters */}
          {showFilters && (
            <DocumentFilters
              currentFilter={filter}
              onFilterChange={setFilter}
              documents={documentsForFilterCounts}
              className="flex-shrink-0"
            />
          )}
        </header>
        
        {/* Documents grid with improved responsiveness */}
        {filteredDocuments.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <FileText className="h-12 w-12 mx-auto mb-2 opacity-50" />
            <div className="space-y-1">
              <p className="font-medium">
                {filter === 'mine' 
                  ? "Aucun de vos documents trouvé"
                  : "Aucun document trouvé"
                }
              </p>
              <p className="text-sm">
                {filter === 'mine' 
                  ? "Vous n'avez pas encore uploadé de documents pour ce projet."
                  : "Aucun document n'a été ajouté à ce projet."
                }
              </p>
            </div>
          </div>
        ) : (
          <div 
            className="space-y-2"
            role="list"
            aria-label="Liste des documents"
          >
            {filteredDocuments.map((document) => (
              <div key={`${document.name}-${document.id || 'local'}`} role="listitem">
                <DocumentItem
                  document={document}
                  managementMode={managementMode}
                  onView={onView}
                  onDownload={onDownload}
                  onEditMetadata={onEditMetadata}
                  onUpdateFile={onUpdateFile}
                  onDelete={onDelete}
                />
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

/**
 * Backward compatibility: Export the original DocumentList for existing usage
 * This allows gradual migration to the filtered version
 */
export { DocumentList as DocumentListOriginal } from './document-list';