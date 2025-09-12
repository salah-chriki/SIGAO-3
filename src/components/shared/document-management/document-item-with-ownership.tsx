import React from 'react';
import { Badge } from '@/components/ui/badge';
import { FileText } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useDocumentUtils } from './hooks';
import { DocumentActions } from './document-actions';
import { OwnershipBadge } from './ownership-badge';
import { PermissionLoadingIndicator } from './permission-loading-indicator';
import { useDocumentOperationsWithLoading } from '@/hooks/use-document-operations-with-loading';
import type { DocumentItemProps } from './types';

/**
 * Enhanced document item component with ownership information
 * This is an example of how to integrate the OwnershipBadge into existing document components
 */
export function DocumentItemWithOwnership({
  document,
  managementMode,
  onView,
  onDownload,
  onEditMetadata,
  onUpdateFile,
  onDelete
}: DocumentItemProps) {
  const { getFileIcon, formatFileSize, getDocumentStatus } = useDocumentUtils();
  const status = getDocumentStatus(document);
  const StatusIcon = status.icon;

  // Wrap handlers with loading states
  const { wrappedHandlers, loadingStates, isDocumentLoading } = useDocumentOperationsWithLoading({
    onView,
    onDownload,
    onEditMetadata,
    onUpdateFile,
    onDelete,
  });

  const isCurrentDocumentLoading = isDocumentLoading(document.id);

  return (
    <article 
      className={cn(
        "group relative p-2 border rounded transition-all duration-200",
        "hover:shadow-sm hover:border-primary/20 focus-within:ring-1 focus-within:ring-primary/20",
        status.status === 'draft' && "border-dashed border-orange-200 bg-orange-50/30",
        status.status === 'uploaded' && "border-green-200 bg-green-50/30",
        status.status === 'pending' && "border-blue-200 bg-blue-50/30"
      )}
      aria-labelledby={`document-${document.name}-title`}
    >
      <div className="flex items-start gap-2">
        {/* File Icon with status indicator */}
        <div className="relative flex-shrink-0">
          <div className="flex items-center justify-center w-8 h-8 rounded bg-white shadow-sm border">
            {React.createElement(getFileIcon(document.name), { 
              className: "h-4 w-4 text-muted-foreground",
              'aria-hidden': true 
            })}
          </div>
          <div className="absolute -top-1 -right-1">
            <Badge 
              variant={status.variant} 
              className="text-xs px-1 py-0 h-4 flex items-center gap-0.5 shadow-sm"
              aria-label={`Statut: ${status.label}`}
            >
              <StatusIcon className="h-2 w-2" aria-hidden="true" />
              <span className="sr-only">{status.label}</span>
            </Badge>
          </div>
        </div>

        {/* Document Information */}
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-start justify-between gap-1">
            <div className="min-w-0 flex-1">
              <h3 
                id={`document-${document.name}-title`}
                className="font-medium text-xs text-gray-900 truncate"
                title={document.name}
              >
                {document.name}
              </h3>
              
              <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5 flex-wrap">
                <span className="flex items-center gap-1 whitespace-nowrap">
                  <FileText className="h-2.5 w-2.5" aria-hidden="true" />
                  <span aria-label={`Taille du fichier: ${formatFileSize(document.size)}`}>
                    {formatFileSize(document.size)}
                  </span>
                </span>
                
                {document.category && (
                  <Badge 
                    variant="outline" 
                    className="text-xs px-1.5 py-0"
                    aria-label={`Catégorie: ${document.category}`}
                  >
                    {document.category}
                  </Badge>
                )}
                
                <span 
                  className="flex items-center gap-1 whitespace-nowrap"
                  aria-label={`Statut: ${status.label}`}
                >
                  <StatusIcon className="h-2.5 w-2.5" aria-hidden="true" />
                  {status.label}
                </span>

                {/* NEW: Ownership Badge Integration */}
                <OwnershipBadge 
                  document={document} 
                  variant="compact"
                  className="ml-auto"
                />
              </div>
            </div>

            {/* Action Buttons */}
            <PermissionLoadingIndicator
              isLoading={isCurrentDocumentLoading}
              variant="overlay"
            >
              <DocumentActions
                document={document}
                managementMode={managementMode}
                loadingStates={loadingStates}
                onView={wrappedHandlers.onView}
                onDownload={wrappedHandlers.onDownload}
                onEditMetadata={wrappedHandlers.onEditMetadata}
                onUpdateFile={wrappedHandlers.onUpdateFile}
                onDelete={wrappedHandlers.onDelete}
              />
            </PermissionLoadingIndicator>
          </div>

          {/* Document Category Display */}
          {document.category && (
            <div 
              className="text-xs text-muted-foreground bg-muted/20 rounded px-1.5 py-0.5 max-w-fit"
              aria-label={`Catégorie complète: ${document.category}`}
            >
              {document.category}
            </div>
          )}

          {/* NEW: Detailed Ownership Information (optional) */}
          <div className="mt-2">
            <OwnershipBadge 
              document={document} 
              variant="detailed"
              className="text-xs"
            />
          </div>
        </div>
      </div>
    </article>
  );
}