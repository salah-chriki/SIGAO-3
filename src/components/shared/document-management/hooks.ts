import { useCallback } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  FileSpreadsheet,
  Paperclip,
  Plus,
  Edit,
  Trash2,
  Eye,
  FolderOpen,
} from 'lucide-react';
import type { Document } from '@/lib/types';
import type { DocumentStats, DocumentStatus, ManagementMode, ManagementContent } from './types';

/**
 * Hook for document utility functions and calculations
 */
export function useDocumentUtils() {
  // Enhanced file size formatting
  const formatFileSize = useCallback((bytes?: number): string => {
    if (bytes === undefined) return 'Taille inconnue';
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }, []);

  // Enhanced icon rendering with better visual representation
  const getFileIcon = useCallback((fileName?: string) => {
    if (!fileName) return Paperclip;
    const extension = fileName.split('.').pop()?.toLowerCase();
    switch (extension) {
      case 'pdf':
        return FileText;
      case 'doc':
      case 'docx':
        return FileText;
      case 'xls':
      case 'xlsx':
        return FileSpreadsheet;
      default:
        return Paperclip;
    }
  }, []);

  // Get document status for UI with improved accessibility
  const getDocumentStatus = useCallback((doc: Document): DocumentStatus => {
    if (doc.id) {
      return {
        status: 'uploaded',
        label: 'Enregistré',
        icon: CheckCircle2,
        variant: 'success' as const,
      };
    }
    if (doc.url && doc.url !== '#') {
      return {
        status: 'pending',
        label: 'En attente',
        icon: Clock,
        variant: 'warning' as const,
      };
    }
    return {
      status: 'draft',
      label: 'Brouillon',
      icon: AlertTriangle,
      variant: 'outline' as const,
    };
  }, []);

  // Calculate document statistics
  const calculateDocumentStats = useCallback((documents: Document[]): DocumentStats => {
    const total = documents.length;
    const uploaded = documents.filter(doc => doc.id).length;
    const pending = documents.filter(doc => !doc.id && doc.url && doc.url !== '#').length;
    const drafts = total - uploaded - pending;
    return { total, uploaded, pending, drafts };
  }, []);

  // Get management content configuration
  const getManagementContent = useCallback((mode: ManagementMode): ManagementContent => {
    switch (mode) {
      case 'add':
        return {
          title: 'Ajouter des documents',
          description: "Téléversez de nouveaux documents pour votre appel d’offres",
          icon: Plus,
          color: 'text-primary-text',
          bgColor: 'bg-primary-subtle',
          showUploader: true,
          showDocumentList: false,
        };
      case 'edit':
        return {
          title: 'Éditer les documents',
          description: 'Modifiez ou remplacez les documents existants',
          icon: Edit,
          color: 'text-warning-text',
          bgColor: 'bg-warning-subtle',
          showUploader: true,
          showDocumentList: true,
        };
      case 'delete':
        return {
          title: 'Supprimer des documents',
          description: 'Supprimez les documents non nécessaires',
          icon: Trash2,
          color: 'text-destructive',
          bgColor: 'bg-destructive-subtle',
          showUploader: false,
          showDocumentList: true,
        };
      case 'view':
        return {
          title: 'Consulter les documents',
          description: 'Visualisez et téléchargez les documents',
          icon: Eye,
          color: 'text-success',
          bgColor: 'bg-success-subtle',
          showUploader: false,
          showDocumentList: true,
        };
      default: // overview
        return {
          title: 'Gestion des documents',
          description: 'Gérez tous vos documents en un seul endroit',
          icon: FolderOpen,
          color: 'text-muted-foreground',
          bgColor: 'bg-muted',
          showUploader: true,
          showDocumentList: true,
        };
    }
  }, []);

  return {
    formatFileSize,
    getFileIcon,
    getDocumentStatus,
    calculateDocumentStats,
    getManagementContent,
  };
}

/**
 * Hook for document operations with improved error handling
 */
export function useDocumentOperations() {
  const triggerFileUpload = useCallback(
    (options: { multiple?: boolean; accept?: string; onSelect: (files: FileList) => void }) => {
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = options.accept || '.pdf,.doc,.docx,.xls,.xlsx';
      fileInput.multiple = options.multiple || false;
      fileInput.setAttribute('aria-label', 'Sélectionner des fichiers à téléverser');

      fileInput.onchange = e => {
        const files = (e.target as HTMLInputElement).files;
        if (files && files.length > 0) {
          options.onSelect(files);
        }
      };

      // Focus management for accessibility
      fileInput.style.position = 'absolute';
      fileInput.style.left = '-9999px';
      document.body.appendChild(fileInput);
      fileInput.click();
      document.body.removeChild(fileInput);
    },
    []
  );

  return {
    triggerFileUpload,
  };
}
