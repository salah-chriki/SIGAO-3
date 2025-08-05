'use client';

import React, { useState, useCallback, useRef } from 'react';
import { FileText, FileSpreadsheet, FileUp, X, Paperclip, UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { Document, DocumentCategory } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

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
    "Dossier d'Appel d'Offres",
    "Cahier des Clauses Techniques Particulières (CCTP)",
    "Règlement de Consultation (RC)",
    "Plans Techniques",
    "Spécifications Fonctionnelles",
    "Contrat",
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

interface DocumentUploaderProps {
    documents: Document[];
    setDocuments: (documents: Document[]) => void;
}

export function DocumentUploader({ documents, setDocuments }: DocumentUploaderProps) {
    const { toast } = useToast();
    const [isDragging, setIsDragging] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFiles = (files: FileList | null) => {
        if (!files) return;

        let newDocs: Document[] = [...documents];
        
        for (const file of Array.from(files)) {
            if (file.size > MAX_SIZE_BYTES) {
                toast({ variant: 'destructive', title: 'Fichier trop volumineux', description: `Le fichier ${file.name} dépasse la taille maximale de ${MAX_SIZE_MB}MB.` });
                continue;
            }
            if (!Object.keys(ACCEPTED_MIME_TYPES).includes(file.type)) {
                toast({ variant: 'destructive', title: 'Type de fichier non supporté', description: `Le fichier ${file.name} a un type non supporté.` });
                continue;
            }
            if (documents.some(doc => doc.name === file.name)) {
                toast({ variant: 'destructive', title: 'Fichier dupliqué', description: `Le fichier ${file.name} a déjà été ajouté.` });
                continue;
            }

            newDocs.push({
                name: file.name,
                url: '#', // Placeholder URL
                size: file.size,
                type: file.type,
                category: 'Autre'
            });
        }
        setDocuments(newDocs);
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
    };

    const handleCategoryChange = (fileName: string, category: DocumentCategory) => {
        setDocuments(documents.map(doc => doc.name === fileName ? { ...doc, category } : doc));
    };
    
    return (
        <div className="space-y-4">
             <div
                onDragEnter={handleDragEnter}
                onDragLeave={handleDragLeave}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                    "relative flex items-center justify-center w-full p-4 border-2 border-dashed rounded-lg cursor-pointer transition-colors",
                    isDragging ? "border-primary bg-primary/10" : "border-border hover:border-primary/50"
                )}
            >
                <div className="flex items-center gap-4 text-center md:text-left">
                    <UploadCloud className="w-8 h-8 text-muted-foreground hidden md:block" />
                    <div>
                        <p className="font-semibold">Glissez-déposez ou cliquez pour téléverser</p>
                        <p className="text-xs text-muted-foreground">PDF, DOC, DOCX, XLS, XLSX (Max 10MB)</p>
                    </div>
                </div>
                <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => handleFiles(e.target.files)}
                    accept={Object.values(ACCEPTED_MIME_TYPES).join(',')}
                />
            </div>
            {documents.length > 0 && (
                <div className="space-y-2 pt-2">
                    <h4 className="font-medium">Documents joints</h4>
                    <div className="border rounded-md">
                        {documents.map((file) => (
                            <div key={file.name} className="flex items-center justify-between text-sm p-3 border-b last:border-b-0 flex-wrap gap-4">
                                <div className="flex items-center gap-4 flex-1 min-w-0">
                                    {getFileIcon(file.name)}
                                    <div className="min-w-0">
                                        <p className="font-medium truncate">{file.name}</p>
                                        <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-4 ml-auto">
                                     <Select value={file.category} onValueChange={(value) => handleCategoryChange(file.name, value as DocumentCategory)}>
                                        <SelectTrigger className="w-[220px]">
                                            <SelectValue placeholder="Catégoriser..." />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {CATEGORIES.map(cat => <SelectItem key={cat} value={cat}>{cat}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => handleRemoveFile(file.name)}>
                                        <X className="h-4 w-4" />
                                        <span className="sr-only">Retirer {file.name}</span>
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}
