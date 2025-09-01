import React from 'react';
import { Badge } from '@/components/ui/badge';
import { FileText } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useDocumentUtils } from './hooks';
import { DocumentActions } from './document-actions';
import type { DocumentItemProps } from './types';

/**
 * Individual document item component with improved accessibility and responsive design
 */
export function DocumentItem({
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

  return (
    <article 
      className={cn(
        "group relative p-4 border rounded-lg transition-all duration-200",
        "hover:shadow-md hover:border-primary/20 focus-within:ring-2 focus-within:ring-primary/20",
        status.status === 'draft' && "border-dashed border-orange-200 bg-orange-50/50",
        status.status === 'uploaded' && "border-green-200 bg-green-50/50",
        status.status === 'pending' && "border-blue-200 bg-blue-50/50"
      )}
      aria-labelledby={`document-${document.name}-title`}
    >
      <div className="flex items-start gap-4">
        {/* File Icon with status indicator */}
        <div className="relative flex-shrink-0">
          <div className="flex items-center justify-center w-12 h-12 rounded-lg bg-white shadow-sm border">
            {React.createElement(getFileIcon(document.name), { 
              className: "h-5 w-5 text-muted-foreground",
              'aria-hidden': true 
            })}
          </div>
          <div className="absolute -top-1 -right-1">
            <Badge 
              variant={status.variant} 
              className="text-xs px-1.5 py-0.5 h-5 flex items-center gap-1 shadow-sm"
              aria-label={`Statut: ${status.label}`}
            >
              <StatusIcon className="h-2.5 w-2.5" aria-hidden="true" />
              <span className="sr-only">{status.label}</span>
            </Badge>
          </div>
        </div>

        {/* Document Information */}
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h3 
                id={`document-${document.name}-title`}
                className="font-medium text-sm text-gray-900 truncate"
                title={document.name}
              >
                {document.name}
              </h3>
              
              <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1 flex-wrap">
                <span className="flex items-center gap-1 whitespace-nowrap">
                  <FileText className="h-3 w-3" aria-hidden="true" />
                  <span aria-label={`Taille du fichier: ${formatFileSize(document.size)}`}>
                    {formatFileSize(document.size)}
                  </span>
                </span>
                
                {document.category && (
                  <Badge 
                    variant="outline" 
                    className="text-xs px-2 py-0.5"
                    aria-label={`Catégorie: ${document.category}`}
                  >
                    {document.category}
                  </Badge>
                )}
                
                <span 
                  className="flex items-center gap-1 whitespace-nowrap"
                  aria-label={`Statut: ${status.label}`}
                >
                  <StatusIcon className="h-3 w-3" aria-hidden="true" />
                  {status.label}
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <DocumentActions
              document={document}
              managementMode={managementMode}
              onView={onView}
              onDownload={onDownload}
              onEditMetadata={onEditMetadata}
              onUpdateFile={onUpdateFile}
              onDelete={onDelete}
            />
          </div>

          {/* Document Category Display */}
          {document.category && (
            <div 
              className="text-xs text-muted-foreground bg-muted/30 rounded px-2 py-1 max-w-fit"
              aria-label={`Catégorie complète: ${document.category}`}
            >
              Catégorie: {document.category}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}