
'use client';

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
  documents: Document[];
  title?: string;
}

export function DaoDocumentList({ documents, title = "Documents" }: DaoDocumentListProps) {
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
