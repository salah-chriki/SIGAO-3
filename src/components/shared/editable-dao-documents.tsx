'use client';

import { formatDateTime } from '@/lib/formatDateTime';
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import type { Project, User, Document, DocumentCategory } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Loader2,
  Save,
  Download,
  AlertTriangle,
  RefreshCw,
  Settings,
  Trash2,
  Edit,
  Eye,
  Replace,
  RotateCcw,
} from 'lucide-react';
import { useProjectStore } from '@/stores/project-store';
import { useAuthStore } from '@/stores/auth-store';
import { useDocumentStore } from '@/stores/document-store';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { DocumentUploader } from '@/components/shared/document-uploader';
import { StandaloneDocumentUploader } from '@/components/shared/standalone-document-uploader';
import { downloadFile, createAuthHeaders } from '@/lib/auth-utils';
import { getApiBaseUrl } from '@/lib/api-config';
import { mapCategoryToFrontend, mapCategoryToBackend } from '@/lib/document-category-mapping';
import type { ErrorDetails } from '@/lib/error-handling';
import { cn } from '@/lib/utils';
import { replaceDocumentFile, validateFileForReplacement } from '@/lib/document-replace-api';

// Import new modular components
import { useDocumentUtils } from './document-management/hooks';
import { ActionButtons } from './document-management/action-buttons';
import { ManagementHeader } from './document-management/management-header';
import { DocumentListWithFilters } from './document-management/document-list-with-filters';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import type { EditableDaoDocumentsProps, ManagementMode } from './document-management/types';
import { DocumentSkeleton } from '@/components/shared/document-management/document-skeleton';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';
import { DocumentValidationControl } from '@/components/shared/document-validation-control';
import { DocumentChecklist } from '@/components/shared/document-checklist';
import { PROJECT_STAGES } from '@/lib/types';

/**
 * Enhanced document management component with improved accessibility,
 * modular architecture, and modern design patterns
 */
