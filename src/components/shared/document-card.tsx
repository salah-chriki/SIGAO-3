'use client';

import React from 'react';
import type { Document } from '@/models/project';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download, FileSpreadsheet, FileText, Paperclip } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

// Reuse the getFileIcon function from DaoDocumentList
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

interface DocumentCardProps {
    document: Document;
    onDownload?: (document: Document) => void;
    className?: string;
}

export function DocumentCard({ document, onDownload, className = '' }: DocumentCardProps) {
    const { toast } = useToast();

    const handleDownload = async (e: React.MouseEvent) => {
        e.preventDefault();
        
        try {
            // Call the onDownload callback if provided
            if (onDownload) {
                onDownload(document);
                return;
            }

            // Default download behavior - try direct download first
            if (document.url && document.url !== '#') {
                const link = window.document.createElement('a');
                link.href = document.url;
                link.download = document.name;
                window.document.body.appendChild(link);
                link.click();
                window.document.body.removeChild(link);
            } else {
                // Fallback: open in new tab if URL is not available for direct download
                window.open(document.url, '_blank');
            }
        } catch (error) {
            console.error('Download error:', error);
            
            // Error handling with fallback to opening in new tab
            try {
                if (document.url && document.url !== '#') {
                    window.open(document.url, '_blank');
                    toast({
                        title: 'Téléchargement alternatif',
                        description: 'Le document s\'ouvre dans un nouvel onglet.',
                    });
                } else {
                    throw new Error('URL not available');
                }
            } catch (fallbackError) {
                toast({
                    variant: 'destructive',
                    title: 'Erreur de téléchargement',
                    description: 'Impossible de télécharger le document. Veuillez réessayer.',
                });
            }
        }
    };

    return (
        <div className={`flex items-center justify-between gap-4 p-3 border rounded-lg hover:bg-muted/50 transition-colors ${className}`}>
            <div className="flex min-w-0 items-center gap-3">
                <div className="shrink-0">{getFileIcon(document.name)}</div>
                <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{document.name}</p>
                    <p className="text-xs text-muted-foreground">{formatFileSize(document.size)}</p>
                </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
                <Badge variant="outline" className="hidden sm:inline-flex">
                    {document.category || 'Autre'}
                </Badge>
                <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-8 w-8"
                    onClick={handleDownload}
                    disabled={!document.url || document.url === '#'}
                >
                    <Download className="h-4 w-4" />
                    <span className="sr-only">Télécharger {document.name}</span>
                </Button>
            </div>
        </div>
    );
}