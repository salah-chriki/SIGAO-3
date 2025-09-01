'use client';

import { useEffect, useMemo, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import type { Project, User, Document } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Loader2, Save, Download, FileSpreadsheet, FileText, Paperclip, FolderOpen, CheckCircle2, Clock, AlertTriangle, RefreshCw, Eye, Edit, Trash2, Upload, Plus, MoreVertical, X } from 'lucide-react';
import { useProjectStore } from '@/stores/project-store';
import { useToast } from '@/hooks/use-toast';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { downloadFile, createAuthHeaders } from '@/lib/auth-utils';
import { mapCategoryToFrontend } from '@/lib/document-category-mapping';
import { cn } from '@/lib/utils';

interface EditableDaoDocumentsProps {
  project: Project;
  user: User;
  canEdit: boolean;
  title?: string;
}

export function EditableDaoDocuments({ project, user, canEdit, title = 'Documents du DAO' }: EditableDaoDocumentsProps) {
  const { toast } = useToast();
  const updateProject = useProjectStore((s) => s.updateProject);
  const params = useParams<{ id: string }>();
  const daoId = params?.id;
  const [documents, setDocuments] = useState<Document[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());
  const [selectedDocument, setSelectedDocument] = useState<Document | null>(null);
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [documentToDelete, setDocumentToDelete] = useState<Document | null>(null);
  const [isDocumentManagementVisible, setIsDocumentManagementVisible] = useState(false);
  const [managementMode, setManagementMode] = useState<'overview' | 'add' | 'edit' | 'delete' | 'view'>('overview');
  
  // Function to normalize document categories from backend to frontend
  const normalizeDocumentCategories = useCallback((docs: Document[]): Document[] => {
    return docs.map(doc => ({
      ...doc,
      category: doc.category ? mapCategoryToFrontend(doc.category) : undefined
    }));
  }, []);

  // Initialize documents with normalized categories
  useEffect(() => {
    const initialDocs = project.dao.documents || [];
    const normalizedDocs = normalizeDocumentCategories(initialDocs);
    setDocuments(normalizedDocs);
  }, [project.dao.documents, normalizeDocumentCategories]);
  
  // Refresh documents from API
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
        cache: 'no-store', // Force fresh data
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
  }, [daoId, toast]);

  // Handle document viewing
  const handleViewDocument = useCallback((doc: Document) => {
    setSelectedDocument(doc);
    setIsViewDialogOpen(true);
    setIsDocumentManagementVisible(true);
    setManagementMode('view'); // Set mode to view
  }, []);

  // Handle document deletion
  const handleDeleteDocument = useCallback(async (doc: Document) => {
    try {
      const updatedDocuments = documents.filter(d => d.name !== doc.name);
      const normalizedUpdatedDocuments = normalizeDocumentCategories(updatedDocuments);
      setDocuments(normalizedUpdatedDocuments);
      setDocumentToDelete(null);
      setIsDeleteDialogOpen(false);
      setIsDocumentManagementVisible(true);
      setManagementMode('delete'); // Set mode to delete
      
      toast({
        title: 'Document supprimé',
        description: `Le document "${doc.name}" a été supprimé avec succès.`,
      });
    } catch (error) {
      console.error('Delete error:', error);
      toast({
        variant: 'destructive',
        title: 'Erreur de suppression',
        description: 'Impossible de supprimer le document. Veuillez réessayer.',
      });
    }
  }, [documents, toast, normalizeDocumentCategories]);

  // Handle document replacement/update
  const handleUpdateDocument = useCallback((doc: Document) => {
    setIsDocumentManagementVisible(true);
    setManagementMode('edit'); // Set mode to edit
    // Trigger file input for replacement
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.pdf,.doc,.docx,.xls,.xlsx';
    fileInput.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        // Replace the document with the new file
        const updatedDoc: Document = {
          ...doc,
          name: file.name,
          size: file.size,
          type: file.type,
          url: '#', // Reset URL since it's a new file
          id: undefined, // Remove ID since it's a new file
        };
        
        const updatedDocuments = documents.map(d => 
          d.name === doc.name ? updatedDoc : d
        );
        const normalizedUpdatedDocuments = normalizeDocumentCategories(updatedDocuments);
        setDocuments(normalizedUpdatedDocuments);
        
        toast({
          title: 'Document mis à jour',
          description: `Le document "${doc.name}" a été remplacé par "${file.name}".`,
        });
      }
    };
    fileInput.click();
  }, [documents, toast, normalizeDocumentCategories]);

  // Get dynamic management content based on mode
  const getManagementContent = useCallback(() => {
    switch (managementMode) {
      case 'add':
        return {
          title: 'Ajouter des documents',
          description: 'Téléversez de nouveaux documents pour votre DAO',
          icon: Plus,
          color: 'text-blue-600',
          bgColor: 'bg-blue-50',
          showUploader: true,
          showDocumentList: false
        };
      case 'edit':
        return {
          title: 'Éditer les documents',
          description: 'Modifiez ou remplacez les documents existants',
          icon: Edit,
          color: 'text-orange-600',
          bgColor: 'bg-orange-50',
          showUploader: true,
          showDocumentList: true
        };
      case 'delete':
        return {
          title: 'Supprimer des documents',
          description: 'Supprimez les documents non nécessaires',
          icon: Trash2,
          color: 'text-red-600',
          bgColor: 'bg-red-50',
          showUploader: false,
          showDocumentList: true
        };
      case 'view':
        return {
          title: 'Consulter les documents',
          description: 'Visualisez et téléchargez les documents',
          icon: Eye,
          color: 'text-green-600',
          bgColor: 'bg-green-50',
          showUploader: false,
          showDocumentList: true
        };
      default: // overview
        return {
          title: 'Gestion des documents',
          description: 'Gérez tous vos documents en un seul endroit',
          icon: FolderOpen,
          color: 'text-gray-600',
          bgColor: 'bg-gray-50',
          showUploader: true,
          showDocumentList: true
        };
    }
  }, [managementMode]);
  
  // Enhanced download handler with better error feedback
  const handleDownload = async (doc: Document) => {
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
  };

  // Load documents from API or project data
  useEffect(() => {
    let isMounted = true;
    const loadDocuments = async () => {
      if (!daoId) {
        // If no daoId, use project documents as fallback
        const projectDocs = project.dao.documents || [];
        const normalizedDocs = normalizeDocumentCategories(projectDocs);
        setDocuments(normalizedDocs);
        setIsDirty(false);
        return;
      }
      
      setIsLoading(true);
      try {
        const authHeaders = createAuthHeaders();
        const res = await fetch(`/api/documents/dao/${daoId}`, {
          credentials: 'include',
          headers: {
            'content-type': 'application/json',
            ...authHeaders,
          },
        });
        if (!res.ok) {
          console.warn(`Failed to load documents: ${res.status} ${res.statusText}`);
          // Fallback to project documents if API fails
          if (isMounted) {
            const projectDocs = project.dao.documents || [];
            const normalizedDocs = normalizeDocumentCategories(projectDocs);
            setDocuments(normalizedDocs);
            setIsDirty(false);
          }
          return;
        }
        const json = await res.json();
        const data: Document[] = Array.isArray(json) ? json : (json?.data ?? []);
        const normalizedData = normalizeDocumentCategories(data);
        if (isMounted) {
          setDocuments(normalizedData);
          setIsDirty(false);
        }
      } catch (error) {
        console.warn('Failed to load documents:', error);
        // Fallback to project documents on error
        if (isMounted) {
          const projectDocs = project.dao.documents || [];
          const normalizedDocs = normalizeDocumentCategories(projectDocs);
          setDocuments(normalizedDocs);
          setIsDirty(false);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };
    loadDocuments();
    return () => {
      isMounted = false;
    };
  }, [daoId, project.dao.documents]);

  useEffect(() => {
    // Compare current documents with project documents to determine if dirty
    const projectDocs = project.dao.documents || [];
    const currentDocsString = JSON.stringify(documents.map(d => ({ name: d.name, category: d.category, url: d.url, id: d.id })));
    const projectDocsString = JSON.stringify(projectDocs.map(d => ({ name: d.name, category: d.category, url: d.url, id: d.id })));
    setIsDirty(currentDocsString !== projectDocsString);
  }, [documents, project.dao.documents]);

  // Enhanced save handler with separate document update API
  const handleSave = async () => {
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
              // Update project store silently to keep data in sync
              updateProject(updated).catch(console.warn);
            }
            return;
          } else {
            console.warn('Document API update failed, falling back to project update');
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
        description: `${documents.length} document${documents.length > 1 ? 's' : ''} mis à jour via le projet.`,
      });
      setIsDirty(false);
    } catch (e) {
      console.error('Save error:', e);
      toast({ 
        variant: 'destructive', 
        title: 'Erreur d\'enregistrement', 
        description: 'Échec de la mise à jour des documents. Veuillez réessayer.' 
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Enhanced icon rendering with better visual representation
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

  // Enhanced file size formatting
  const formatFileSize = (bytes?: number): string => {
    if (bytes === undefined) return 'Taille inconnue';
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Get document status for UI
  const getDocumentStatus = (doc: Document) => {
    if (doc.id) {
      return { status: 'uploaded', label: 'Enregistré', icon: CheckCircle2, variant: 'default' as const };
    }
    if (doc.url && doc.url !== '#') {
      return { status: 'pending', label: 'En attente', icon: Clock, variant: 'secondary' as const };
    }
    return { status: 'draft', label: 'Brouillon', icon: AlertTriangle, variant: 'outline' as const };
  };

  // Calculate stats for display
  const documentStats = useMemo(() => {
    const total = documents.length;
    const uploaded = documents.filter(doc => doc.id).length;
    const pending = documents.filter(doc => !doc.id && doc.url && doc.url !== '#').length;
    const drafts = total - uploaded - pending;
    return { total, uploaded, pending, drafts };
  }, [documents]);

  if (!canEdit) {
    return <DaoDocumentList title={title} />;
  }

  return (
    <Card className="w-full">
      <CardHeader className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-xl">{title}</CardTitle>
            {isLoading ? (
              <CardDescription className="flex items-center gap-2 mt-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Chargement des documents...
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
          <div className="flex items-center gap-4">
            {daoId && (
              <div className="flex items-center gap-2">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={refreshDocuments}
                  disabled={isLoading || isSaving}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} />
                  Actualiser
                </Button>
                <div className="text-xs text-muted-foreground">
                  Dernière mise à jour: {lastRefresh.toLocaleTimeString()}
                </div>
              </div>
            )}
            {documentStats.total > 0 && (
              <div className="flex gap-2">
                {documentStats.uploaded > 0 && (
                  <Badge variant="default" className="flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" />
                    {documentStats.uploaded}
                  </Badge>
                )}
                {documentStats.pending > 0 && (
                  <Badge variant="secondary" className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {documentStats.pending}
                  </Badge>
                )}
                {documentStats.drafts > 0 && (
                  <Badge variant="outline" className="flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" />
                    {documentStats.drafts}
                  </Badge>
                )}
              </div>
            )}
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-6">
        {/* Document Management Toggle Button */}
        {!isDocumentManagementVisible && (
          <div className="text-center py-8">
            <div className="space-y-4">
              <h3 className="text-lg font-medium mb-4">Que souhaitez-vous faire ?</h3>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Button
                  onClick={() => {
                    setIsDocumentManagementVisible(true);
                    setManagementMode('add');
                  }}
                  className="flex items-center gap-2"
                  variant="outline"
                >
                  <Plus className="h-4 w-4" />
                  Ajouter des documents
                </Button>
                {documents.length > 0 && (
                  <>
                    <Button
                      onClick={() => {
                        setIsDocumentManagementVisible(true);
                        setManagementMode('edit');
                      }}
                      className="flex items-center gap-2"
                      variant="outline"
                    >
                      <Edit className="h-4 w-4" />
                      Éditer des documents
                    </Button>
                    <Button
                      onClick={() => {
                        setIsDocumentManagementVisible(true);
                        setManagementMode('delete');
                      }}
                      className="flex items-center gap-2"
                      variant="outline"
                    >
                      <Trash2 className="h-4 w-4" />
                      Supprimer des documents
                    </Button>
                    <Button
                      onClick={() => {
                        setIsDocumentManagementVisible(true);
                        setManagementMode('view');
                      }}
                      className="flex items-center gap-2"
                      variant="outline"
                    >
                      <Eye className="h-4 w-4" />
                      Consulter les documents
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Document Management Section - Dynamic content based on mode */}
        {isDocumentManagementVisible && (() => {
          const content = getManagementContent();
          const IconComponent = content.icon;
          
          return (
            <>
              {/* Dynamic Header */}
              <div className={`space-y-4 p-4 rounded-lg ${content.bgColor} border`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg bg-white ${content.color}`}>
                      <IconComponent className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-medium">{content.title}</h3>
                      <p className="text-sm text-muted-foreground">{content.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {/* Mode Switcher */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56">
                        <DropdownMenuItem onClick={() => setManagementMode('overview')}>
                          <FolderOpen className="h-4 w-4 mr-2" />
                          Vue générale
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setManagementMode('add')}>
                          <Plus className="h-4 w-4 mr-2" />
                          Ajouter des documents
                        </DropdownMenuItem>
                        {documents.length > 0 && (
                          <>
                            <DropdownMenuItem onClick={() => setManagementMode('edit')}>
                              <Edit className="h-4 w-4 mr-2" />
                              Éditer des documents
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setManagementMode('view')}>
                              <Eye className="h-4 w-4 mr-2" />
                              Consulter les documents
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem 
                              onClick={() => setManagementMode('delete')}
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Supprimer des documents
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setIsDocumentManagementVisible(false);
                        setManagementMode('overview');
                      }}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Action Buttons based on mode */}
                <div className="flex gap-2">
                  {managementMode === 'add' && (
                    <Button
                      onClick={() => {
                        const fileInput = document.createElement('input');
                        fileInput.type = 'file';
                        fileInput.accept = '.pdf,.doc,.docx,.xls,.xlsx';
                        fileInput.multiple = true;
                        fileInput.onchange = (e) => {
                          const files = (e.target as HTMLInputElement).files;
                          if (files) {
                            toast({
                              title: 'Fichiers sélectionnés',
                              description: `${files.length} fichier(s) sélectionné(s) pour téléversement.`,
                            });
                          }
                        };
                        fileInput.click();
                      }}
                      className="flex items-center gap-2"
                      size="sm"
                    >
                      <Upload className="h-4 w-4" />
                      Sélectionner des fichiers
                    </Button>
                  )}
                  {managementMode === 'edit' && (
                    <div className="text-sm text-muted-foreground">
                      Cliquez sur les actions d'édition dans la liste des documents ci-dessous
                    </div>
                  )}
                  {managementMode === 'delete' && (
                    <div className="text-sm text-destructive">
                      ⚠️ Utilisez les actions de suppression avec précaution
                    </div>
                  )}
                  {managementMode === 'view' && (
                    <div className="text-sm text-muted-foreground">
                      Consultez les détails et téléchargez les documents
                    </div>
                  )}
                </div>
              </div>


            </>
          );
        })()}

        {/* Documents List Section - Show based on management mode */}
        {documents.length > 0 && isDocumentManagementVisible && (() => {
          const content = getManagementContent();
          return content.showDocumentList && (
            <>
              <Separator />
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-medium flex items-center gap-2">
                    <FileText className="h-5 w-5 text-muted-foreground" />
                    Documents attachés
                  </h3>
                  <div className="flex items-center gap-3">
                    <div className="text-xs text-muted-foreground">
                      {documentStats.total} document{documentStats.total > 1 ? 's' : ''} au total
                    </div>
                    <Badge variant="outline" className="text-xs">
                      {documentStats.uploaded} enregistré{documentStats.uploaded > 1 ? 's' : ''}
                    </Badge>
                    {documentStats.pending > 0 && (
                      <Badge variant="secondary" className="text-xs">
                        {documentStats.pending} en attente
                      </Badge>
                    )}
                    {documentStats.drafts > 0 && (
                      <Badge variant="outline" className="text-xs">
                        {documentStats.drafts} brouillon{documentStats.drafts > 1 ? 's' : ''}
                      </Badge>
                    )}
                  </div>
                </div>
                
                <div className="grid gap-4">
                {documents.map((doc) => {
                  const status = getDocumentStatus(doc);
                  const StatusIcon = status.icon;
                  
                  return (
                    <div 
                      key={doc.name} 
                      className={cn(
                        "group relative p-4 border rounded-lg transition-all hover:shadow-md hover:border-primary/20",
                        status.status === 'draft' && "border-dashed border-orange-200 bg-orange-50/50",
                        status.status === 'uploaded' && "border-green-200 bg-green-50/50",
                        status.status === 'pending' && "border-blue-200 bg-blue-50/50"
                      )}
                    >
                      <div className="flex items-start gap-4">
                        {/* File Icon */}
                        <div className="relative flex-shrink-0">
                          {getFileIcon(doc.name)}
                          <div className="absolute -top-1 -right-1">
                            <Badge 
                              variant={status.variant} 
                              className="text-xs px-1.5 py-0.5 h-5 flex items-center gap-1"
                            >
                              <StatusIcon className="h-2.5 w-2.5" />
                            </Badge>
                          </div>
                        </div>

                        {/* Document Info */}
                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <h4 className="font-medium text-sm truncate" title={doc.name}>
                                {doc.name}
                              </h4>
                              <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                                <span className="flex items-center gap-1">
                                  <FileText className="h-3 w-3" />
                                  {formatFileSize(doc.size)}
                                </span>
                                {doc.category && (
                                  <span className="flex items-center gap-1">
                                    <Badge variant="outline" className="text-xs px-2 py-0.5">
                                      {doc.category}
                                    </Badge>
                                  </span>
                                )}
                                <span className="flex items-center gap-1">
                                  <StatusIcon className="h-3 w-3" />
                                  {status.label}
                                </span>
                              </div>
                            </div>

                            {/* Action Buttons - Mode-aware */}
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              {(managementMode === 'view' || managementMode === 'overview') && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleViewDocument(doc)}
                                  className="h-8 w-8 p-0"
                                  title="Voir les détails"
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                              )}

                              {(managementMode === 'view' || managementMode === 'overview') && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleDownload(doc)}
                                  disabled={!doc.id && (!doc.url || doc.url === '#')}
                                  className="h-8 w-8 p-0"
                                  title="Télécharger"
                                >
                                  <Download className="h-4 w-4" />
                                </Button>
                              )}

                              {(managementMode === 'edit' || managementMode === 'overview') && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleUpdateDocument(doc)}
                                  className="h-8 w-8 p-0"
                                  title="Remplacer le fichier"
                                >
                                  <Edit className="h-4 w-4" />
                                </Button>
                              )}

                              {(managementMode === 'delete' || managementMode === 'overview') && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setDocumentToDelete(doc);
                                    setIsDeleteDialogOpen(true);
                                  }}
                                  className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                                  title="Supprimer"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              )}

                              {managementMode === 'overview' && (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-8 w-8 p-0"
                                      title="Plus d'actions"
                                    >
                                      <MoreVertical className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-48">
                                    <DropdownMenuItem onClick={() => handleViewDocument(doc)}>
                                      <Eye className="h-4 w-4 mr-2" />
                                      Voir les détails
                                    </DropdownMenuItem>
                                    <DropdownMenuItem 
                                      onClick={() => handleDownload(doc)}
                                      disabled={!doc.id && (!doc.url || doc.url === '#')}
                                    >
                                      <Download className="h-4 w-4 mr-2" />
                                      Télécharger
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={() => {
                                      handleUpdateDocument(doc);
                                      setIsDocumentManagementVisible(true);
                                    }}>
                                      <Edit className="h-4 w-4 mr-2" />
                                      Remplacer le fichier
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem 
                                      onClick={() => {
                                        setDocumentToDelete(doc);
                                        setIsDeleteDialogOpen(true);
                                        setIsDocumentManagementVisible(true);
                                      }}
                                      className="text-destructive focus:text-destructive"
                                    >
                                      <Trash2 className="h-4 w-4 mr-2" />
                                      Supprimer
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              )}
                            </div>
                          </div>

                          {/* Document Preview/Description */}
                          {doc.category && (
                            <div className="text-xs text-muted-foreground bg-muted/30 rounded px-2 py-1">
                              Catégorie: {doc.category}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                </div>
              </div>
            </>
          );
        })()}
        

        
        {/* Save Section */}
        {isDirty && (
          <>
            <Separator />
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
              <div className="text-sm text-muted-foreground">
                {isDirty ? (
                  <span className="flex items-center gap-2 text-amber-600">
                    <AlertTriangle className="h-4 w-4" />
                    Des modifications non sauvegardées sont présentes
                  </span>
                ) : (
                  <span className="flex items-center gap-2 text-green-600">
                    <CheckCircle2 className="h-4 w-4" />
                    Tous les changements sont sauvegardés
                  </span>
                )}
              </div>
              <Button 
                onClick={handleSave} 
                disabled={!isDirty || isSaving || isLoading}
                className={cn(
                  "min-w-[180px]",
                  isDirty && "bg-primary hover:bg-primary/90"
                )}
              >
                {isSaving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Enregistrement...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Enregistrer les documents
                  </>
                )}
              </Button>
            </div>
          </>
        )}
      </CardContent>

      {/* Document View Dialog */}
      <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selectedDocument && getFileIcon(selectedDocument.name)}
              Détails du document
            </DialogTitle>
          </DialogHeader>
          {selectedDocument && (
            <div className="space-y-6">
              {/* Document Header */}
              <div className="flex items-start gap-4 p-4 bg-muted/30 rounded-lg">
                <div className="flex-shrink-0">
                  {getFileIcon(selectedDocument.name)}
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
              onClick={() => documentToDelete && handleDeleteDocument(documentToDelete)}
              className="bg-destructive hover:bg-destructive/90"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}


