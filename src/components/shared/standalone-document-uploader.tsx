'use client';

import React, { useState, useCallback, useRef } from 'react';
import { FileText, FileSpreadsheet, Paperclip, UploadCloud, AlertCircle, RefreshCw, Loader2, CheckCircle2, XCircle, X, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Document, DocumentCategory } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { validateFiles, formatMultipleErrors, type ErrorDetails } from '@/lib/error-handling';
import { uploadDocumentToDao, uploadMultipleDocumentsToDao, type StandaloneUploadRequest } from '@/lib/standalone-document-upload-api';
import { useCurrentUser } from '@/lib/document-ownership-context';

const MAX_SIZE_MB = 10;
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
    "Accord du DG",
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
}

export function StandaloneDocumentUploader({ 
    daoId, 
    onDocumentAdded, 
    onError 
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
    
    const [isDragging, setIsDragging] = useState(false);
    const [pendingUploads, setPendingUploads] = useState<PendingUpload[]>([]);
    const [isProcessing, setIsProcessing] = useState(false);
    const [uploadProgress, setUploadProgress] = useState<{ completed: number; total: number; currentFile: string } | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFiles = useCallback(async (files: FileList | null) => {
        if (!files || files.length === 0) return;

        // Check if user is authenticated before proceeding (only if context is available)
        if (currentUser === null) {
            const errorMessage = 'Vous devez être connecté pour téléverser des documents.';
            toast({
                variant: 'destructive',
                title: 'Authentification requise',
                description: errorMessage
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
                description: errorMessage 
            });
            onError?.(errorMessage);
            return;
        }

        // Add files to pending uploads
        const newPendingUploads: PendingUpload[] = fileArray.map(file => ({
            file,
            name: file.name,
            category: detectCategoryFromFileName(file.name),
            status: 'pending'
        }));

        setPendingUploads(prev => [...prev, ...newPendingUploads]);

        // Show ownership confirmation message (if user context is available)
        if (fileArray.length > 1) {
            const description = (currentUser && currentUser !== undefined)
                ? `${fileArray.length} fichiers ont été ajoutés. Vous serez le propriétaire de ces documents après téléversement.`
                : `${fileArray.length} fichiers ont été ajoutés.`;
            showSuccess('Fichiers ajoutés', description);
        } else if (fileArray.length === 1) {
            const description = (currentUser && currentUser !== undefined)
                ? `${fileArray[0].name} a été ajouté. Vous serez le propriétaire de ce document après téléversement.`
                : `${fileArray[0].name} a été ajouté.`;
            showSuccess('Fichier ajouté', description);
        }
    }, [toast, onError, currentUser, showSuccess]);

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

    const updatePendingUpload = useCallback((index: number, updates: Partial<PendingUpload>) => {
        setPendingUploads(prev => prev.map((upload, i) => 
            i === index ? { ...upload, ...updates } : upload
        ));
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
            description: upload.description
        }));

        try {
            const result = await uploadMultipleDocumentsToDao(
                uploadRequests,
                (completed, total, currentFile) => {
                    setUploadProgress({ completed, total, currentFile });
                }
            );

            // Update status of successful uploads
            result.successful.forEach((response, index) => {
                const uploadIndex = pendingUploads.findIndex(upload => 
                    upload.file === uploadRequests[index].file
                );
                if (uploadIndex !== -1) {
                    updatePendingUpload(uploadIndex, {
                        status: 'success',
                        document: response.document
                    });
                    onDocumentAdded?.(response.document);
                }
            });

            // Update status of failed uploads
            result.failed.forEach(({ request, error }) => {
                const uploadIndex = pendingUploads.findIndex(upload => 
                    upload.file === request.file
                );
                if (uploadIndex !== -1) {
                    updatePendingUpload(uploadIndex, {
                        status: 'error',
                        error: error.message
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
                    errorStack: error.stack
                });
            });

            // Show summary toast with ownership confirmation (if user context is available)
            if (result.successful.length > 0) {
                const description = (currentUser && currentUser !== undefined)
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
        setPendingUploads(prev => prev.filter(upload => 
            upload.status !== 'success' && upload.status !== 'error'
        ));
    }, []);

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
            {uploadProgress && (
                <div className="space-y-3 p-4 border rounded-lg bg-muted/50">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Loader2 className="h-4 w-4 animate-spin text-primary" />
                            <span className="font-medium">Téléversement en cours...</span>
                        </div>
                        <span className="text-sm text-muted-foreground">
                            {uploadProgress.completed}/{uploadProgress.total}
                        </span>
                    </div>
                    <Progress value={(uploadProgress.completed / uploadProgress.total) * 100} className="h-2" />
                    {uploadProgress.currentFile && (
                        <p className="text-xs text-muted-foreground">
                            Fichier actuel: {uploadProgress.currentFile}
                        </p>
                    )}
                </div>
            )}

            {/* Drop Zone */}
            <div
                onDragEnter={handleDragEnter}
                onDragLeave={handleDragLeave}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onClick={() => !isProcessing && (currentUser !== null) && fileInputRef.current?.click()}
                className={cn(
                    "relative flex items-center justify-center w-full p-6 border-2 border-dashed rounded-lg cursor-pointer transition-colors",
                    isDragging ? "border-primary bg-primary/10" : "border-border hover:border-primary/50",
                    (isProcessing || currentUser === null) && "opacity-50 cursor-not-allowed"
                )}
            >
                <div className="flex items-center gap-4 text-center md:text-left">
                    <UploadCloud className="w-8 h-8 text-muted-foreground" />
                    <div>
                        <p className="font-semibold">
                            {currentUser === null
                                ? 'Connexion requise pour téléverser'
                                : isProcessing 
                                    ? 'Téléversement en cours...' 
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
                    disabled={isProcessing || currentUser === null}
                />
            </div>

            {/* Pending Uploads */}
            {pendingUploads.length > 0 && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <h4 className="font-medium">Documents à téléverser</h4>
                        <div className="flex gap-2">
                            {pendingUploads.some(upload => upload.status === 'pending') && (
                                <Button 
                                    onClick={uploadDocuments} 
                                    disabled={isProcessing}
                                    size="sm"
                                >
                                    {isProcessing ? (
                                        <>
                                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                            Téléversement...
                                        </>
                                    ) : (
                                        'Téléverser tout'
                                    )}
                                </Button>
                            )}
                            <Button 
                                variant="outline" 
                                size="sm" 
                                onClick={clearCompletedUploads}
                                disabled={isProcessing}
                            >
                                Nettoyer
                            </Button>
                        </div>
                    </div>
                    
                    <div className="space-y-2">
                        {pendingUploads.map((upload, index) => (
                            <div key={index} className="flex items-center gap-4 p-3 border rounded-lg">
                                <div className="relative">
                                    {getFileIcon(upload.file.name)}
                                    {/* Status indicator */}
                                    {upload.status === 'success' && (
                                        <CheckCircle2 className="absolute -top-1 -right-1 h-3 w-3 text-green-500 bg-background rounded-full" />
                                    )}
                                    {upload.status === 'error' && (
                                        <XCircle className="absolute -top-1 -right-1 h-3 w-3 text-red-500 bg-background rounded-full" />
                                    )}
                                    {upload.status === 'uploading' && (
                                        <Loader2 className="absolute -top-1 -right-1 h-3 w-3 text-primary bg-background rounded-full animate-spin" />
                                    )}
                                </div>
                                
                                <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-2">
                                    <div>
                                        <Label htmlFor={`name-${index}`} className="text-xs">Nom</Label>
                                        <Input
                                            id={`name-${index}`}
                                            value={upload.name}
                                            onChange={(e) => updatePendingUpload(index, { name: e.target.value })}
                                            disabled={upload.status !== 'pending'}
                                            className="h-8"
                                        />
                                    </div>
                                    
                                    <div>
                                        <Label htmlFor={`category-${index}`} className="text-xs">Catégorie</Label>
                                        <Select
                                            value={upload.category}
                                            onValueChange={(value) => updatePendingUpload(index, { category: value as DocumentCategory })}
                                            disabled={upload.status !== 'pending'}
                                        >
                                            <SelectTrigger className="h-8">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {CATEGORIES.map(cat => (
                                                    <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    
                                    <div>
                                        <Label htmlFor={`description-${index}`} className="text-xs">Description</Label>
                                        <Input
                                            id={`description-${index}`}
                                            placeholder="Optionnel"
                                            value={upload.description || ''}
                                            onChange={(e) => updatePendingUpload(index, { description: e.target.value })}
                                            disabled={upload.status !== 'pending'}
                                            className="h-8"
                                        />
                                    </div>
                                </div>
                                
                                <div className="flex items-center gap-2">
                                    {upload.status === 'error' && upload.error && (
                                        <div className="text-xs text-red-600 max-w-32 truncate" title={upload.error}>
                                            {upload.error}
                                        </div>
                                    )}
                                    {upload.status === 'success' && (
                                        <span className="text-xs text-green-600">Téléversé</span>
                                    )}
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8"
                                        onClick={() => removePendingUpload(index)}
                                        disabled={upload.status === 'uploading'}
                                    >
                                        <X className="h-4 w-4" />
                                        <span className="sr-only">Retirer</span>
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