export function EditableDaoDocuments({
  project,
  user,
  canEdit,
  title = "Documents de l'appel d'offres",
  onDocumentsChange,
}: EditableDaoDocumentsProps) {
  const { toast } = useToast();
  const { handleApiError, handleNetworkError, handleAuthError, handlePermissionError, handleGenericError } =
    useErrorHandler();
  const updateProject = useProjectStore(state => state.updateProject);
  const params = useParams<{ id: string }>();
  const daoId = params?.id;
  const setDocsInStore = useDocumentStore(state => state.setDocuments);

  // Document consultation tracking
  const { markAsConsulted } = useDocumentConsultation(daoId || project.id || '');

  // Document state management
  const [documents, setDocuments] = useState<Document[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  // Sync documents state with parent and shared store
  useEffect(() => {
    if (onDocumentsChange) {
      onDocumentsChange(documents);
    }
    const targetId = daoId || project.id || '';
    if (targetId) {
      setDocsInStore(targetId, documents);
    }
  }, [documents, onDocumentsChange, daoId, project.id, setDocsInStore]);

  // UI state management
  const [selectedDocument, setSelectedDocument] = useState<Document | null>(null);
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [documentToDelete, setDocumentToDelete] = useState<Document | null>(null);
  const [isDocumentManagementVisible, setIsDocumentManagementVisible] = useState(false);
  const [managementMode, setManagementMode] = useState<ManagementMode>('overview');
  const [isMetadataDialogOpen, setIsMetadataDialogOpen] = useState(false);
  const [documentToEdit, setDocumentToEdit] = useState<Document | null>(null);
  const [editForm, setEditForm] = useState({ name: '', category: '', description: '' });
  const [isMetadataSaving, setIsMetadataSaving] = useState(false);
  const [metadataErrors, setMetadataErrors] = useState<{ name?: string; category?: string; description?: string }>({});

  // File replacement state
  const [isReplaceDialogOpen, setIsReplaceDialogOpen] = useState(false);
  const [documentToReplace, setDocumentToReplace] = useState<Document | null>(null);
  const [isReplacingFile, setIsReplacingFile] = useState(false);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replaceFileErrors, setReplaceFileErrors] = useState<string[]>([]);

  // Custom hooks for utilities
  const { getFileIcon, formatFileSize, getDocumentStatus, calculateDocumentStats } = useDocumentUtils();

  // Memoized calculations for performance
  const documentStats = useMemo(() => calculateDocumentStats(documents), [documents, calculateDocumentStats]);

  // Function to normalize document categories from backend to frontend
  const normalizeDocumentCategories = useCallback((docs: Document[]): Document[] => {
    return docs.map(doc => ({
      ...doc,
      category: doc.category ? mapCategoryToFrontend(doc.category) : undefined,
    }));
  }, []);

  // Enhanced download handler with better error feedback and accessibility
  const handleDownload = useCallback(
    async (doc: Document) => {
      if (!doc.id && (!doc.url || doc.url === '#')) {
        toast({
          variant: 'destructive',
          title: 'Document indisponible',
          description: "Ce document n'est pas encore téléchargeable. Veuillez d'abord l'enregistrer.",
        });
        return;
      }

      const downloadUrl = doc.id ? `/api/documents/${doc.id}/download` : doc.url!;
      const filename = doc.name || 'document';

      const success = await downloadFile(downloadUrl, filename, {
        onError: error => {
          console.error('Download error:', error);
          handleApiError(error, 'téléchargement du document');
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
    },
    [toast, handleApiError, markAsConsulted]
  );

  // Handle document metadata update
  const handleUpdateDocumentMetadata = useCallback(
    async (doc: Document, updates: { name?: string; category?: string; description?: string }) => {
      if (!doc.id) {
        // Handle local document update (not yet saved to backend)
        const updatedDocuments = documents.map((d: Document) =>
          d.name === doc.name
            ? {
                ...d,
                name: updates.name || d.name,
                category: ((updates.category === 'none' ? '' : updates.category) as DocumentCategory) || d.category,
              }
            : d
        );
        const normalizedUpdatedDocuments = normalizeDocumentCategories(updatedDocuments);
        setDocuments(normalizedUpdatedDocuments);
        setIsDirty(true);

        toast({
          title: 'Document mis à jour',
          description: 'Les métadonnées du document ont été mises à jour localement.',
        });
        return;
      }

      try {
        // Get token from auth store for better synchronization
        const authToken = useAuthStore.getState().token;
        const authHeaders = authToken ? { Authorization: `Bearer ${authToken}` } : {};
        const apiBaseUrl = getApiBaseUrl();

        console.log('Updating document metadata:', {
          documentId: doc.id,
          updates,
          hasToken: !!authToken,
          apiUrl: `${apiBaseUrl}/documents/${doc.id}`,
        });

        // Prepare request payload with proper format for C# API
        const requestPayload: { Name?: string; Category?: string; Description?: string } = {};

        // Map frontend fields to C# API field names (PascalCase)
        if (updates.name !== undefined) {
          requestPayload.Name = updates.name;
        }

        if (updates.category !== undefined) {
          // Handle empty category ("none" -> null for C# API)
          if (updates.category === 'none' || updates.category === '') {
            requestPayload.Category = null as any; // Explicitly set to null for C# API
          } else {
            // Convert frontend category to backend enum format
            requestPayload.Category = mapCategoryToBackend(updates.category as DocumentCategory);
          }
        }

        if (updates.description !== undefined) {
          requestPayload.Description = updates.description;
        }

        console.log('Sending update request payload:', requestPayload);

        const response = await fetch(`${apiBaseUrl}/documents/${doc.id}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: {
            'content-type': 'application/json',
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          },
          body: JSON.stringify(requestPayload),
        });

        if (!response.ok) {
          // Handle specific HTTP status codes with the new error handling system
          if (response.status === 401) {
            handleAuthError();
            return;
          } else if (response.status === 403) {
            handlePermissionError(null, 'modifier ce document');
            return;
          } else if (response.status === 404) {
            handleGenericError(
              new Error('Document introuvable. Il a peut-être été supprimé.'),
              'mise à jour du document'
            );
            return;
          }

          // Extract error message from C# API response format
          let errorMessage = 'Erreur inconnue';
          let errorData: any = null;

          try {
            const errorText = await response.text();
            if (errorText.trim().startsWith('{') || errorText.trim().startsWith('[')) {
              errorData = JSON.parse(errorText);
            }

            // Extract error message from C# API response format: { error: { code: string, message: string } }
            if (errorData?.error?.message) {
              errorMessage = errorData.error.message;
            } else if (errorData?.message) {
              errorMessage = errorData.message;
            } else if (typeof errorData === 'string') {
              errorMessage = errorData;
            } else {
              errorMessage = `HTTP ${response.status}: ${response.statusText}`;
            }
          } catch (parseError) {
            errorMessage = `HTTP ${response.status}: ${response.statusText}`;
          }

          throw new Error(errorMessage);
        }

        let result: any = null;
        try {
          const responseText = await response.text();
          if (responseText.trim()) {
            result = JSON.parse(responseText);
            console.log('Document metadata update successful:', result);
          } else {
            result = { success: true }; // Empty response is OK for updates
          }
        } catch (parseError) {
          console.warn('Failed to parse successful response as JSON:', parseError);
          result = { success: true }; // Treat as successful update without response data
        }

        // Update document in local state with server response or manual update
        const updatedDocuments = documents.map((d: Document) => {
          if (d.id === doc.id) {
            // Use server response if available (C# API format: { success: true, document: {...} })
            if (result.document) {
              // Normalize category from backend to frontend format
              const normalizedDocument = {
                ...d,
                ...result.document,
                category: result.document.category ? mapCategoryToFrontend(result.document.category) : undefined,
              };
              return normalizedDocument;
            } else {
              // Apply updates manually since server didn't return updated document
              const manualUpdate = { ...d };
              if (updates.name) manualUpdate.name = updates.name;
              if (updates.category !== undefined) {
                // Handle category mapping for manual updates
                manualUpdate.category =
                  updates.category === 'none' || updates.category === ''
                    ? undefined
                    : (updates.category as DocumentCategory);
              }
              if (updates.description !== undefined) manualUpdate.description = updates.description;
              return manualUpdate;
            }
          }
          return d;
        });

        setDocuments(updatedDocuments);
        setIsDirty(true); // Mark as dirty to trigger project save

        // Show success message (use API message if available)
        const successMessage =
          result?.message || `Les métadonnées du document "${doc.name}" ont été mises à jour avec succès.`;

        toast({
          title: 'Document mis à jour',
          description: successMessage,
        });
      } catch (error) {
        console.error('Update error:', error);
        handleGenericError(error, 'mise à jour du document');
      }
    },
    [documents, toast, normalizeDocumentCategories, handleAuthError, handlePermissionError, handleGenericError]
  );

  // Handle file upload errors from DocumentUploader
  const handleUploadError = useCallback((errors: ErrorDetails[]) => {
    console.error('Upload errors:', errors);
    // DocumentUploader already shows toast notifications for errors
  }, []);

  // Enhanced document viewing - opens in new tab with proper authentication
  const handleViewDocument = useCallback(
    (doc: Document) => {
      // If document has an ID, use the download endpoint with proper authentication
      if (doc.id) {
        const viewUrl = `/api/documents/${doc.id}/download`;
        const filename = doc.name || 'document';

        // Use the same download utility which handles authentication properly
        downloadFile(viewUrl, filename, {
          onError: error => {
            console.error('View document error:', error);
            handleApiError(error, 'ouverture du document');
          },
        }).then(success => {
          if (success) {
            toast({
              title: 'Document ouvert',
              description: `Le document "${doc.name}" a été ouvert avec succès.`,
            });
          }
        });
      }
      // If document has a URL, open it directly
      else if (doc.url && doc.url !== '#') {
        window.open(doc.url, '_blank', 'noopener,noreferrer');

        toast({
          title: 'Document ouvert',
          description: `Le document "${doc.name}" s'ouvre dans un nouvel onglet.`,
        });
      }
      // If no valid URL, show the dialog as fallback
      else {
        setSelectedDocument(doc);
        setIsViewDialogOpen(true);

        toast({
          variant: 'destructive',
          title: 'Document indisponible',
          description: "Ce document n'est pas encore disponible pour consultation directe.",
        });
      }
    },
    [toast, handleApiError]
  );

  // Enhanced metadata editing with validation and better UX
  const handleEditMetadata = useCallback((doc: Document) => {
    setDocumentToEdit(doc);
    setEditForm({
      name: doc.name || '',
      category: doc.category || "Dossier d'Appel d'Offres", // Default to first category or fallback
      description: doc.description || '', // Support description if available
    });
    setMetadataErrors({});
    setIsMetadataDialogOpen(true);
  }, []);

  // Validate metadata form
  const validateMetadataForm = useCallback(() => {
    const errors: { name?: string; category?: string; description?: string } = {};

    // Validate name
    if (!editForm.name.trim()) {
      errors.name = 'Le nom du document est requis';
    } else if (editForm.name.trim().length < 3) {
      errors.name = 'Le nom doit contenir au moins 3 caractères';
    } else if (editForm.name.trim().length > 255) {
      errors.name = 'Le nom ne peut pas dépasser 255 caractères';
    }

    // Check for duplicate names (excluding current document)
    const trimmedName = editForm.name.trim();
    const existingDoc = documents.find(d => d.name.toLowerCase() === trimmedName.toLowerCase() && d !== documentToEdit);
    if (existingDoc) {
      errors.name = 'Un document avec ce nom existe déjà';
    }

    // Validate description length if provided
    if (editForm.description && editForm.description.length > 1000) {
      errors.description = 'La description ne peut pas dépasser 1000 caractères';
    }

    setMetadataErrors(errors);
    return Object.keys(errors).length === 0;
  }, [editForm, documents, documentToEdit]);

  // Handle document settings/configuration
  const handleDocumentSettings = useCallback(
    (doc: Document) => {
      // For now, settings opens the metadata editor
      // This can be expanded to include additional settings like permissions, visibility, etc.
      handleEditMetadata(doc);

      toast({
        title: 'Paramètres du document',
        description: `Configuration du document "${doc.name}" ouverte.`,
      });
    },
    [handleEditMetadata, toast]
  );

  // Handle file replacement initiation
  const handleUpdateDocument = useCallback(
    (doc: Document) => {
      if (!doc.id) {
        toast({
          variant: 'destructive',
          title: 'Document non sauvegardé',
          description: "Ce document doit d'abord être sauvegardé avant de pouvoir être remplacé.",
        });
        return;
      }

      setDocumentToReplace(doc);
      setReplaceFile(null);
      setReplaceFileErrors([]);
      setIsReplaceDialogOpen(true);
    },
    [toast]
  );

  // Handle file selection for replacement
  const handleReplaceFileChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      setReplaceFile(null);
      setReplaceFileErrors([]);
      return;
    }

    // Validate the selected file
    const validationErrors = validateFileForReplacement(file);
    setReplaceFileErrors(validationErrors);
    setReplaceFile(file);
  }, []);

  // Confirm and execute file replacement
  const confirmReplaceFile = useCallback(async () => {
    if (!documentToReplace || !replaceFile || !documentToReplace.id) {
      return;
    }

    // Final validation before API call
    const validationErrors = validateFileForReplacement(replaceFile);
    if (validationErrors.length > 0) {
      setReplaceFileErrors(validationErrors);
      return;
    }

    setIsReplacingFile(true);

    try {
      console.log('Replacing file for document:', {
        documentId: documentToReplace.id,
        originalName: documentToReplace.name,
        newFileName: replaceFile.name,
        newFileSize: replaceFile.size,
      });

      const response = await replaceDocumentFile(documentToReplace.id, replaceFile);

      // Update the document in local state with the response from backend
      const updatedDocuments = documents.map((d: Document) => {
        if (d.id === documentToReplace.id) {
          return {
            ...d,
            ...response.document,
            category: response.document.category ? mapCategoryToFrontend(response.document.category) : d.category,
          };
        }
        return d;
      });

      setDocuments(updatedDocuments);
      setIsDirty(true); // Mark as dirty for project save

      // Close dialog and reset state
      setIsReplaceDialogOpen(false);
      setDocumentToReplace(null);
      setReplaceFile(null);
      setReplaceFileErrors([]);

      toast({
        title: 'Fichier remplacé',
        description:
          response.message || `Le fichier du document "${documentToReplace.name}" a été remplacé avec succès.`,
      });
    } catch (error) {
      console.error('File replacement error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Erreur inconnue lors du remplacement';

      toast({
        variant: 'destructive',
        title: 'Erreur de remplacement',
        description: errorMessage,
      });
    } finally {
      setIsReplacingFile(false);
    }
  }, [documentToReplace, replaceFile, documents, toast]);

  // Enhanced delete handling with better confirmation
  const handleDeleteDocument = useCallback((doc: Document) => {
    setDocumentToDelete(doc);
    setIsDeleteDialogOpen(true);
  }, []);

  // Confirm document deletion with enhanced API call handling
  const confirmDeleteDocument = useCallback(
    async (doc: Document) => {
      if (!doc.id) {
        // Handle local document deletion (not yet saved to backend)
        const updatedDocuments = documents.filter(d => d.name !== doc.name);
        const normalizedUpdatedDocuments = normalizeDocumentCategories(updatedDocuments);
        setDocuments(normalizedUpdatedDocuments);
        setDocumentToDelete(null);
        setIsDeleteDialogOpen(false);
        setIsDirty(true);

        toast({
          title: 'Document supprimé',
          description: `Le document "${doc.name}" a été supprimé localement.`,
        });
        return;
      }

      try {
        const authHeaders = createAuthHeaders();
        const apiBaseUrl = getApiBaseUrl();

        console.log('Deleting document:', {
          documentId: doc.id,
          documentName: doc.name,
          hasAuthHeaders: !!authHeaders.Authorization,
          apiUrl: `${apiBaseUrl}/documents/${doc.id}`,
        });

        const response = await fetch(`${apiBaseUrl}/documents/${doc.id}`, {
          method: 'DELETE',
          credentials: 'include',
          headers: {
            'content-type': 'application/json',
            ...authHeaders,
          },
        });

        // Enhanced error handling based on C# controller responses
        if (!response.ok) {
          // Handle specific HTTP status codes and error types from C# controller
          if (response.status === 401) {
            handleAuthError();
            return;
          } else if (response.status === 403) {
            handlePermissionError(null, 'supprimer ce document');
            return;
          } else if (response.status === 404) {
            handleGenericError(
              new Error('Le document est introuvable. Il a peut-être déjà été supprimé.'),
              'suppression du document'
            );
            return;
          } else if (response.status === 409) {
            // Handle DOCUMENT_IN_USE error from C# controller
            let errorData: any = null;
            try {
              const errorText = await response.text();
              if (errorText.trim().startsWith('{') || errorText.trim().startsWith('[')) {
                errorData = JSON.parse(errorText);
              }

              if (errorData?.error?.code === 'DOCUMENT_IN_USE') {
                handleGenericError(
                  new Error(
                    errorData.error.message ||
                      'Ce document est actuellement utilisé et ne peut pas être supprimé. Veuillez réessayer plus tard.'
                  ),
                  'suppression du document'
                );
                return;
              } else {
                handleGenericError(
                  new Error('Le document ne peut pas être supprimé pour le moment. Veuillez réessayer.'),
                  'suppression du document'
                );
                return;
              }
            } catch (parseError) {
              handleGenericError(
                new Error('Le document ne peut pas être supprimé pour le moment. Veuillez réessayer.'),
                'suppression du document'
              );
              return;
            }
          }

          // Handle other errors
          let errorMessage = 'Une erreur inattendue est survenue. Veuillez réessayer.';
          let errorData: any = null;

          try {
            const errorText = await response.text();
            if (errorText.trim().startsWith('{') || errorText.trim().startsWith('[')) {
              errorData = JSON.parse(errorText);
            }

            // Extract error message from C# API response format: { error: { code: string, message: string } }
            if (errorData?.error?.message) {
              errorMessage = errorData.error.message;
            } else if (errorData?.message) {
              errorMessage = errorData.message;
            } else if (typeof errorData === 'string') {
              errorMessage = errorData;
            } else {
              errorMessage = `Une erreur ${response.status} est survenue. Veuillez réessayer.`;
            }
          } catch (parseError) {
            errorMessage = `Une erreur ${response.status} est survenue. Veuillez réessayer.`;
          }

          throw new Error(errorMessage);
        }

        // Parse successful response from C# controller
        let result: any = null;
        try {
          const responseText = await response.text();
          if (responseText.trim()) {
            result = JSON.parse(responseText);
            console.log('Document deletion successful:', result);
          } else {
            result = { success: true }; // Empty response is OK for deletions
          }
        } catch (parseError) {
          console.warn('Failed to parse successful response as JSON:', parseError);
          result = { success: true }; // Treat as successful deletion without response data
        }

        // Remove document from local state
        const updatedDocuments = documents.filter(d => d.id !== doc.id);
        const normalizedUpdatedDocuments = normalizeDocumentCategories(updatedDocuments);
        setDocuments(normalizedUpdatedDocuments);
        setDocumentToDelete(null);
        setIsDeleteDialogOpen(false);
        setIsDirty(true);

        // Enhanced success message using C# controller response data
        const successMessage =
          result?.message || `Le document "${result?.documentName || doc.name}" a été supprimé avec succès.`;
        const deletionTimestamp = result?.deletionTimestamp
          ? formatDateTime(result.deletionTimestamp, 'dd/MM/yyyy HH:mm:ss')
          : '';

        toast({
          title: 'Document supprimé',
          description: deletionTimestamp ? `${successMessage} (${deletionTimestamp})` : successMessage,
        });
      } catch (error) {
        console.error('Delete error:', error);
        handleGenericError(error, 'suppression du document');
      }
    },
    [documents, toast, normalizeDocumentCategories, handleAuthError, handlePermissionError, handleGenericError]
  );

  // Initialize documents with normalized categories
  useEffect(() => {
    const initialDocs = project.dao.documents || [];
    const normalizedDocs = normalizeDocumentCategories(initialDocs);
    setDocuments(normalizedDocs);
    const targetId = daoId || project.id || '';
    if (targetId) {
      setDocsInStore(targetId, normalizedDocs);
    }
  }, [project.dao.documents, normalizeDocumentCategories, daoId, project.id, setDocsInStore]);

  // Fetch documents from API when component mounts
  useEffect(() => {
    let isMounted = true;

    const fetchDocuments = async () => {
      if (!daoId) return;

      setIsLoading(true);
      try {
        const authHeaders = createAuthHeaders();
        const response = await fetch(`/api/documents/dao/${daoId}`, {
          credentials: 'include',
          headers: {
            'content-type': 'application/json',
            ...authHeaders,
          },
        });

        if (!response.ok) {
          // If API fails, fallback to project documents
          console.warn(`Failed to fetch documents from API: ${response.status}`);
          return;
        }

        const json = await response.json();
        const data: Document[] = Array.isArray(json) ? json : (json?.data ?? []);
        const normalizedData = normalizeDocumentCategories(data);

        if (isMounted) {
          setDocuments(normalizedData);
          setLastRefresh(new Date());
          const targetId = daoId || project.id || '';
          if (targetId) setDocsInStore(targetId, normalizedData);
        }
      } catch (error) {
        console.warn('Failed to fetch documents:', error);
        // Fallback to project documents on error
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchDocuments();

    return () => {
      isMounted = false;
    };
  }, [daoId, normalizeDocumentCategories]);

  // Refresh documents from API with improved error handling
  const refreshDocuments = useCallback(async () => {
    if (!daoId) return;

    setIsLoading(true);
    try {
      const authHeaders = createAuthHeaders();
      const res = await fetch(`/api/documents/dao/${daoId}`, {
        credentials: 'include',
        headers: {
          'content-type': 'application/json',
          ...authHeaders,
        },
        cache: 'no-store',
      });

      if (res.ok) {
        const json = await res.json();
        const data: Document[] = Array.isArray(json) ? json : (json?.data ?? []);
        const normalizedData = normalizeDocumentCategories(data);
        setDocuments(normalizedData);
        setIsDirty(false);
        setLastRefresh(new Date());
        toast({
          title: 'Documents actualisés',
          description: 'Les documents ont été rechargés depuis le serveur.',
        });
      } else {
        throw new Error(`Failed to refresh: ${res.status}`);
      }
    } catch (error) {
      console.warn('Failed to refresh documents:', error);
      toast({
        variant: 'destructive',
        title: 'Erreur de rechargement',
        description: 'Impossible de recharger les documents. Vérifiez votre connexion.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [daoId, toast, normalizeDocumentCategories]);

  // Enhanced save handler with separate document update API
  const handleSave = useCallback(async () => {
    setIsSaving(true);
    try {
      // First try to update documents via dedicated API if daoId exists
      if (daoId) {
        try {
          const authHeaders = createAuthHeaders();
          const response = await fetch(`/api/documents/dao/${daoId}`, {
            method: 'PATCH',
            credentials: 'include',
            headers: {
              'content-type': 'application/json',
              ...authHeaders,
            },
            body: JSON.stringify({ documents }),
          });

          if (response.ok) {
            toast({
              title: 'Enregistré avec succès',
              description: `${documents.length} document${documents.length > 1 ? 's' : ''} mis à jour.`,
            });
            setIsDirty(false);

            // Optionally refresh the project data to ensure consistency
            if (updateProject) {
              const updated: Project = {
                ...project,
                dao: {
                  ...project.dao,
                  documents,
                },
              };
              updateProject(updated).catch(console.warn);
            }
            return;
          }
        } catch (error) {
          console.warn('Document API update error, falling back to project update:', error);
        }
      }

      // Fallback to updating entire project (adds history entry)
      const updated: Project = {
        ...project,
        dao: {
          ...project.dao,
          documents,
        },
        history: [
          ...project.history,
          {
            timestamp: new Date(),
            actionDate: new Date(),
            userId: user.id,
            action: 'Documents de l’appel d’offres mis à jour',
            stage: project.stage,
          },
        ],
      };
      await updateProject(updated);
      toast({
        title: 'Enregistré avec succès',
        description: `${documents.length} document${documents.length > 1 ? 's' : ''} mis à jour.`,
      });
      setIsDirty(false);
    } catch (error) {
      console.error('Save error:', error);
      toast({
        variant: 'destructive',
        title: "Erreur d'enregistrement",
        description: 'Échec de la mise à jour des documents. Veuillez réessayer.',
      });
    } finally {
      setIsSaving(false);
    }
  }, [daoId, documents, project, user.id, updateProject, toast]);

  // Enhanced save metadata with comprehensive validation and loading states
  const handleSaveMetadata = useCallback(async () => {
    if (!documentToEdit) return;

    // Validate form before proceeding
    if (!validateMetadataForm()) {
      toast({
        variant: 'destructive',
        title: 'Erreur de validation',
        description: 'Veuillez corriger les erreurs dans le formulaire.',
      });
      return;
    }

    setIsMetadataSaving(true);

    try {
      const updates: { name?: string; category?: string; description?: string } = {};

      // Check for actual changes
      const trimmedName = editForm.name.trim();
      if (trimmedName !== documentToEdit.name) {
        updates.name = trimmedName;
      }

      // Handle category - convert "none" back to empty string for storage
      const categoryValue = editForm.category === 'none' ? '' : editForm.category;
      const originalCategory = documentToEdit.category || '';
      if (categoryValue !== originalCategory) {
        updates.category = categoryValue;
      }

      if (editForm.description?.trim() !== (documentToEdit.description || '')) {
        updates.description = editForm.description?.trim() || '';
      }

      if (Object.keys(updates).length === 0) {
        toast({
          title: 'Aucune modification',
          description: 'Aucune modification détectée dans les métadonnées.',
        });
        setIsMetadataDialogOpen(false);
        setDocumentToEdit(null);
        return;
      }

      await handleUpdateDocumentMetadata(documentToEdit, updates);

      toast({
        title: 'Métadonnées mises à jour',
        description: `Les métadonnées du document "${trimmedName}" ont été sauvegardées avec succès.`,
      });

      setIsMetadataDialogOpen(false);
      setDocumentToEdit(null);
      setMetadataErrors({});
    } catch (error) {
      console.error('Metadata save error:', error);

      let errorMessage = 'Impossible de sauvegarder les métadonnées. Veuillez réessayer.';

      if (error instanceof Error) {
        // Handle specific error types
        if (error.message.includes('session a expiré') || error.message.includes('401')) {
          errorMessage = 'Votre session a expiré. Veuillez vous reconnecter pour continuer.';
        } else if (error.message.includes('network') || error.message.includes('fetch')) {
          errorMessage = 'Erreur de connexion. Vérifiez votre connexion internet.';
        } else if (error.message.includes('timeout')) {
          errorMessage = 'La requête a expiré. Veuillez réessayer.';
        } else if (error.message.trim()) {
          // Use the specific error message if it's meaningful
          errorMessage = error.message;
        }
      }

      toast({
        variant: 'destructive',
        title: 'Erreur de sauvegarde',
        description: errorMessage,
      });
    } finally {
      setIsMetadataSaving(false);
    }
  }, [documentToEdit, editForm, validateMetadataForm, handleUpdateDocumentMetadata, toast]);

  // Monitor document changes for dirty state
  useEffect(() => {
    const projectDocs = project.dao.documents || [];
    const currentDocsString = JSON.stringify(
      documents.map((d: Document) => ({ name: d.name, category: d.category, url: d.url, id: d.id }))
    );
    const projectDocsString = JSON.stringify(
      projectDocs.map((d: Document) => ({ name: d.name, category: d.category, url: d.url, id: d.id }))
    );
    setIsDirty(currentDocsString !== projectDocsString);
  }, [documents, project.dao.documents]);

  // Early return for non-editable view
  if (!canEdit) {
    return <DaoDocumentList title={title} documents={documents} showValidation={true} />;
  }

  return (
    <DocumentOwnershipProvider>
      <Card className="w-full" role="main" aria-labelledby="document-management-title">
        <CardHeader className="space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="min-w-0 flex-1">
              <CardTitle id="document-management-title" className="text-xl text-gray-900 truncate">
                <span className="truncate block">{title}</span>
              </CardTitle>
              {isLoading ? (
                <CardDescription className="flex items-center gap-2 mt-2">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Chargement des documents...</span>
                </CardDescription>
              ) : (
                <CardDescription className="mt-2">
                  {documentStats.total > 0
                    ? `${documentStats.total} document${documentStats.total > 1 ? 's' : ''} au total`
                    : 'Aucun document attaché'}
                </CardDescription>
              )}
            </div>

            {/* Compact action buttons in header - always visible when editing */}
            {canEdit && (
              <div className="flex items-center gap-4 flex-wrap">
                {/* Compact action buttons */}
                <ActionButtons
                  documentsCount={documentStats.total}
                  onModeChange={mode => {
                    setManagementMode(mode);
                    setIsDocumentManagementVisible(true);
                  }}
                />

                {/* Refresh and stats */}
                {daoId && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={refreshDocuments}
                      disabled={isLoading || isSaving}
                      className="text-muted-foreground hover:text-foreground focus:text-foreground"
                      aria-label="Actualiser les documents"
                    >
                      <RefreshCw className={cn('h-4 w-4', isLoading && 'animate-spin')} aria-hidden="true" />
                      <span className="hidden sm:inline ml-2">Actualiser</span>
                    </Button>
                    <div className="text-xs text-muted-foreground" aria-live="polite">
                      Dernière mise à jour: {lastRefresh.toLocaleTimeString()}
                    </div>
                  </div>
                )}

                {/* Document statistics badges */}
                {documentStats.total > 0 && (
                  <div className="flex gap-2 flex-wrap" role="status" aria-label="Statistiques des documents">
                    {documentStats.uploaded > 0 && (
                      <Badge variant="success" className="flex items-center gap-1">
                        {React.createElement(getFileIcon(), { className: 'h-3 w-3', 'aria-hidden': true })}
                        <span>{documentStats.uploaded}</span>
                        <span className="sr-only">documents enregistrés</span>
                      </Badge>
                    )}
                    {documentStats.pending > 0 && (
                      <Badge variant="warning" className="flex items-center gap-1">
                        {React.createElement(getFileIcon(), { className: 'h-3 w-3', 'aria-hidden': true })}
                        <span>{documentStats.pending}</span>
                        <span className="sr-only">documents en attente</span>
                      </Badge>
                    )}
                    {documentStats.drafts > 0 && (
                      <Badge variant="outline" className="flex items-center gap-1">
                        {React.createElement(getFileIcon(), { className: 'h-3 w-3', 'aria-hidden': true })}
                        <span>{documentStats.drafts}</span>
                        <span className="sr-only">brouillons</span>
                      </Badge>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Loading skeleton */}
          {isLoading && (
            <DocumentSkeleton showUploader={managementMode === 'add'} documentCount={documentStats.total || 5} />
          )}

          {/* Document management interface */}
          {!isLoading && isDocumentManagementVisible && (
            <>
              <ManagementHeader
                managementMode={managementMode}
                documentsCount={documentStats.total}
                onModeChange={setManagementMode}
                onClose={() => {
                  setIsDocumentManagementVisible(false);
                  setManagementMode('overview');
                }}
              />

              {/* Document Uploader - only show in add mode */}
              {managementMode === 'add' && (
                <>
                  <Separator className="my-6" />
                  <section className="space-y-4" aria-labelledby="upload-section-heading">
                    <div className="space-y-3">
                      <h2 id="upload-section-heading" className="text-lg font-semibold text-gray-900">
                        Ajouter des documents à l'appel d'offres
                      </h2>
                      <div className="flex items-start gap-3 text-sm text-blue-700 bg-blue-50 p-4 rounded-lg border border-blue-100">
                        <Settings className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="flex-1">
                          <p className="font-medium mb-1">Information importante</p>
                          <p>
                            Vous pouvez choisir la catégorie uniquement pour les nouveaux documents à téléverser. Les
                            documents existants conservent leur catégorie actuelle.
                          </p>
                        </div>
                      </div>
                    </div>
                    <StandaloneDocumentUploader
                      daoId={daoId || ''}
                      onDocumentAdded={newDocument => {
                        // Add the new document to the existing documents list
                        const normalizedDoc = {
                          ...newDocument,
                          category: newDocument.category ? mapCategoryToFrontend(newDocument.category) : undefined,
                        };
                        setDocuments(prev => [...prev, normalizedDoc]);
                        setIsDirty(true);

                        // Stay in add mode to allow consecutive uploads
                        // Users can manually switch to overview mode if they want

                        toast({
                          title: 'Document ajouté',
                          description: `${newDocument.name} a été téléversé avec succès.`,
                        });
                      }}
                      onError={error => {
                        console.error('Standalone upload error:', error);
                        toast({
                          variant: 'destructive',
                          title: 'Erreur de téléversement',
                          description: error,
                        });
                      }}
                    />
                  </section>
                </>
              )}

              {/* Document list component with ownership filtering - only show management UI in non-add modes */}
              {managementMode !== 'add' && (
                <DocumentListWithFilters
                  documents={documents}
                  managementMode={managementMode}
                  stats={documentStats}
                  onView={handleViewDocument}
                  onDownload={handleDownload}
                  onEditMetadata={handleEditMetadata}
                  onUpdateFile={handleUpdateDocument}
                  onDelete={handleDeleteDocument}
                  showFilters={true}
                  isLoading={isLoading}
                />
              )}
            </>
          )}

          {/* Default simple document display when management is not visible */}
          {!isDocumentManagementVisible && (
            <>
              <Separator className="my-6" />
              <section className="space-y-4" aria-labelledby="documents-simple-list">
                <h4 id="documents-simple-list" className="text-sm font-medium text-muted-foreground">
                  Documents attachés
                </h4>

                {isLoading ? (
                  <p className="text-sm text-muted-foreground mt-2">Chargement…</p>
                ) : documents.length === 0 ? (
                  <p className="text-sm text-muted-foreground mt-2">Aucun document attaché.</p>
                ) : (
                  <div className="mt-2 space-y-2 rounded-md border p-2">
                    {documents.map(doc => (
                      <div
                        key={`${doc.name}-${doc.id || 'local'}`}
                        className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b pb-2 last:border-b-0 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="shrink-0">
                            {React.createElement(getFileIcon(doc.name), {
                              className: 'h-5 w-5 text-muted-foreground',
                              'aria-hidden': true,
                            })}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{doc.name}</p>
                            <p className="text-xs text-muted-foreground truncate">{formatFileSize(doc.size)}</p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                          <Badge variant="outline" className="shrink-0 hidden sm:inline-flex truncate max-w-[120px]">
                            <span className="truncate">{doc.category || 'Autre'}</span>
                          </Badge>

                          {/* Validation Control disabled - no validation required for now */}
                          {/* <div className="shrink-0">
                          <DocumentValidationControl 
                            document={doc}
                            projectId={project.id || ''}
                            compact={false}
                          />
                        </div> */}

                          {/* Download button */}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0"
                            onClick={() => handleDownload(doc)}
                            disabled={!doc.id && (!doc.url || doc.url === '#')}
                          >
                            <Download className="h-4 w-4" aria-hidden="true" />
                            <span className="sr-only">Télécharger {doc.name}</span>
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
          {/* Document Checklist - displays required docs for current phase */}
          <DocumentChecklist
            documents={documents}
            currentStage={project.stage || PROJECT_STAGES.ELABORATION}
            projectId={daoId || project.id || ''}
            className="mt-6 border-none bg-slate-50/30"
            currentUserId={user.id}
          />
        </CardContent>

        {/* Document View Dialog */}
        <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {selectedDocument &&
                  React.createElement(getFileIcon(selectedDocument.name), {
                    className: 'h-5 w-5 text-muted-foreground',
                    'aria-hidden': true,
                  })}
              </DialogTitle>
            </DialogHeader>
            {selectedDocument && (
              <div className="space-y-6">
                {/* Document Header */}
                <div className="flex items-start gap-4 p-4 bg-muted/30 rounded-lg">
                  <div className="flex-shrink-0">
                    {React.createElement(getFileIcon(selectedDocument.name), {
                      className: 'h-6 w-6 text-muted-foreground',
                      'aria-hidden': true,
                    })}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-lg truncate" title={selectedDocument.name}>
                      {selectedDocument.name}
                    </h3>
                    <div className="flex items-center gap-2 mt-2">
                      {(() => {
                        const status = getDocumentStatus(selectedDocument);
                        const StatusIcon = status.icon;
                        return (
                          <Badge variant={status.variant} className="flex items-center gap-1">
                            <StatusIcon className="h-3 w-3" />
                            {status.label}
                          </Badge>
                        );
                      })()}
                    </div>
                  </div>
                </div>

                {/* Document Details */}
                <div className="grid gap-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Nom du fichier</label>
                      <p className="mt-1 text-sm">{selectedDocument.name}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Taille</label>
                      <p className="mt-1 text-sm">{formatFileSize(selectedDocument.size)}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Type</label>
                      <p className="mt-1 text-sm">{selectedDocument.type || 'Non spécifié'}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Catégorie</label>
                      <p className="mt-1 text-sm">{selectedDocument.category || 'Aucune catégorie'}</p>
                    </div>
                  </div>

                  {selectedDocument.id && (
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">ID du document</label>
                      <p className="mt-1 text-sm font-mono bg-muted/50 px-2 py-1 rounded">{selectedDocument.id}</p>
                    </div>
                  )}

                  {selectedDocument.url && selectedDocument.url !== '#' && (
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">URL</label>
                      <p className="mt-1 text-sm font-mono bg-muted/50 px-2 py-1 rounded break-all">
                        {selectedDocument.url}
                      </p>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex justify-end gap-2 pt-4 border-t">
                  <Button
                    variant="outline"
                    onClick={() => handleDocumentSettings(selectedDocument)}
                    title="Paramètres du document"
                  >
                    <Edit className="h-4 w-4 mr-2" />
                    Paramètres
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleUpdateDocument(selectedDocument)}
                    title="Remplacer le fichier"
                  >
                    <RotateCcw className="h-4 w-4 mr-2" />
                    Remplacer
                  </Button>
                  <Button
                    onClick={() => handleDownload(selectedDocument)}
                    disabled={!selectedDocument.id && (!selectedDocument.url || selectedDocument.url === '#')}
                    title="Télécharger le document"
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Télécharger
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Delete Confirmation Dialog */}
        <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <Trash2 className="h-5 w-5 text-destructive" />
                Supprimer le document
              </AlertDialogTitle>
              <AlertDialogDescription>
                Êtes-vous sûr de vouloir supprimer le document{' '}
                <span className="font-semibold">"{documentToDelete?.name}"</span> ?
                <br />
                <span className="text-destructive font-medium">Cette action est irréversible.</span>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => documentToDelete && confirmDeleteDocument(documentToDelete)}
                className="bg-destructive hover:bg-destructive/90"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Supprimer
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Metadata Edit Dialog */}
        <Dialog
          open={isMetadataDialogOpen}
          onOpenChange={open => {
            if (!open && !isMetadataSaving) {
              setIsMetadataDialogOpen(false);
              setDocumentToEdit(null);
              setMetadataErrors({});
            }
          }}
        >
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <Edit className="h-4 w-4" />
                Paramètres du document
              </DialogTitle>
            </DialogHeader>
            {documentToEdit && (
              <div className="space-y-3">
                {/* Document Name */}
                <div className="space-y-1">
                  <Label htmlFor="document-name" className="text-xs font-medium">
                    Nom du document <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="document-name"
                    value={editForm.name}
                    onChange={e => {
                      setEditForm(prev => ({ ...prev, name: e.target.value }));
                      // Clear error when user starts typing
                      if (metadataErrors.name) {
                        setMetadataErrors(prev => ({ ...prev, name: undefined }));
                      }
                    }}
                    placeholder="Entrez le nom du document"
                    className={cn(
                      'transition-colors h-8 text-xs',
                      metadataErrors.name && 'border-destructive focus:border-destructive'
                    )}
                    disabled={isMetadataSaving}
                  />
                  {metadataErrors.name && (
                    <p className="text-xs text-destructive flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" />
                      {metadataErrors.name}
                    </p>
                  )}
                </div>

                {/* Document Category */}
                <div className="space-y-1">
                  <Label htmlFor="document-category" className="text-xs font-medium">
                    Catégorie
                  </Label>
                  <Select
                    value={editForm.category}
                    onValueChange={value => {
                      setEditForm(prev => ({ ...prev, category: value }));
                      if (metadataErrors.category) {
                        setMetadataErrors(prev => ({ ...prev, category: undefined }));
                      }
                    }}
                    disabled={isMetadataSaving}
                  >
                    <SelectTrigger
                      className={cn(
                        'transition-colors h-8 text-xs',
                        metadataErrors.category && 'border-destructive focus:border-destructive'
                      )}
                    >
                      <SelectValue placeholder="Sélectionner une catégorie" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Aucune catégorie</SelectItem>
                      <SelectItem value="CPS">CPS</SelectItem>
                      <SelectItem value="RC">RC</SelectItem>
                      <SelectItem value="Note de présentation">Note de présentation</SelectItem>
                      <SelectItem value="Avis de l’appel d’offre">Avis de l’appel d’offre</SelectItem>
                      <SelectItem value="Marché">Marché</SelectItem>
                      <SelectItem value="OS">OS</SelectItem>
                      <SelectItem value="Accord du DG">Accord du DG</SelectItem>
                      <SelectItem value="Autre">Autre</SelectItem>
                    </SelectContent>
                  </Select>
                  {metadataErrors.category && (
                    <p className="text-xs text-destructive flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" />
                      {metadataErrors.category}
                    </p>
                  )}
                </div>

                {/* Document Description */}
                <div className="space-y-1">
                  <Label htmlFor="document-description" className="text-xs font-medium">
                    Description
                    <span className="text-xs text-muted-foreground ml-1">(optionnel)</span>
                  </Label>
                  <Textarea
                    id="document-description"
                    value={editForm.description}
                    onChange={e => {
                      setEditForm(prev => ({ ...prev, description: e.target.value }));
                      if (metadataErrors.description) {
                        setMetadataErrors(prev => ({ ...prev, description: undefined }));
                      }
                    }}
                    placeholder="Ajoutez une description..."
                    rows={2}
                    className={cn(
                      'transition-colors resize-none text-xs',
                      metadataErrors.description && 'border-destructive focus:border-destructive'
                    )}
                    disabled={isMetadataSaving}
                    maxLength={1000}
                  />
                  <div className="flex justify-between items-center">
                    {metadataErrors.description && (
                      <p className="text-xs text-destructive flex items-center gap-1">
                        <AlertTriangle className="h-3 w-3" />
                        {metadataErrors.description}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground ml-auto">{editForm.description.length}/1000</p>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex justify-end gap-2 pt-3 border-t">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (!isMetadataSaving) {
                        setIsMetadataDialogOpen(false);
                        setDocumentToEdit(null);
                        setMetadataErrors({});
                      }
                    }}
                    disabled={isMetadataSaving}
                  >
                    <span className="text-xs">Annuler</span>
                  </Button>
                  <Button
                    onClick={handleSaveMetadata}
                    disabled={isMetadataSaving || !editForm.name.trim()}
                    size="sm"
                    className="min-w-[80px]"
                  >
                    {isMetadataSaving ? (
                      <>
                        <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                        <span className="text-xs">Sauvegarde...</span>
                      </>
                    ) : (
                      <>
                        <Save className="h-3 w-3 mr-1" />
                        <span className="text-xs">Enregistrer</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* File Replacement Dialog */}
        <Dialog
          open={isReplaceDialogOpen}
          onOpenChange={open => {
            if (!open && !isReplacingFile) {
              setIsReplaceDialogOpen(false);
              setDocumentToReplace(null);
              setReplaceFile(null);
              setReplaceFileErrors([]);
            }
          }}
        >
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <Replace className="h-4 w-4" />
                Remplacer le fichier
              </DialogTitle>
            </DialogHeader>
            {documentToReplace && (
              <div className="space-y-3">
                {/* Current Document Info */}
                <div className="p-2 bg-muted rounded text-xs">
                  <p className="font-medium text-muted-foreground mb-1">Document actuel :</p>
                  <p className="font-semibold">{documentToReplace.name}</p>
                  <p className="text-muted-foreground">Taille : {formatFileSize(documentToReplace.size || 0)}</p>
                </div>

                {/* File Selection */}
                <div className="space-y-1">
                  <Label htmlFor="replace-file-input" className="text-xs font-medium">
                    Nouveau fichier <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="replace-file-input"
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx"
                    onChange={handleReplaceFileChange}
                    disabled={isReplacingFile}
                    className={cn(
                      'file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:font-medium file:bg-primary file:text-primary-foreground hover:file:bg-primary/90 text-xs',
                      replaceFileErrors.length > 0 && 'border-destructive focus:border-destructive'
                    )}
                  />

                  {/* File validation errors */}
                  {replaceFileErrors.length > 0 && (
                    <div className="space-y-1">
                      {replaceFileErrors.map((error, index) => (
                        <p key={index} className="text-xs text-destructive flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          {error}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* New file info */}
                  {replaceFile && replaceFileErrors.length === 0 && (
                    <div className="p-2 bg-green-50 border border-green-200 rounded">
                      <p className="text-xs text-green-800">
                        <strong>Nouveau fichier :</strong> {replaceFile.name}
                      </p>
                      <p className="text-xs text-green-600">Taille : {formatFileSize(replaceFile.size)}</p>
                    </div>
                  )}
                </div>

                {/* Important Notice */}
                <div className="p-2 bg-amber-50 border border-amber-200 rounded">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-3 w-3 text-amber-600 mt-0.5" />
                    <div className="text-xs text-amber-800">
                      <p className="font-medium mb-1">Important :</p>
                      <ul className="text-xs space-y-0.5 list-disc list-inside">
                        <li>Le fichier actuel sera définitivement remplacé</li>
                        <li>Les métadonnées seront conservées</li>
                        <li>Cette action ne peut pas être annulée</li>
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex justify-end gap-2 pt-3 border-t">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (!isReplacingFile) {
                        setIsReplaceDialogOpen(false);
                        setDocumentToReplace(null);
                        setReplaceFile(null);
                        setReplaceFileErrors([]);
                      }
                    }}
                    disabled={isReplacingFile}
                  >
                    <span className="text-xs">Annuler</span>
                  </Button>
                  <Button
                    onClick={confirmReplaceFile}
                    disabled={isReplacingFile || !replaceFile || replaceFileErrors.length > 0}
                    size="sm"
                    className="min-w-[100px] bg-amber-600 hover:bg-amber-700"
                  >
                    {isReplacingFile ? (
                      <>
                        <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                        <span className="text-xs">Remplacement...</span>
                      </>
                    ) : (
                      <>
                        <Replace className="h-3 w-3 mr-1" />
                        <span className="text-xs">Remplacer</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </Card>
    </DocumentOwnershipProvider>
  );
}
