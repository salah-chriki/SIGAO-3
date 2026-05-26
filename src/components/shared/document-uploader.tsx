'use client';

import React, { useState, useCallback, useRef } from 'react';
import { FileText, FileSpreadsheet, FileUp, X, Paperclip, UploadCloud, AlertCircle, RefreshCw, Loader2, CheckCircle2, XCircle, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import type { Document, DocumentCategory } from '@/lib/types';
import type { DocumentWithFile, DocumentUploaderRef, DocumentUploaderProps, UploadProgress, UploadState } from '@/lib/document-upload-types';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { validateFiles, formatMultipleErrors, type ErrorDetails } from '@/lib/error-handling';
import { useCurrentUser } from '@/lib/document-ownership-context';

const MAX_SIZE_MB = 10;
const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;
const ACCEPTED_MIME_TYPES: { [key: string]: string } = {
    'application/pdf': '.pdf',
    'application/msword': '.doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
    'application/vnd.ms-excel': '.xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
};

const CATEGORIES: DocumentCategory[] = [
    "CPS",
    "RC",
    "Note de présentation",
    "Avis de l’appel d’offre",
    "Marché",
    "OS",
    "Autre"
];

const getFileIcon = (fileName: string) => {
    const extension = fileName.split('.').pop()?.toLowerCase();
    switch (extension) {
        case 'pdf':
            return <FileText className="h-6 w-6 text-red-500" />;
        case 'doc':
        case 'docx':
            return <FileText className="h-6 w-6 text-blue-500" />;
        case 'xls':
        case 'xlsx':
            return <FileSpreadsheet className="h-6 w-6 text-green-500" />;
        default:
            return <Paperclip className="h-6 w-6 text-muted-foreground" />;
    }
};

const formatFileSize = (bytes?: number): string => {
    if (!bytes) return '';
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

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

        const [isDragging, setIsDragging] = useState(false);
        const [errors, setErrors] = useState<ErrorDetails[]>([]);
        const [failedFiles, setFailedFiles] = useState<File[]>([]);
        const [isProcessing, setIsProcessing] = useState(false);
        const fileInputRef = useRef<HTMLInputElement>(null);

        // Upload progress state
        const [uploadState, setUploadState] = useState<UploadState>({
            isUploading: false,
            progress: undefined,
            errors: [],
            completedFiles: [],
            failedFiles: []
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
                    progress: { loaded: 0, total: totalSize, percentage: 0 }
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
                        progress: { loaded: loadedSize, total: totalSize, percentage }
                    }));

                    if (loadedSize >= totalSize) {
                        clearInterval(progressInterval);
                        setTimeout(() => {
                            setUploadState(prev => ({
                                ...prev,
                                isUploading: false,
                                progress: undefined
                            }));
                            resolve();
                        }, 500); // Brief delay to show 100% completion
                    }
                }, 200); // Update every 200ms
            });
        };

        const handleFiles = async (files: FileList | null) => {
            if (!files || files.length === 0) return;

            // Check if user is authenticated before proceeding (only if context is available)
            // If context is not available (undefined), we skip this check for backward compatibility
            if (currentUser === null) {
                const authError = [{
                    code: 'AUTHENTICATION_REQUIRED',
                    message: 'User must be authenticated to upload documents',
                    userMessage: 'Vous devez être connecté pour téléverser des documents.',
                    retryable: false
                }];

                setErrors(authError);
                const errorDetails = handleApiError(new Error('Vous devez être connecté pour téléverser des documents.'), 'authentification');
                toast({
                    variant: 'destructive',
                    title: 'Authentification requise',
                    description: errorDetails.userMessage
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
                        description: errorMessage
                    });

                    // Notify parent component of errors
                    onError?.(validationErrors);
                    return;
                }

                // Simulate upload progress for large files
                await simulateUploadProgress(fileArray);

                // Process valid files
                let newDocs: Document[] = [...documents];
                let newDocsWithFiles: DocumentWithFile[] = [...documentsWithFiles];

                for (const file of fileArray) {
                    const document: Document = {
                        name: file.name,
                        url: '#', // Placeholder URL
                        size: file.size,
                        type: file.type,
                        category: detectCategoryFromFileName(file.name),
                        uploadedBy: currentUser?.id
                    };

                    newDocs.push(document);
                    newDocsWithFiles.push({
                        document,
                        file
                    });
                }

                setDocuments(newDocs);
                setDocumentsWithFiles(newDocsWithFiles);

                // Clear any previous failed files on success
                setFailedFiles([]);

                // Update upload state to show completion
                setUploadState(prev => ({
                    ...prev,
                    completedFiles: [...prev.completedFiles, ...fileArray.map(f => f.name)]
                }));

                // Show success message with ownership confirmation (if user context is available)
                if (fileArray.length > 1) {
                    const description = (currentUser && currentUser !== undefined)
                        ? `${fileArray.length} fichiers ont été ajoutés avec succès. Vous serez le propriétaire de ces documents.`
                        : `${fileArray.length} fichiers ont été ajoutés avec succès.`;
                    toast({
                        title: 'Fichiers ajoutés',
                        description
                    });
                } else if (fileArray.length === 1) {
                    const description = (currentUser && currentUser !== undefined)
                        ? `${fileArray[0].name} a été ajouté avec succès. Vous serez le propriétaire de ce document.`
                        : `${fileArray[0].name} a été ajouté avec succès.`;
                    toast({
                        title: 'Fichier ajouté',
                        description
                    });
                }

            } catch (error) {
                console.error('Error processing files:', error);

                // Handle cancellation
                if (error instanceof Error && error.message === 'Upload cancelled') {
                    setUploadState(prev => ({
                        ...prev,
                        isUploading: false,
                        progress: undefined
                    }));

                    toast({
                        title: 'Téléversement annulé',
                        description: 'Le téléversement des fichiers a été annulé.'
                    });
                    return;
                }

                const errorDetails = [{
                    code: 'PROCESSING_ERROR',
                    message: error instanceof Error ? error.message : 'Unknown error',
                    userMessage: 'Erreur lors du traitement des fichiers. Veuillez réessayer.',
                    retryable: true
                }];

                setErrors(errorDetails);
                setFailedFiles(Array.from(files));

                setUploadState(prev => ({
                    ...prev,
                    isUploading: false,
                    progress: undefined,
                    errors: errorDetails,
                    failedFiles: Array.from(files).map(f => f.name)
                }));

                const processingError = handleApiError(new Error('Une erreur est survenue lors du traitement des fichiers.'), 'traitement de fichiers');
                toast({
                    variant: 'destructive',
                    title: 'Erreur de traitement',
                    description: processingError.userMessage
                });

                onError?.(errorDetails);
            } finally {
                setIsProcessing(false);
                abortControllerRef.current = null;
            }
        };

        const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
        };

        const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
        };

        const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            e.stopPropagation();
        };

        const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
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
            setDocuments(documents.map(doc => doc.name === fileName ? { ...doc, category } : doc));
            setDocumentsWithFiles(documentsWithFiles.map(dwf =>
                dwf.document.name === fileName
                    ? { ...dwf, document: { ...dwf.document, category } }
                    : dwf
            ));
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
                    progress: undefined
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
                failedFiles: []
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
                errors: []
            }));

            // Convert to FileList-like object for handleFiles
            const fileList = {
                length: filesToRetry.length,
                item: (index: number) => filesToRetry[index] || null,
                [Symbol.iterator]: function* () {
                    for (let i = 0; i < this.length; i++) {
                        yield this.item(i);
                    }
                }
            } as FileList;

            await handleFiles(fileList);
        };

        // Expose methods through ref for parent components to access
        React.useImperativeHandle(ref, () => ({
            getFileObjects,
            getFileByDocumentName,
            getDocumentCategories,
            getDocumentsWithFiles,
            clearErrors,
            retryFailedUploads,
            cancelUpload,
            getUploadState: () => uploadState
        }), [documentsWithFiles, failedFiles, uploadState]);

        return (
            <div className="space-y-4">
                {/* Ownership Information */}
                {(currentUser && currentUser !== undefined) && (
                    <div className="flex items-center gap-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                        <User className="h-4 w-4 text-blue-600" />
                        <span className="text-sm text-blue-800">
                            Les documents téléversés vous appartiendront en tant que <strong>{currentUser.fullName}</strong>
                        </span>
                    </div>
                )}

                {/* Authentication Warning */}
                {currentUser === null && (
                    <Alert variant="destructive">
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>
                            Vous devez être connecté pour téléverser des documents.
                        </AlertDescription>
                    </Alert>
                )}

                {/* Upload Progress Display */}
                {uploadState.isUploading && uploadState.progress && (
                    <div className="space-y-3 p-4 border rounded-lg bg-muted/50">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                                <span className="font-medium">Téléversement en cours...</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-sm text-muted-foreground">
                                    {uploadState.progress.percentage}%
                                </span>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={cancelUpload}
                                    className="h-8 px-3"
                                >
                                    <X className="h-3 w-3 mr-1" />
                                    Annuler
                                </Button>
                            </div>
                        </div>
                        <Progress value={uploadState.progress.percentage} className="h-2" />
                        <div className="flex justify-between text-xs text-muted-foreground">
                            <span>
                                {Math.round(uploadState.progress.loaded / (1024 * 1024))}MB / {Math.round(uploadState.progress.total / (1024 * 1024))}MB
                            </span>
                            <span>
                                {uploadState.progress.file && `Fichier: ${uploadState.progress.file}`}
                            </span>
                        </div>
                    </div>
                )}

                {/* Error Display */}
                {errors.length > 0 && (
                    <Alert variant="destructive">
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription className="flex items-center justify-between">
                            <div>
                                <p className="font-medium">Erreurs de téléversement</p>
                                <p className="text-sm mt-1">{formatMultipleErrors(errors)}</p>
                            </div>
                            {(failedFiles.length > 0 || uploadState.failedFiles.length > 0) && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={retryFailedUploads}
                                    disabled={isProcessing || uploadState.isUploading}
                                    className="ml-4 shrink-0"
                                >
                                    <RefreshCw className={cn("h-4 w-4 mr-2", isProcessing && "animate-spin")} />
                                    Réessayer
                                </Button>
                            )}
                        </AlertDescription>
                    </Alert>
                )}

                <div
                    onDragEnter={handleDragEnter}
                    onDragLeave={handleDragLeave}
                    onDragOver={handleDragOver}
                    onDrop={handleDrop}
                    onClick={() => !isProcessing && !uploadState.isUploading && (currentUser !== null) && fileInputRef.current?.click()}
                    className={cn(
                        "relative flex items-center justify-center w-full p-4 border-2 border-dashed rounded-lg cursor-pointer transition-colors",
                        isDragging ? "border-primary bg-primary/10" : "border-border hover:border-primary/50",
                        (isProcessing || uploadState.isUploading || currentUser === null) && "opacity-50 cursor-not-allowed"
                    )}
                >
                    <div className="flex items-center gap-4 text-center md:text-left">
                        {uploadState.isUploading ? (
                            <Loader2 className="w-8 h-8 text-primary animate-spin hidden md:block" />
                        ) : (
                            <UploadCloud className={cn(
                                "w-8 h-8 text-muted-foreground hidden md:block",
                                isProcessing && "animate-pulse"
                            )} />
                        )}
                        <div>
                            <p className="font-semibold">
                                {currentUser === null
                                    ? 'Connexion requise pour téléverser'
                                    : uploadState.isUploading
                                        ? 'Téléversement en cours...'
                                        : isProcessing
                                            ? 'Traitement en cours...'
                                            : 'Glissez-déposez ou cliquez pour téléverser'
                                }
                            </p>
                            <p className="text-xs text-muted-foreground">
                                {currentUser === null
                                    ? 'Vous devez être connecté pour téléverser des documents'
                                    : 'PDF, DOC, DOCX, XLS, XLSX (Max 10MB)'
                                }
                            </p>
                        </div>
                    </div>
                    <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        className="hidden"
                        onChange={(e) => handleFiles(e.target.files)}
                        accept={Object.values(ACCEPTED_MIME_TYPES).join(',')}
                        disabled={isProcessing || uploadState.isUploading || currentUser === null}
                    />
                </div>
                {documents.length > 0 && (
                    <div className="space-y-2 pt-2">
                        <h4 className="font-medium">Documents joints</h4>
                        <div className="border rounded-md">
                            {documents.map((file) => {
                                const isCompleted = uploadState.completedFiles.includes(file.name);
                                const isFailed = uploadState.failedFiles.includes(file.name);
                                const isUploading = uploadState.isUploading && !isCompleted && !isFailed;

                                return (
                                    <div key={file.name} className="flex items-center justify-between text-sm p-3 border-b last:border-b-0 flex-wrap gap-4">
                                        <div className="flex items-center gap-4 flex-1 min-w-0">
                                            <div className="relative">
                                                {getFileIcon(file.name)}
                                                {/* Upload status indicator */}
                                                {/* Removed green check icon and Téléversé badge to avoid confusion during local attachment */}
                                                {isFailed && (
                                                    <XCircle className="absolute -top-1 -right-1 h-3 w-3 text-red-500 bg-background rounded-full" />
                                                )}
                                                {isUploading && (
                                                    <Loader2 className="absolute -top-1 -right-1 h-3 w-3 text-primary bg-background rounded-full animate-spin" />
                                                )}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <p className="font-medium truncate">{file.name}</p>
                                                    {isFailed && (
                                                        <span className="text-xs text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                                                            Échec
                                                        </span>
                                                    )}
                                                    {isUploading && (
                                                        <span className="text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                                                            En cours...
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-4 ml-auto">
                                            <Select
                                                value={file.category}
                                                onValueChange={(value) => handleCategoryChange(file.name, value as DocumentCategory)}
                                                disabled={isUploading}
                                            >
                                                <SelectTrigger className="w-[220px]">
                                                    <SelectValue placeholder="Catégoriser..." />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {CATEGORIES.map(cat => <SelectItem key={cat} value={cat}>{cat}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                                onClick={() => handleRemoveFile(file.name)}
                                                disabled={isUploading}
                                            >
                                                <X className="h-4 w-4" />
                                                <span className="sr-only">Retirer {file.name}</span>
                                            </Button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>
        );
    });

DocumentUploader.displayName = 'DocumentUploader';
