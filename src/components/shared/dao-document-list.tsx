
'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import type { Document } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download, FileSpreadsheet, FileText, Paperclip } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { downloadFile, createAuthHeaders } from '@/lib/auth-utils';
import { mapCategoryToFrontend } from '@/lib/document-category-mapping';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import { OwnershipBadge } from '@/components/shared/document-management/ownership-badge';
import { DocumentValidationControl } from '@/components/shared/document-validation-control';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';

const getFileIcon = (fileName?: string) => {
    if (!fileName) return <Paperclip className="h-5 w-5 text-muted-foreground" />;
    const extension = fileName.split('.').pop()?.toLowerCase();
    switch (extension) {
        case 'pdf':
            return <FileText className="h-5 w-5 text-red-500" />;
        case 'doc':
        case 'docx':
            return <FileText className="h-5 w-5 text-blue-500" />;
        case 'xls':
        case 'xlsx':
            return <FileSpreadsheet className="h-5 w-5 text-green-500" />;
        default:
            return <Paperclip className="h-5 w-5 text-muted-foreground" />;
    }
};

const formatFileSize = (bytes?: number): string => {
    if (bytes === undefined) return '';
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

interface DaoDocumentListProps {
  title?: string;
  documents?: Document[]; // Add documents prop
  showValidation?: boolean; // Show validation controls
}

function DaoDocumentListContent({ title = "Documents", documents: propDocuments, showValidation = false }: DaoDocumentListProps) {
  const params = useParams<{ id: string }>();
  const daoId = params?.id;
  const [documents, setDocuments] = useState<Document[] | null>(propDocuments || null);
  const [isLoading, setIsLoading] = useState<boolean>(!propDocuments); // Not loading if documents are provided
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  // Document consultation tracking
  const { markAsConsulted } = useDocumentConsultation(daoId || '');
  
  // Function to normalize document categories from backend to frontend
  const normalizeDocumentCategories = useCallback((docs: Document[]): Document[] => {
    return docs.map(doc => ({
      ...doc,
      category: doc.category ? mapCategoryToFrontend(doc.category) : undefined
    }));
  }, []);
  
  const handleDownload = async (doc: Document) => {
    if (!doc.id && (!doc.url || doc.url === '#')) {
      toast({
        variant: 'destructive',
        title: 'Erreur de téléchargement',
        description: 'Ce document n\'est pas disponible pour le téléchargement.',
      });
      return;
    }

    const downloadUrl = doc.id ? `/api/documents/${doc.id}/download` : doc.url!;
    const filename = doc.name || 'document';

    const success = await downloadFile(downloadUrl, filename, {
      onError: (error) => {
        console.error('Download error:', error);
        toast({
          variant: 'destructive',
          title: 'Échec du téléchargement',
          description: error,
        });
        
        // Fallback: try opening in new tab for external URLs
        if (!doc.id && doc.url && doc.url !== '#') {
          try {
            window.open(doc.url, '_blank', 'noopener,noreferrer');
          } catch {
            // Silent fail if popup blocked
          }
        }
      },
    });

    if (success) {
      // Mark document as consulted when successfully downloaded
      markAsConsulted(doc.id || doc.name || '', 'downloaded');
      toast({
        title: 'Téléchargement lancé',
        description: `Le téléchargement de ${filename} a démarré.`,
      });
    }
  };
  useEffect(() => {
    // If documents are provided via props, use them directly
    if (propDocuments) {
      const normalizedData = normalizeDocumentCategories(propDocuments);
      setDocuments(normalizedData);
      setIsLoading(false);
      return;
    }
    
    // Only fetch from API if no documents are provided and we have a daoId
    let isMounted = true;
    const loadDocuments = async () => {
      setIsLoading(true);
      setError(null);
      try {
        if (!daoId) {
          throw new Error('DAO id manquant dans le chemin');
        }
        
        const authHeaders = createAuthHeaders();
        const response = await fetch(`/api/documents/dao/${daoId}`, {
          credentials: 'include',
          headers: {
            'content-type': 'application/json',
            ...authHeaders,
          },
        });
        
        if (!response.ok) {
          if (response.status === 401) {
            throw new Error('Non autorisé. Veuillez vous connecter.');
          }
          
          // Try to get error message from response
          let errorMessage = `Failed to load documents (${response.status})`;
          try {
            const errorData = await response.json();
            if (errorData?.error?.message) {
              errorMessage = errorData.error.message;
            }
          } catch {
            // Use default error message
          }
          
          throw new Error(errorMessage);
        }
        
        const json = await response.json();
        const data: Document[] = Array.isArray(json) ? json : (json?.data ?? []);
        const normalizedData = normalizeDocumentCategories(data);
        if (isMounted) setDocuments(normalizedData);
      } catch (err) {
        if (isMounted) setError(err instanceof Error ? err.message : 'Unknown error');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadDocuments();
    return () => {
      isMounted = false;
    };
  }, [daoId, propDocuments, normalizeDocumentCategories]);

  if (isLoading) {
    return (
      <div>
        <h4 className="text-sm font-medium text-muted-foreground">{title}</h4>
        <p className="text-sm text-muted-foreground mt-2">Chargement…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <h4 className="text-sm font-medium text-muted-foreground">{title}</h4>
        <p className="text-sm text-red-600 mt-2">Erreur: {error}</p>
      </div>
    );
  }

  if (!documents || documents.length === 0) {
    return (
      <div>
        <h4 className="text-sm font-medium text-muted-foreground">{title}</h4>
        <p className="text-sm text-muted-foreground mt-2">Aucun document attaché.</p>
      </div>
    );
  }

  return (
    <div>
      <h4 className="text-sm font-medium text-muted-foreground">{title}</h4>
      <div className="mt-2 space-y-2 rounded-md border p-2">
        {documents.map((doc) => (
          <div key={doc.id || doc.name} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b pb-2 last:border-b-0 last:pb-0">
            <div className="flex min-w-0 items-center gap-3">
              <div className="shrink-0">{getFileIcon(doc.name)}</div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{doc.name}</p>
                <p className="text-xs text-muted-foreground">{formatFileSize(doc.size)}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <Badge variant="outline" className="shrink-0 hidden sm:inline-flex">{doc.category || 'Autre'}</Badge>
              <OwnershipBadge 
                document={doc} 
                variant="compact"
                className="shrink-0 hidden md:inline-flex"
              />
              {/* Validation Control commented out as requested */}
              {/* {showValidation && (
                <div className="shrink-0">
                  <DocumentValidationControl 
                    document={doc}
                    projectId={daoId || ''}
                    compact={true}
                  />
                </div>
              )} */}
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => handleDownload(doc)}>
                <Download className="h-4 w-4" />
                <span className="sr-only">Télécharger {doc.name}</span>
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * DaoDocumentList component with ownership features
 * Wraps the content with DocumentOwnershipProvider to enable ownership functionality
 */
export function DaoDocumentList(props: DaoDocumentListProps) {
  return (
    <DocumentOwnershipProvider>
      <DaoDocumentListContent {...props} />
    </DocumentOwnershipProvider>
  );
}
