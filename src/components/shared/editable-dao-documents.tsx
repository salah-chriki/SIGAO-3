'use client';

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import type { Project, User, Document, DocumentCategory } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Save, Download, AlertTriangle, RefreshCw, Settings, Trash2, Edit, Eye } from 'lucide-react';
import { useProjectStore } from '@/stores/project-store';
import { useToast } from '@/hooks/use-toast';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { DocumentUploader } from '@/components/shared/document-uploader';
import { downloadFile, createAuthHeaders } from '@/lib/auth-utils';
import { getApiBaseUrl } from '@/lib/api-config';
import { mapCategoryToFrontend } from '@/lib/document-category-mapping';
import type { ErrorDetails } from '@/lib/error-handling';
import { cn } from '@/lib/utils';

// Import new modular components
import { useDocumentUtils } from './document-management/hooks';
import { ActionButtons } from './document-management/action-buttons';
import { ManagementHeader } from './document-management/management-header';
import { DocumentList } from './document-management/document-list';
import type { EditableDaoDocumentsProps, ManagementMode } from './document-management/types';

/**
 * Enhanced document management component with improved accessibility,
 * modular architecture, and modern design patterns
 */
export function EditableDaoDocuments({ 
  project, 
  user, 
  canEdit, 
  title = 'Documents du DAO' 
}: EditableDaoDocumentsProps) {
  const { toast } = useToast();
  const updateProject = useProjectStore((state) => state.updateProject);
  const params = useParams<{ id: string }>();
  const daoId = params?.id;
  
  // Document state management
  const [documents, setDocuments] = useState<Document[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());
  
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
  
  // Custom hooks for utilities
  const { 
    getFileIcon, 
    formatFileSize, 
    getDocumentStatus, 
    calculateDocumentStats 
  } = useDocumentUtils();
  
  // Memoized calculations for performance
  const documentStats = useMemo(() => calculateDocumentStats(documents), [documents, calculateDocumentStats]);
  
  // Function to normalize document categories from backend to frontend
  const normalizeDocumentCategories = useCallback((docs: Document[]): Document[] => {
    return docs.map(doc => ({
      ...doc,
      category: doc.category ? mapCategoryToFrontend(doc.category) : undefined
    }));
  }, []);

  // Enhanced download handler with better error feedback and accessibility
  const handleDownload = useCallback(async (doc: Document) => {
    if (!doc.id && (!doc.url || doc.url === '#')) {
      toast({
        variant: 'destructive',
        title: 'Document indisponible',
        description: 'Ce document n\'est pas encore téléchargeable. Veuillez d\'abord l\'enregistrer.',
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
      toast({
        title: 'Téléchargement réussi',
        description: `${filename} a été téléchargé avec succès.`,
      });
    }
  }, [toast]);

  // Handle document metadata update
  const handleUpdateDocumentMetadata = useCallback(async (doc: Document, updates: { name?: string; category?: string; description?: string }) => {
    if (!doc.id) {
      // Handle local document update (not yet saved to backend)
      const updatedDocuments = documents.map(d => 
        d.name === doc.name ? { ...d, name: updates.name || d.name, category: (updates.category as DocumentCategory) || d.category } : d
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
      const authHeaders = createAuthHeaders();
      const apiBaseUrl = getApiBaseUrl();
      
      const response = await fetch(`${apiBaseUrl}/documents/${doc.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'content-type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify(updates),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: { message: 'Unknown error' } }));
        throw new Error(errorData?.error?.message || `HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();
      
      // Update document in local state with server response
      const updatedDocuments = documents.map(d => 
        d.id === doc.id ? { ...d, ...result.document } : d
      );
      const normalizedUpdatedDocuments = normalizeDocumentCategories(updatedDocuments);
      setDocuments(normalizedUpdatedDocuments);
      setIsDirty(true); // Mark as dirty to trigger project save
      
      toast({
        title: 'Document mis à jour',
        description: `Les métadonnées du document "${doc.name}" ont été mises à jour avec succès.`,
      });
    } catch (error) {
      console.error('Update error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Erreur inconnue';
      toast({
        variant: 'destructive',
        title: 'Erreur de mise à jour',
        description: `Impossible de mettre à jour le document: ${errorMessage}`,
      });
    }
  }, [documents, toast, normalizeDocumentCategories]);

  // Handle file upload errors from DocumentUploader
  const handleUploadError = useCallback((errors: ErrorDetails[]) => {
    console.error('Upload errors:', errors);
    // DocumentUploader already shows toast notifications for errors
  }, []);





  // Enhanced document viewing - opens in new tab
  const handleViewDocument = useCallback((doc: Document) => {
    // If document has an ID, use the download endpoint
    if (doc.id) {
      const viewUrl = `/api/documents/${doc.id}/download`;
      window.open(viewUrl, '_blank', 'noopener,noreferrer');
      
      toast({
        title: 'Document ouvert',
        description: `Le document "${doc.name}" s'ouvre dans un nouvel onglet.`,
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
        description: 'Ce document n\'est pas encore disponible pour consultation directe.',
      });
    }
  }, [toast]);

  // Enhanced metadata editing with better UX
  const handleEditMetadata = useCallback((doc: Document) => {
    setDocumentToEdit(doc);
    setEditForm({
      name: doc.name || '',
      category: doc.category || '',
      description: '' // Note: Document type doesn't have description, but we keep it for future extension
    });
    setIsMetadataDialogOpen(true);
  }, []);

  // Enhanced file replacement with better feedback
  const handleUpdateDocument = useCallback((doc: Document) => {
    setIsDocumentManagementVisible(true);
    setManagementMode('edit');
    
    // Trigger file input for replacement with improved accessibility
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.pdf,.doc,.docx,.xls,.xlsx';
    fileInput.setAttribute('aria-label', 'Sélectionner un fichier de remplacement');
    
    fileInput.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        const updatedDoc: Document = {
          ...doc,
          name: file.name,
          size: file.size,
          type: file.type,
          url: '#',
          id: undefined, // Remove ID since it's a new file
        };
        
        const updatedDocuments = documents.map(d => 
          d.name === doc.name ? updatedDoc : d
        );
        const normalizedUpdatedDocuments = normalizeDocumentCategories(updatedDocuments);
        setDocuments(normalizedUpdatedDocuments);
        setIsDirty(true);
        
        toast({
          title: 'Document mis à jour',
          description: `Le document "${doc.name}" a été remplacé par "${file.name}". Enregistrez pour confirmer.`,
        });
      }
    };
    
    // Accessibility: Focus management
    fileInput.style.position = 'absolute';
    fileInput.style.left = '-9999px';
    document.body.appendChild(fileInput);
    fileInput.click();
    document.body.removeChild(fileInput);
  }, [documents, toast, normalizeDocumentCategories]);

  // Enhanced delete handling with better confirmation
  const handleDeleteDocument = useCallback((doc: Document) => {
    setDocumentToDelete(doc);
    setIsDeleteDialogOpen(true);
  }, []);

  // Confirm document deletion with API call
  const confirmDeleteDocument = useCallback(async (doc: Document) => {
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
      
      const response = await fetch(`${apiBaseUrl}/documents/${doc.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          'content-type': 'application/json',
          ...authHeaders,
        },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: { message: 'Unknown error' } }));
        throw new Error(errorData?.error?.message || `HTTP ${response.status}: ${response.statusText}`);
      }

      // Remove document from local state
      const updatedDocuments = documents.filter(d => d.id !== doc.id);
      const normalizedUpdatedDocuments = normalizeDocumentCategories(updatedDocuments);
      setDocuments(normalizedUpdatedDocuments);
      setDocumentToDelete(null);
      setIsDeleteDialogOpen(false);
      setIsDirty(true);
      
      toast({
        title: 'Document supprimé',
        description: `Le document "${doc.name}" a été supprimé avec succès du serveur.`,
      });
    } catch (error) {
      console.error('Delete error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Erreur inconnue';
      toast({
        variant: 'destructive',
        title: 'Erreur de suppression',
        description: `Impossible de supprimer le document: ${errorMessage}`,
      });
    }
  }, [documents, toast, normalizeDocumentCategories]);

  // Initialize documents with normalized categories
  useEffect(() => {
    const initialDocs = project.dao.documents || [];
    const normalizedDocs = normalizeDocumentCategories(initialDocs);
    setDocuments(normalizedDocs);
  }, [project.dao.documents, normalizeDocumentCategories]);
  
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
            id: `hist-${Date.now()}`,
            timestamp: new Date(),
            actionDate: new Date(),
            userId: user.id,
            action: 'Documents du DAO mis à jour',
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
        title: 'Erreur d\'enregistrement', 
        description: 'Échec de la mise à jour des documents. Veuillez réessayer.' 
      });
    } finally {
      setIsSaving(false);
    }
  }, [daoId, documents, project, user.id, updateProject, toast]);



  // Save metadata changes with validation
  const handleSaveMetadata = useCallback(async () => {
    if (!documentToEdit) return;
    
    const updates: { name?: string; category?: string; description?: string } = {};
    
    if (editForm.name.trim() !== documentToEdit.name) {
      updates.name = editForm.name.trim();
    }
    if (editForm.category !== documentToEdit.category) {
      updates.category = editForm.category;
    }
    if (editForm.description && editForm.description.trim() !== '') {
      updates.description = editForm.description;
    }
    
    if (Object.keys(updates).length === 0) {
      toast({
        title: 'Aucune modification',
        description: 'Aucune modification détectée dans les métadonnées.',
      });
      setIsMetadataDialogOpen(false);
      return;
    }
    
    await handleUpdateDocumentMetadata(documentToEdit, updates);
    setIsMetadataDialogOpen(false);
    setDocumentToEdit(null);
  }, [documentToEdit, editForm, handleUpdateDocumentMetadata, toast]);

  // Monitor document changes for dirty state
  useEffect(() => {
    const projectDocs = project.dao.documents || [];
    const currentDocsString = JSON.stringify(documents.map(d => ({ name: d.name, category: d.category, url: d.url, id: d.id })));
    const projectDocsString = JSON.stringify(projectDocs.map(d => ({ name: d.name, category: d.category, url: d.url, id: d.id })));
    setIsDirty(currentDocsString !== projectDocsString);
  }, [documents, project.dao.documents]);

  // Early return for non-editable view
  if (!canEdit) {
    return <DaoDocumentList title={title} />;
  }

  return (
    <Card className="w-full" role="main" aria-labelledby="document-management-title">
      <CardHeader className="space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="min-w-0 flex-1">
            <CardTitle 
              id="document-management-title"
              className="text-xl text-gray-900"
            >
              {title}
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
                  : 'Aucun document attaché'
                }
              </CardDescription>
            )}
          </div>
          
          {/* Compact action buttons in header - always visible when editing */}
          {canEdit && (
            <div className="flex items-center gap-4 flex-wrap">
              {/* Compact action buttons */}
              <ActionButtons 
                documentsCount={documentStats.total}
                onModeChange={(mode) => {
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
                    <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} aria-hidden="true" />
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
                      {React.createElement(getFileIcon(), { className: "h-3 w-3", 'aria-hidden': true })}
                      <span>{documentStats.uploaded}</span>
                      <span className="sr-only">documents enregistrés</span>
                    </Badge>
                  )}
                  {documentStats.pending > 0 && (
                    <Badge variant="warning" className="flex items-center gap-1">
                      {React.createElement(getFileIcon(), { className: "h-3 w-3", 'aria-hidden': true })}
                      <span>{documentStats.pending}</span>
                      <span className="sr-only">documents en attente</span>
                    </Badge>
                  )}
                  {documentStats.drafts > 0 && (
                    <Badge variant="outline" className="flex items-center gap-1">
                      {React.createElement(getFileIcon(), { className: "h-3 w-3", 'aria-hidden': true })}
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
        {/* Document management interface */}
        {isDocumentManagementVisible && (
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
                  <h2 
                    id="upload-section-heading"
                    className="text-lg font-medium text-gray-900"
                  >
                    Téléverser des documents
                  </h2>
                  <DocumentUploader
                    documents={documents}
                    setDocuments={(newDocs) => {
                      const normalizedDocs = normalizeDocumentCategories(newDocs);
                      setDocuments(normalizedDocs);
                      setIsDirty(true);
                      // Switch to overview mode to show uploaded documents
                      if (newDocs.length > documents.length) {
                        setManagementMode('overview');
                      }
                    }}
                    onError={handleUploadError}
                  />
                </section>
              </>
            )}
            
            {/* Document list component - only show management UI in non-add modes */}
            {managementMode !== 'add' && (
              <DocumentList
                documents={documents}
                managementMode={managementMode}
                stats={documentStats}
                onView={handleViewDocument}
                onDownload={handleDownload}
                onEditMetadata={handleEditMetadata}
                onUpdateFile={handleUpdateDocument}
                onDelete={handleDeleteDocument}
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
                  {documents.map((doc) => (
                    <div key={`${doc.name}-${doc.id || 'local'}`} className="flex items-center justify-between gap-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="shrink-0">
                          {React.createElement(getFileIcon(doc.name), {
                            className: "h-5 w-5 text-muted-foreground",
                            'aria-hidden': true
                          })}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{doc.name}</p>
                          <p className="text-xs text-muted-foreground">{formatFileSize(doc.size)}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge variant="outline" className="hidden sm:inline-flex">
                          {doc.category || 'Autre'}
                        </Badge>
                        
                        {/* View button - opens in new tab */}
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-8 w-8" 
                          onClick={() => handleViewDocument(doc)}
                          disabled={!doc.id && (!doc.url || doc.url === '#')}
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                          <span className="sr-only">Consulter {doc.name}</span>
                        </Button>
                        
                        {/* Download button */}
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-8 w-8" 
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
        
        {/* Save section - only show when dirty */}
        {isDirty && (
          <>
            <Separator className="my-6" />
            <section 
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2"
              aria-labelledby="save-section-title"
            >
              <div className="text-sm text-muted-foreground">
                <span 
                  id="save-section-title"
                  className="flex items-center gap-2 text-amber-600"
                  role="alert"
                  aria-live="polite"
                >
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  Des modifications non sauvegardées sont présentes
                </span>
              </div>
              <Button 
                onClick={handleSave} 
                disabled={!isDirty || isSaving || isLoading}
                className={cn(
                  "min-w-[200px]",
                  isDirty && "bg-primary hover:bg-primary/90"
                )}
                aria-describedby="save-button-desc"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                    Enregistrement...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" aria-hidden="true" />
                    Enregistrer les documents
                  </>
                )}
              </Button>
              <div id="save-button-desc" className="sr-only">
                Enregistrer toutes les modifications apportées aux documents
              </div>
            </section>
          </>
        )}
      </CardContent>


      {/* Document View Dialog */}
      <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selectedDocument && React.createElement(getFileIcon(selectedDocument.name), {
                className: "h-5 w-5 text-muted-foreground",
                'aria-hidden': true
              })}
              Détails du document
            </DialogTitle>
          </DialogHeader>
          {selectedDocument && (
            <div className="space-y-6">
              {/* Document Header */}
              <div className="flex items-start gap-4 p-4 bg-muted/30 rounded-lg">
                <div className="flex-shrink-0">
                  {React.createElement(getFileIcon(selectedDocument.name), {
                    className: "h-6 w-6 text-muted-foreground",
                    'aria-hidden': true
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
                    <p className="mt-1 text-sm font-mono bg-muted/50 px-2 py-1 rounded">
                      {selectedDocument.id}
                    </p>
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
                  onClick={() => handleEditMetadata(selectedDocument)}
                >
                  <Settings className="h-4 w-4 mr-2" />
                  Éditer les métadonnées
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleUpdateDocument(selectedDocument)}
                >
                  <Edit className="h-4 w-4 mr-2" />
                  Remplacer
                </Button>
                <Button
                  onClick={() => handleDownload(selectedDocument)}
                  disabled={!selectedDocument.id && (!selectedDocument.url || selectedDocument.url === '#')}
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
              <span className="text-destructive font-medium">
                Cette action est irréversible.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              Annuler
            </AlertDialogCancel>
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
      <Dialog open={isMetadataDialogOpen} onOpenChange={setIsMetadataDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              Éditer les métadonnées
            </DialogTitle>
          </DialogHeader>
          {documentToEdit && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="document-name">Nom du document</Label>
                <Input
                  id="document-name"
                  value={editForm.name}
                  onChange={(e) => setEditForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Nom du document"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="document-category">Catégorie</Label>
                <Select
                  value={editForm.category}
                  onValueChange={(value) => setEditForm(prev => ({ ...prev, category: value }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner une catégorie" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Aucune catégorie</SelectItem>
                    <SelectItem value="Cahier des charges">Cahier des charges</SelectItem>
                    <SelectItem value="Devis quantitatif">Devis quantitatif</SelectItem>
                    <SelectItem value="Plans techniques">Plans techniques</SelectItem>
                    <SelectItem value="Documents légaux">Documents légaux</SelectItem>
                    <SelectItem value="Autres documents">Autres documents</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="document-description">Description</Label>
                <Textarea
                  id="document-description"
                  value={editForm.description}
                  onChange={(e) => setEditForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Description du document (optionnel)"
                  rows={3}
                />
              </div>
              
              <div className="flex justify-end gap-2 pt-4">
                <Button
                  variant="outline"
                  onClick={() => setIsMetadataDialogOpen(false)}
                >
                  Annuler
                </Button>
                <Button onClick={handleSaveMetadata}>
                  <Save className="h-4 w-4 mr-2" />
                  Enregistrer
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}


