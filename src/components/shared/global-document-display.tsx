'use client';

import React, { useState } from 'react';
import type { Document } from '@/models/project';
import { DocumentCard } from '@/components/shared/document-card';
import { DocumentUploader } from '@/components/shared/document-uploader';
import { FileText } from 'lucide-react';
import type { ErrorDetails } from '@/lib/error-handling';

interface GlobalDocumentDisplayProps {
  documents: Document[];
  title?: string;
  showUpload?: boolean;
  onDocumentsChange?: (documents: Document[]) => void;
  onDocumentDownload?: (document: Document) => void;
  onError?: (errors: ErrorDetails[]) => void;
}

export function GlobalDocumentDisplay({ 
  documents, 
  title = "Documents", 
  showUpload = false,
  onDocumentsChange,
  onDocumentDownload,
  onError
}: GlobalDocumentDisplayProps) {
  
  // Local state for documents when using the uploader
  const [localDocuments, setLocalDocuments] = useState<Document[]>(documents);
  
  // Use local state if onDocumentsChange is not provided
  const currentDocuments = onDocumentsChange ? documents : localDocuments;
  const setCurrentDocuments = onDocumentsChange || setLocalDocuments;
  
  const handleError = (errors: ErrorDetails[]) => {
    if (onError) {
      onError(errors);
    }
  };

  // Empty state when no documents are present
  if (!currentDocuments || currentDocuments.length === 0) {
    return (
      <div className="space-y-4">
        <h4 className="text-sm font-medium text-muted-foreground">{title}</h4>
        
        {/* Empty state */}
        <div className="flex flex-col items-center justify-center py-8 px-4 border-2 border-dashed border-muted-foreground/25 rounded-lg">
          <FileText className="h-12 w-12 text-muted-foreground/50 mb-4" />
          <p className="text-sm text-muted-foreground text-center">
            Aucun document attaché.
          </p>
          {showUpload && (
            <p className="text-xs text-muted-foreground/75 text-center mt-1">
              Utilisez la zone de téléchargement ci-dessous pour ajouter des documents.
            </p>
          )}
        </div>

        {/* Conditional upload zone */}
        {showUpload && (
          <DocumentUploader 
            documents={currentDocuments}
            setDocuments={setCurrentDocuments}
            onError={handleError}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h4 className="text-sm font-medium text-muted-foreground">{title}</h4>
      
      {/* Responsive grid layout using CSS Grid */}
      <div className="grid gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-1">
        {currentDocuments.map((document, index) => (
          <DocumentCard
            key={`${document.name}-${index}`}
            document={document}
            onDownload={onDocumentDownload}
          />
        ))}
      </div>

      {/* Conditional upload zone */}
      {showUpload && (
        <DocumentUploader 
          documents={currentDocuments}
          setDocuments={setCurrentDocuments}
          onError={handleError}
        />
      )}
    </div>
  );
}