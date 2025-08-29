'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import type { Project, User, Document } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, Save, Download, FileSpreadsheet, FileText, Paperclip } from 'lucide-react';
import { useProjectStore } from '@/stores/project-store';
import { useToast } from '@/hooks/use-toast';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { DocumentUploader } from '@/components/shared/document-uploader';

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
  const [documents, setDocuments] = useState<Document[]>(project.dao.documents || []);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  const getAuthToken = (): string | undefined => {
    try {
      const direct = localStorage.getItem('token') || localStorage.getItem('accessToken');
      if (direct) return direct;
      const persisted = localStorage.getItem('auth-storage');
      if (persisted) {
        const parsed = JSON.parse(persisted);
        return parsed?.state?.token || parsed?.token || undefined;
      }
    } catch {}
    return undefined;
  };

  const handleDownload = async (doc: Document) => {
    try {
      const downloadUrl = doc.id ? `/api/documents/${doc.id}/download` : doc.url;
      if (!downloadUrl || downloadUrl === '#') return;

      if (doc.id) {
        const token = getAuthToken();
        const res = await fetch(downloadUrl, {
          method: 'GET',
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        if (!res.ok) throw new Error(`Download failed (${res.status})`);
        const blob = await res.blob();
        const contentDisposition = res.headers.get('content-disposition') || '';
        const match = contentDisposition.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i);
        const fileName = decodeURIComponent(match?.[1] || match?.[2] || doc.name || 'document');
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        return;
      }

      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = doc.name || '';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) {
      if (doc.url && doc.url !== '#') {
        window.open(doc.url, '_blank', 'noopener,noreferrer');
      }
    }
  };

//   useEffect(() => {
//     setDocuments(project.dao.documents || []);
//     setIsDirty(false);
//   }, [project.dao.documents]);

  // Fetch documents by daoId from API (source of truth)
  useEffect(() => {
    let isMounted = true;
    const loadDocuments = async () => {
      if (!daoId) return;
      try {
        let token: string | undefined = undefined;
        if (typeof window !== 'undefined') {
          token = localStorage.getItem('token') || localStorage.getItem('accessToken') || undefined;
          if (!token) {
            try {
              const persisted = localStorage.getItem('auth-storage');
              if (persisted) {
                const parsed = JSON.parse(persisted);
                token = parsed?.state?.token || parsed?.token || undefined;
              }
            } catch {}
          }
        }

        const res = await fetch(`/api/documents/dao/${daoId}`, {
          credentials: 'include',
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        if (!res.ok) return; // keep existing state on failure
        const json = await res.json();
        const data: Document[] = Array.isArray(json) ? json : (json?.data ?? []);
        if (isMounted) {
          setDocuments(data);
          setIsDirty(false);
        }
      } catch {
        // ignore fetch errors for edit view; user still can manage local docs
      }
    };
    loadDocuments();
    return () => {
      isMounted = false;
    };
  }, [daoId]);

  useEffect(() => {
    const initial = project.dao.documents || [];
    setIsDirty(JSON.stringify(initial) !== JSON.stringify(documents));
  }, [documents, project.dao.documents]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const updated: Project = {
        ...project,
        dao: {
          ...project.dao,
          documents,
        },
        history: [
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
      toast({ title: 'Enregistré', description: 'Documents mis à jour avec succès.' });
      setIsDirty(false);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Erreur', description: 'Échec de la mise à jour des documents.' });
    } finally {
      setIsSaving(false);
    }
  };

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
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  if (!canEdit) {
    return <DaoDocumentList title={title} />;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <DocumentUploader documents={documents} setDocuments={setDocuments} />
        {documents.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-muted-foreground">Téléchargements</h4>
            <div className="mt-1 space-y-2 rounded-md border p-2">
              {documents.map((doc) => (
                <div key={doc.name} className="flex items-center justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="shrink-0">{getFileIcon(doc.name)}</div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{doc.name}</p>
                      <p className="text-xs text-muted-foreground">{formatFileSize(doc.size)}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleDownload(doc)}>
                      <Download className="h-4 w-4" />
                      <span className="sr-only">Télécharger {doc.name}</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="flex justify-end">
          <Button onClick={handleSave} disabled={!isDirty || isSaving}>
            {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Enregistrer les documents
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}


