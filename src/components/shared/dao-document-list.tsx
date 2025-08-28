
'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import type { Document } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download, FileSpreadsheet, FileText, Paperclip } from 'lucide-react';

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
}

export function DaoDocumentList({ title = "Documents" }: DaoDocumentListProps) {
  const params = useParams<{ id: string }>();
  const daoId = params?.id;
  const [documents, setDocuments] = useState<Document[] | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    const loadDocuments = async () => {
      setIsLoading(true);
      setError(null);
      try {
        if (!daoId) {
          throw new Error('DAO id manquant dans le chemin');
        }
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
            } catch {
              // ignore JSON parse errors
            }
          }
        }
        const response = await fetch(`/api/documents/dao/${daoId}`, {
          credentials: 'include',
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        if (!response.ok) {
          if (response.status === 401) {
            throw new Error('Non autorisé. Veuillez vous connecter.');
          }
          throw new Error(`Failed to load documents (${response.status})`);
        }
        const json = await response.json();
        const data: Document[] = Array.isArray(json) ? json : (json?.data ?? []);
        if (isMounted) setDocuments(data);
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
  }, [daoId]);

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
          <div key={doc.name} className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="shrink-0">{getFileIcon(doc.name)}</div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{doc.name}</p>
                <p className="text-xs text-muted-foreground">{formatFileSize(doc.size)}</p>
              </div>
            </div>
             <div className="flex shrink-0 items-center gap-2">
               <Badge variant="outline" className="hidden sm:inline-flex">{doc.category || 'Autre'}</Badge>
                <Button variant="ghost" size="icon" asChild className="h-8 w-8">
                  <a href={doc.url} download>
                    <Download className="h-4 w-4" />
                    <span className="sr-only">Télécharger {doc.name}</span>
                  </a>
                </Button>
             </div>
          </div>
        ))}
      </div>
    </div>
  );
}
