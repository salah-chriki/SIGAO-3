'use client';

import React, { useState, useCallback } from 'react';
import { AlertCircle, Loader2, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import type { Document, DocumentCategory } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { validateFiles, formatMultipleErrors } from '@/lib/error-handling';
import { uploadMultipleDocumentsToDao, type StandaloneUploadRequest } from '@/lib/standalone-document-upload-api';
import { useCurrentUser } from '@/lib/document-ownership-context';
import { FileDropZone, FileRow, FileRowList } from '@/components/shared/file-upload';

const CATEGORIES: DocumentCategory[] = [
  'CPS',
  'RC',
  'Note de présentation',
  'Avis de l’appel d’offre',
  'Marché',
  'OS',
  'Accord du DG',
  'Autre',
];

const detectCategoryFromFileName = (fileName: string): DocumentCategory => {
  const lowerName = fileName.toLowerCase();
  if (lowerName.includes('cps')) return 'CPS';
  if (lowerName.includes('rc')) return 'RC';
  // Use the exact string from DocumentCategory including the curly apostrophe
  if (lowerName.includes('avis')) return 'Avis de l’appel d’offre';
  if (lowerName.includes('note') || lowerName.includes('presentat')) return 'Note de présentation';
  if (lowerName.includes('march')) return 'Marché';
  if (lowerName.includes('os')) return 'OS';
  return 'Autre';
};

interface PendingUpload {
  file: File;
  name: string;
  category: DocumentCategory;
  description?: string;
  status: 'pending' | 'uploading' | 'success' | 'error';
  error?: string;
  document?: Document;
}

interface StandaloneDocumentUploaderProps {
  daoId: string;
  onDocumentAdded?: (document: Document) => void;
  onError?: (error: string) => void;
  /** Category given to added files instead of the one guessed from their name (still editable before upload) */
  defaultCategory?: DocumentCategory;
}

export function StandaloneDocumentUploader({
  daoId,
  onDocumentAdded,
  onError,
  defaultCategory,
}: StandaloneDocumentUploaderProps) {
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();

  // Try to get current user, but handle case where context is not available
  let currentUser = undefined;
  try {
    currentUser = useCurrentUser();
  } catch (error) {
    // Context not available, continue without user context
    // Set to undefined to indicate context is not available (different from null which means no user)
    currentUser = undefined;
  }

  const [pendingUploads, setPendingUploads] = useState<PendingUpload[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    completed: number;
    total: number;
    currentFile: string;
  } | null>(null);

  const handleFiles = useCallback(
    async (files: File[] | null) => {
      if (!files || files.length === 0) return;

      // Check if user is authenticated before proceeding (only if context is available)
      if (currentUser === null) {
        const errorMessage = 'Vous devez être connecté pour téléverser des documents.';
        toast({
          variant: 'destructive',
          title: 'Authentification requise',
          description: errorMessage,
        });
        onError?.(errorMessage);
        return;
      }

      const fileArray = Array.from(files);

      // Validate files
      const validationErrors = validateFiles(fileArray, []);
      if (validationErrors.length > 0) {
        const errorMessage = formatMultipleErrors(validationErrors);
        toast({
          variant: 'destructive',
          title: 'Erreurs de validation',
          description: errorMessage,
        });
        onError?.(errorMessage);
        return;
      }

      // Add files to pending uploads
      const newPendingUploads: PendingUpload[] = fileArray.map(file => ({
        file,
        name: file.name,
        category: defaultCategory ?? detectCategoryFromFileName(file.name),
        status: 'pending',
      }));

      setPendingUploads(prev => [...prev, ...newPendingUploads]);

      // Show ownership confirmation message (if user context is available)
      if (fileArray.length > 1) {
        const description =
          currentUser && currentUser !== undefined
            ? `${fileArray.length} fichiers ont été ajoutés. Vous serez le propriétaire de ces documents après téléversement.`
            : `${fileArray.length} fichiers ont été ajoutés.`;
        showSuccess('Fichiers ajoutés', description);
      } else if (fileArray.length === 1) {
        const description =
          currentUser && currentUser !== undefined
            ? `${fileArray[0].name} a été ajouté. Vous serez le propriétaire de ce document après téléversement.`
            : `${fileArray[0].name} a été ajouté.`;
        showSuccess('Fichier ajouté', description);
      }
    },
    [toast, onError, currentUser, showSuccess]
  );

  const updatePendingUpload = useCallback((index: number, updates: Partial<PendingUpload>) => {
    setPendingUploads(prev => prev.map((upload, i) => (i === index ? { ...upload, ...updates } : upload)));
  }, []);

  const removePendingUpload = useCallback((index: number) => {
    setPendingUploads(prev => prev.filter((_, i) => i !== index));
  }, []);

  const uploadDocuments = useCallback(async () => {
    const pendingDocuments = pendingUploads.filter(upload => upload.status === 'pending');
    if (pendingDocuments.length === 0) return;

    setIsProcessing(true);
    setUploadProgress({ completed: 0, total: pendingDocuments.length, currentFile: '' });

    // Prepare upload requests
    const uploadRequests: StandaloneUploadRequest[] = pendingDocuments.map(upload => ({
      file: upload.file,
      name: upload.name,
      category: upload.category,
      daoId,
      description: upload.description,
    }));

    try {
      const result = await uploadMultipleDocumentsToDao(uploadRequests, (completed, total, currentFile) => {
        setUploadProgress({ completed, total, currentFile });
      });

      // Update status of successful uploads
      result.successful.forEach((response, index) => {
        const uploadIndex = pendingUploads.findIndex(upload => upload.file === uploadRequests[index].file);
        if (uploadIndex !== -1) {
          updatePendingUpload(uploadIndex, {
            status: 'success',
            document: response.document,
          });
          onDocumentAdded?.(response.document);
        }
      });

      // Update status of failed uploads
      result.failed.forEach(({ request, error }) => {
        const uploadIndex = pendingUploads.findIndex(upload => upload.file === request.file);
        if (uploadIndex !== -1) {
          updatePendingUpload(uploadIndex, {
            status: 'error',
            error: error.message,
          });
        }

        // Log detailed error information for debugging
        console.error('Document upload failed:', {
          fileName: request.file.name,
          fileSize: request.file.size,
          fileType: request.file.type,
          name: request.name,
          category: request.category,
          daoId: request.daoId,
          errorMessage: error.message,
          errorStack: error.stack,
        });
      });

      // Show summary toast with ownership confirmation (if user context is available)
      if (result.successful.length > 0) {
        const description =
          currentUser && currentUser !== undefined
            ? `${result.successful.length} document${result.successful.length > 1 ? 's' : ''} téléversé${result.successful.length > 1 ? 's' : ''} avec succès. Vous êtes maintenant propriétaire de ces documents.`
            : `${result.successful.length} document${result.successful.length > 1 ? 's' : ''} téléversé${result.successful.length > 1 ? 's' : ''} avec succès.`;
        showSuccess('Documents téléversés', description);
      }

      if (result.failed.length > 0) {
        toast({
          variant: 'destructive',
          title: 'Erreurs de téléversement',
          description: `${result.failed.length} document${result.failed.length > 1 ? 's' : ''} n'${result.failed.length > 1 ? 'ont' : 'a'} pas pu être téléversé${result.failed.length > 1 ? 's' : ''}.`,
        });
      }
    } catch (error) {
      console.error('Upload error:', error);
      handleApiError(error, 'téléversement des documents');
      onError?.(error instanceof Error ? error.message : 'Erreur inconnue');
    } finally {
      setIsProcessing(false);
      setUploadProgress(null);
    }
  }, [pendingUploads, daoId, updatePendingUpload, onDocumentAdded, onError, toast, handleApiError]);

  const clearCompletedUploads = useCallback(() => {
    setPendingUploads(prev => prev.filter(upload => upload.status !== 'success' && upload.status !== 'error'));
  }, []);

  const queued = pendingUploads.filter(upload => upload.status === 'pending').length;
  const finished = pendingUploads.some(upload => upload.status === 'success' || upload.status === 'error');

  return (
    <div className="space-y-3">
      {currentUser === null && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>Vous devez être connecté pour téléverser des documents.</AlertDescription>
        </Alert>
      )}

      <FileDropZone
        label="Ajouter des documents"
        busy={isProcessing}
        disabled={currentUser === null}
        onFiles={files => void handleFiles(files)}
      />

      {pendingUploads.length > 0 && (
        <>
          <FileRowList aria-label="Documents à téléverser">
            {pendingUploads.map((upload, index) => (
              <FileRow
                key={index}
                name={upload.name}
                size={upload.file.size}
                mime={upload.file.type}
                error={upload.status === 'error' ? `Échec : ${upload.error ?? 'erreur inconnue'}` : undefined}
                meta={upload.status === 'success' && <span className="font-medium text-success"> · Téléversé</span>}
                actions={
                  <>
                    {upload.status === 'pending' && (
                      <Select
                        value={upload.category}
                        onValueChange={value => updatePendingUpload(index, { category: value as DocumentCategory })}
                        disabled={isProcessing}
                      >
                        <SelectTrigger className="h-8 w-48" aria-label={`Catégorie de ${upload.name}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CATEGORIES.map(cat => (
                            <SelectItem key={cat} value={cat}>
                              {cat}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      title="Retirer"
                      aria-label={`Retirer ${upload.name}`}
                      onClick={() => removePendingUpload(index)}
                      disabled={isProcessing}
                    >
                      <X />
                    </Button>
                  </>
                }
              />
            ))}
          </FileRowList>
          <div className="flex flex-wrap justify-end gap-2">
            {finished && (
              <Button variant="ghost" size="sm" onClick={clearCompletedUploads} disabled={isProcessing}>
                Nettoyer
              </Button>
            )}
            {queued > 0 && (
              <Button size="sm" onClick={uploadDocuments} disabled={isProcessing}>
                {isProcessing ? (
                  <>
                    <Loader2 className="animate-spin" />
                    Téléversement… {uploadProgress ? `${uploadProgress.completed}/${uploadProgress.total}` : ''}
                  </>
                ) : (
                  <>
                    <Upload /> Téléverser {queued > 1 ? `les ${queued} documents` : 'le document'}
                  </>
                )}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
