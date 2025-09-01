import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { FileText, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import { DocumentItem } from './document-item';
import { useDocumentUtils } from './hooks';
import type { DocumentListProps } from './types';

/**
 * Document list component with improved layout and accessibility
 */
export function DocumentList({
  documents,
  managementMode,
  stats,
  onView,
  onDownload,
  onEditMetadata,
  onUpdateFile,
  onDelete
}: DocumentListProps) {
  const { getManagementContent } = useDocumentUtils();
  const content = getManagementContent(managementMode);

  // Don't show the management document list in add mode or if no documents
  if (!content.showDocumentList || documents.length === 0 || managementMode === 'add') {
    return null;
  }

  return (
    <>
      <Separator className="my-6" />
      <section className="space-y-4" aria-labelledby="documents-list-heading">
        {/* Header with statistics */}
        <header className="flex items-center justify-between gap-4 flex-wrap">
          <h2 
            id="documents-list-heading"
            className="text-lg font-medium flex items-center gap-2 text-gray-900"
          >
            <FileText className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            Documents attachés
          </h2>
          
          <div className="flex items-center gap-3 flex-wrap">
            <div className="text-xs text-muted-foreground">
              <span aria-label={`${stats.total} documents au total`}>
                {stats.total} document{stats.total > 1 ? 's' : ''} au total
              </span>
            </div>
            
            {/* Status badges with proper labels */}
            {stats.uploaded > 0 && (
              <Badge 
                variant="success" 
                className="text-xs flex items-center gap-1"
                aria-label={`${stats.uploaded} documents enregistrés`}
              >
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                {stats.uploaded}
              </Badge>
            )}
            
            {stats.pending > 0 && (
              <Badge 
                variant="warning" 
                className="text-xs flex items-center gap-1"
                aria-label={`${stats.pending} documents en attente`}
              >
                <Clock className="h-3 w-3" aria-hidden="true" />
                {stats.pending}
              </Badge>
            )}
            
            {stats.drafts > 0 && (
              <Badge 
                variant="outline" 
                className="text-xs flex items-center gap-1"
                aria-label={`${stats.drafts} brouillons`}
              >
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                {stats.drafts}
              </Badge>
            )}
          </div>
        </header>
        
        {/* Documents grid with improved responsiveness */}
        <div 
          className="grid gap-4 auto-rows-min"
          role="list"
          aria-label="Liste des documents"
        >
          {documents.map((document) => (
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
      </section>
    </>
  );
}