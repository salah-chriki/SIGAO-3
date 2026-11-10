'use client';

import React, { useState, useRef } from 'react';
import { X, AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import type { Document, DocumentCategory } from '@/lib/types';
import type {
  DocumentWithFile,
  DocumentUploaderRef,
  DocumentUploaderProps,
  UploadState,
} from '@/lib/document-upload-types';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { categorizeError, validateFiles, formatMultipleErrors, type ErrorDetails } from '@/lib/error-handling';
import { useCurrentUser } from '@/lib/document-ownership-context';
import { FileDropZone, FileRow, FileRowList } from '@/components/shared/file-upload';

const CATEGORIES: DocumentCategory[] = [
  'CPS',
  'RC',
  'Note de présentation',
  'Avis de l’appel d’offre',
  'Marché',
  'OS',
  'Autre',
];

// DocumentUploaderProps is now imported from document-upload-types

const detectCategoryFromFileName = (fileName: string): DocumentCategory => {
  const lowerName = fileName.toLowerCase();
  if (lowerName.includes('cps')) return 'CPS';
  if (lowerName.includes('rc')) return 'RC';
  // Use the exact string from CATEGORIES including the curly apostrophe
  if (lowerName.includes('avis')) return 'Avis de l’appel d’offre';
  if (lowerName.includes('note') || lowerName.includes('presentat')) return 'Note de présentation';
  if (lowerName.includes('march')) return 'Marché';
  if (lowerName.includes('os')) return 'OS';
  return 'Autre';
};

export const DocumentUploader = React.forwardRef<DocumentUploaderRef, DocumentUploaderProps>(
  ({ documents, setDocuments, onError, preserveStateOnError = true }, ref) => {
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

    const [errors, setErrors] = useState<ErrorDetails[]>([]);
    const [failedFiles, setFailedFiles] = useState<File[]>([]);
    const [isProcessing, setIsProcessing] = useState(false);

    // Upload progress state
    const [uploadState, setUploadState] = useState<UploadState>({
      isUploading: false,
      progress: undefined,
      errors: [],
      completedFiles: [],
      failedFiles: [],
    });

    // Abort controller for cancelling uploads
    const abortControllerRef = useRef<AbortController | null>(null);

    // Internal state to maintain File objects alongside Document metadata
    const [documentsWithFiles, setDocumentsWithFiles] = useState<DocumentWithFile[]>([]);

    // Sync external documents with internal state (for backward compatibility)
    React.useEffect(() => {
      // If documents were set externally without files, we need to handle this case
      // For now, we'll only keep documents that have corresponding files
      const syncedDocsWithFiles = documentsWithFiles.filter(dwf =>
        documents.some(doc => doc.name === dwf.document.name)
      );

      if (syncedDocsWithFiles.length !== documentsWithFiles.length) {
        setDocumentsWithFiles(syncedDocsWithFiles);
      }
    }, [documents, documentsWithFiles]);

    // Simulate upload progress for large files
    const simulateUploadProgress = async (files: File[]): Promise<void> => {
      return new Promise((resolve, reject) => {
        if (abortControllerRef.current?.signal.aborted) {
          reject(new Error('Upload cancelled'));
          return;
        }

        const totalSize = files.reduce((sum, file) => sum + file.size, 0);
        let loadedSize = 0;

        // Only show progress for files larger than 1MB or multiple files
        const shouldShowProgress = totalSize > 1024 * 1024 || files.length > 1;

        // Skip progress simulation in test environment
        if (!shouldShowProgress || process.env.NODE_ENV === 'test') {
          resolve();
          return;
        }

        setUploadState(prev => ({
          ...prev,
          isUploading: true,
          progress: { loaded: 0, total: totalSize, percentage: 0 },
        }));

        const progressInterval = setInterval(() => {
          if (abortControllerRef.current?.signal.aborted) {
            clearInterval(progressInterval);
            reject(new Error('Upload cancelled'));
            return;
          }

          // Simulate progress increment
          const increment = Math.min(totalSize * 0.1, totalSize - loadedSize);
          loadedSize += increment;
          const percentage = Math.min(Math.round((loadedSize / totalSize) * 100), 100);

          setUploadState(prev => ({
            ...prev,
            progress: { loaded: loadedSize, total: totalSize, percentage },
          }));

          if (loadedSize >= totalSize) {
            clearInterval(progressInterval);
            setTimeout(() => {
              setUploadState(prev => ({
                ...prev,
                isUploading: false,
                progress: undefined,
              }));
              resolve();
            }, 500); // Brief delay to show 100% completion
          }
        }, 200); // Update every 200ms
      });
    };

    const handleFiles = async (files: FileList | File[] | null) => {
      if (!files || files.length === 0) return;

      // Check if user is authenticated before proceeding (only if context is available)
      // If context is not available (undefined), we skip this check for backward compatibility
      if (currentUser === null) {
        const authError = [
          {
            code: 'AUTHENTICATION_REQUIRED',
            message: 'User must be authenticated to upload documents',
            userMessage: 'Vous devez être connecté pour téléverser des documents.',
            retryable: false,
          },
        ];

        setErrors(authError);
        const errorDetails = categorizeError(new Error('Vous devez être connecté pour téléverser des documents.'));
        toast({
          variant: 'destructive',
          title: 'Authentification requise',
          description: errorDetails.userMessage,
        });

        onError?.(authError);
        return;
      }

      setIsProcessing(true);
      setErrors([]); // Clear previous errors

      // Create abort controller for this upload session
      abortControllerRef.current = new AbortController();

      try {
        const fileArray = Array.from(files);
        const existingFileNames = documents.map(doc => doc.name);

        // Validate all files at once
        const validationErrors = validateFiles(fileArray, existingFileNames);

        if (validationErrors.length > 0) {
          setErrors(validationErrors);
          setFailedFiles(fileArray);

          // Show consolidated error message
          const errorMessage = formatMultipleErrors(validationErrors);
          toast({
            variant: 'destructive',
            title: 'Erreurs de validation',
            description: errorMessage,
          });

          // Notify parent component of errors
          onError?.(validationErrors);
          return;
        }

        // Simulate upload progress for large files
        await simulateUploadProgress(fileArray);

        // Process valid files
        const newDocs: Document[] = [...documents];
        const newDocsWithFiles: DocumentWithFile[] = [...documentsWithFiles];

        for (const file of fileArray) {
          const document: Document = {
            name: file.name,
            url: '#', // Placeholder URL
            size: file.size,
            type: file.type,
            category: detectCategoryFromFileName(file.name),
            uploadedBy: currentUser?.id,
          };

          newDocs.push(document);
          newDocsWithFiles.push({
            document,
            file,
          });
        }

        setDocuments(newDocs);
        setDocumentsWithFiles(newDocsWithFiles);

        // Clear any previous failed files on success
        setFailedFiles([]);

        // Update upload state to show completion
        setUploadState(prev => ({
          ...prev,
          completedFiles: [...prev.completedFiles, ...fileArray.map(f => f.name)],
        }));

        // Show success message with ownership confirmation (if user context is available)
        if (fileArray.length > 1) {
          const description =
            currentUser && currentUser !== undefined
              ? `${fileArray.length} fichiers ont été ajoutés avec succès. Vous serez le propriétaire de ces documents.`
              : `${fileArray.length} fichiers ont été ajoutés avec succès.`;
          toast({
            title: 'Fichiers ajoutés',
            description,
          });
        } else if (fileArray.length === 1) {
          const description =
            currentUser && currentUser !== undefined
              ? `${fileArray[0].name} a été ajouté avec succès. Vous serez le propriétaire de ce document.`
              : `${fileArray[0].name} a été ajouté avec succès.`;
          toast({
            title: 'Fichier ajouté',
            description,
          });
        }
      } catch (error) {
        console.error('Error processing files:', error);

        // Handle cancellation
        if (error instanceof Error && error.message === 'Upload cancelled') {
          setUploadState(prev => ({
            ...prev,
            isUploading: false,
            progress: undefined,
          }));

          toast({
            title: 'Téléversement annulé',
            description: 'Le téléversement des fichiers a été annulé.',
          });
          return;
        }

        const errorDetails = [
          {
            code: 'PROCESSING_ERROR',
            message: error instanceof Error ? error.message : 'Unknown error',
            userMessage: 'Erreur lors du traitement des fichiers. Veuillez réessayer.',
            retryable: true,
          },
        ];

        setErrors(errorDetails);
        setFailedFiles(Array.from(files));

        setUploadState(prev => ({
          ...prev,
          isUploading: false,
          progress: undefined,
          errors: errorDetails,
          failedFiles: Array.from(files).map(f => f.name),
        }));

        // one toast (handleApiError would have shown a second one with the same text)
        const processingError = categorizeError(
          new Error('Une erreur est survenue lors du traitement des fichiers.')
        );
        toast({
          variant: 'destructive',
          title: 'Erreur de traitement',
          description: processingError.userMessage,
        });

        onError?.(errorDetails);
      } finally {
        setIsProcessing(false);
        abortControllerRef.current = null;
      }
    };

    const handleRemoveFile = (fileName: string) => {
      setDocuments(documents.filter(doc => doc.name !== fileName));
      setDocumentsWithFiles(documentsWithFiles.filter(dwf => dwf.document.name !== fileName));

      // Remove from failed files if present
      setFailedFiles(failedFiles.filter(file => file.name !== fileName));

      // Clear errors related to this file
      setErrors(errors.filter(error => !error.message.includes(fileName)));
    };

    const handleCategoryChange = (fileName: string, category: DocumentCategory) => {
      setDocuments(documents.map(doc => (doc.name === fileName ? { ...doc, category } : doc)));
      setDocumentsWithFiles(
        documentsWithFiles.map(dwf =>
          dwf.document.name === fileName ? { ...dwf, document: { ...dwf.document, category } } : dwf
        )
      );
    };

    // Methods to retrieve File objects for upload
    const getFileObjects = (): File[] => {
      return documentsWithFiles.map(dwf => dwf.file);
    };

    const getFileByDocumentName = (documentName: string): File | undefined => {
      const documentWithFile = documentsWithFiles.find(dwf => dwf.document.name === documentName);
      return documentWithFile?.file;
    };

    const getDocumentCategories = (): string[] => {
      // Ensure we're getting the most up-to-date categories by using the documents state
      // which is updated in sync with documentsWithFiles
      return documents.map(doc => doc.category || 'Autre');
    };

    const getDocumentsWithFiles = (): DocumentWithFile[] => {
      return documentsWithFiles;
    };

    // Cancel ongoing upload
    const cancelUpload = () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        setUploadState(prev => ({
          ...prev,
          isUploading: false,
          progress: undefined,
        }));
        setIsProcessing(false);
      }
    };

    // Clear all errors
    const clearErrors = () => {
      setErrors([]);
      setFailedFiles([]);
      setUploadState(prev => ({
        ...prev,
        errors: [],
        failedFiles: [],
      }));
    };

    // Retry failed file uploads
    const retryFailedUploads = async () => {
      if (failedFiles.length === 0 && uploadState.failedFiles.length === 0) return;

      const filesToRetry = failedFiles.length > 0 ? [...failedFiles] : [];
      setFailedFiles([]);
      setUploadState(prev => ({
        ...prev,
        failedFiles: [],
        errors: [],
      }));

      await handleFiles(filesToRetry);
    };

    // Expose methods through ref for parent components to access
    React.useImperativeHandle(
      ref,
      () => ({
        getFileObjects,
        getFileByDocumentName,
        getDocumentCategories,
        getDocumentsWithFiles,
        clearErrors,
        retryFailedUploads,
        cancelUpload,
        getUploadState: () => uploadState,
      }),
      [documentsWithFiles, failedFiles, uploadState]
    );

    const busy = isProcessing || uploadState.isUploading;

    return (
      <div className="space-y-3">
        {currentUser === null && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>Vous devez être connecté pour téléverser des documents.</AlertDescription>
          </Alert>
        )}

        {errors.length > 0 && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="flex flex-wrap items-center gap-3">
              <span>
                <span className="block font-medium">Erreurs de téléversement</span>
                {formatMultipleErrors(errors)}
              </span>
              {(failedFiles.length > 0 || uploadState.failedFiles.length > 0) && (
                <Button variant="outline" size="sm" onClick={retryFailedUploads} disabled={busy}>
                  <RefreshCw className={cn(isProcessing && 'animate-spin')} /> Réessayer
                </Button>
              )}
            </AlertDescription>
          </Alert>
        )}

        <div className="flex items-center gap-2">
          <FileDropZone
            label={
              uploadState.isUploading && uploadState.progress
                ? `Ajout en cours… ${uploadState.progress.percentage} %`
                : isProcessing
                  ? 'Traitement en cours…'
                  : 'Ajouter des documents'
            }
            busy={busy}
            disabled={currentUser === null}
            onFiles={files => void handleFiles(files)}
          />
          {uploadState.isUploading && (
            <Button variant="ghost" size="sm" className="h-8 px-3" onClick={cancelUpload}>
              Annuler
            </Button>
          )}
        </div>

        {documents.length > 0 && (
          <FileRowList aria-label="Documents joints">
            {documents.map(file => {
              const isFailed = uploadState.failedFiles.includes(file.name);
              return (
                <FileRow
                  key={file.name}
                  name={file.name}
                  size={file.size}
                  mime={file.type}
                  error={isFailed ? 'Échec' : undefined}
                  actions={
                    <>
                      <Select
                        value={file.category}
                        onValueChange={value => handleCategoryChange(file.name, value as DocumentCategory)}
                        disabled={busy}
                      >
                        <SelectTrigger className="h-8 w-48" aria-label={`Catégorie de ${file.name}`}>
                          <SelectValue placeholder="Catégoriser…" />
                        </SelectTrigger>
                        <SelectContent>
                          {CATEGORIES.map(cat => (
                            <SelectItem key={cat} value={cat}>
                              {cat}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        title="Retirer"
                        aria-label={`Retirer ${file.name}`}
                        onClick={() => handleRemoveFile(file.name)}
                        disabled={busy}
                      >
                        <X />
                      </Button>
                    </>
                  }
                />
              );
            })}
          </FileRowList>
        )}
      </div>
    );
  }
);

DocumentUploader.displayName = 'DocumentUploader';
