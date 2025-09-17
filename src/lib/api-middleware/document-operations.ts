/**
 * Centralized document operations with permission handling
 * 
 * This module provides a unified interface for all document operations
 * with built-in permission error handling and user-friendly error messages.
 */

import { 
  deleteDocumentWithPermissionHandling,
  updateDocumentWithPermissionHandling,
  replaceDocumentWithPermissionHandling,
  bulkDeleteDocumentsWithPermissionHandling,
  uploadDocumentWithPermissionHandling
} from './document-api-wrapper';
import { useToast } from '@/hooks/use-toast';
import { getOwnershipError, isOwnershipError } from './permission-interceptor';
import type { Document } from '@/models/project';

/**
 * Hook for document operations with integrated error handling and toast notifications
 */
export function useDocumentOperations() {
  const { toast } = useToast();

  /**
   * Delete a document with permission handling and user feedback
   */
  const deleteDocument = async (
    projectId: string, 
    documentId: string, 
    documentName?: string
  ): Promise<boolean> => {
    try {
      await deleteDocumentWithPermissionHandling(projectId, documentId, documentName);
      
      toast({
        title: "Document supprimé",
        description: documentName 
          ? `Le document "${documentName}" a été supprimé avec succès.`
          : "Le document a été supprimé avec succès.",
      });
      
      return true;
    } catch (error) {
      // Permission errors are handled by the global error handler
      // Only show toast for non-permission errors
      if (!isOwnershipError(error)) {
        toast({
          title: "Erreur de suppression",
          description: "Une erreur est survenue lors de la suppression du document.",
          variant: "destructive",
        });
      }
      return false;
    }
  };

  /**
   * Update document metadata with permission handling
   */
  const updateDocument = async (
    projectId: string,
    documentId: string,
    updates: Partial<Document>,
    documentName?: string
  ): Promise<Document | null> => {
    try {
      const updatedDocument = await updateDocumentWithPermissionHandling(
        projectId, 
        documentId, 
        updates, 
        documentName
      );
      
      toast({
        title: "Document mis à jour",
        description: documentName 
          ? `Le document "${documentName}" a été mis à jour avec succès.`
          : "Le document a été mis à jour avec succès.",
      });
      
      return updatedDocument;
    } catch (error) {
      if (!isOwnershipError(error)) {
        toast({
          title: "Erreur de mise à jour",
          description: "Une erreur est survenue lors de la mise à jour du document.",
          variant: "destructive",
        });
      }
      return null;
    }
  };

  /**
   * Replace document file with permission handling
   */
  const replaceDocument = async (
    projectId: string,
    documentId: string,
    file: File,
    documentName?: string
  ): Promise<Document | null> => {
    try {
      const updatedDocument = await replaceDocumentWithPermissionHandling(
        projectId, 
        documentId, 
        file, 
        documentName
      );
      
      toast({
        title: "Fichier remplacé",
        description: `Le fichier "${file.name}" a été téléchargé avec succès.`,
      });
      
      return updatedDocument;
    } catch (error) {
      if (!isOwnershipError(error)) {
        toast({
          title: "Erreur de remplacement",
          description: "Une erreur est survenue lors du remplacement du fichier.",
          variant: "destructive",
        });
      }
      return null;
    }
  };

  /**
   * Upload new document with permission handling
   */
  const uploadDocument = async (
    projectId: string,
    file: File,
    category?: string,
    description?: string
  ): Promise<Document | null> => {
    try {
      const newDocument = await uploadDocumentWithPermissionHandling(
        projectId, 
        file, 
        category, 
        description
      );
      
      toast({
        title: "Document téléchargé",
        description: `Le document "${file.name}" a été téléchargé avec succès.`,
      });
      
      return newDocument;
    } catch (error) {
      if (!isOwnershipError(error)) {
        toast({
          title: "Erreur de téléchargement",
          description: "Une erreur est survenue lors du téléchargement du document.",
          variant: "destructive",
        });
      }
      return null;
    }
  };

  /**
   * Bulk delete documents with detailed feedback
   */
  const bulkDeleteDocuments = async (
    projectId: string,
    documents: { id: string; name?: string }[]
  ): Promise<{
    successful: string[];
    failed: Array<{ documentId: string; documentName?: string; error: any }>;
  }> => {
    const result = await bulkDeleteDocumentsWithPermissionHandling(projectId, documents);
    
    // Show summary toast
    if (result.successful.length > 0 && result.failed.length === 0) {
      toast({
        title: "Documents supprimés",
        description: `${result.successful.length} document(s) supprimé(s) avec succès.`,
      });
    } else if (result.successful.length > 0 && result.failed.length > 0) {
      toast({
        title: "Suppression partielle",
        description: `${result.successful.length} document(s) supprimé(s), ${result.failed.length} échec(s).`,
        variant: "destructive",
      });
    } else if (result.failed.length > 0) {
      // Don't show toast for permission errors as they're handled by global handler
      const hasNonPermissionErrors = result.failed.some(f => !isOwnershipError(f.error));
      if (hasNonPermissionErrors) {
        toast({
          title: "Erreur de suppression",
          description: "Aucun document n'a pu être supprimé.",
          variant: "destructive",
        });
      }
    }
    
    return result;
  };

  return {
    deleteDocument,
    updateDocument,
    replaceDocument,
    uploadDocument,
    bulkDeleteDocuments
  };
}

/**
 * Utility function to check if a user can perform an operation on a document
 * This is a client-side check for UI purposes - the server always has final authority
 */
export function canUserModifyDocument(
  document: { uploadedBy?: string },
  currentUserId?: string,
  isAdmin: boolean = false
): boolean {
  // Admins can modify any document
  if (isAdmin) return true;
  
  // Users can modify documents they uploaded
  if (document.uploadedBy && currentUserId) {
    return document.uploadedBy === currentUserId;
  }
  
  // If ownership info is missing, assume user cannot modify
  // The server will provide the definitive answer
  return false;
}

/**
 * Get a user-friendly message explaining why an operation might be restricted
 */
export function getOperationRestrictionMessage(
  document: { uploadedBy?: string; uploadedByUser?: { name?: string; email?: string; role?: string } },
  currentUserId?: string,
  isAdmin: boolean = false
): string | null {
  if (canUserModifyDocument(document, currentUserId, isAdmin)) {
    return null;
  }
  
  if (isAdmin) {
    return null; // Admins should not see restriction messages
  }
  
  if (document.uploadedByUser?.name) {
    return `Ce document appartient à ${document.uploadedByUser.name}. Vous ne pouvez modifier que les documents que vous avez téléchargés.`;
  }
  
  return "Vous ne pouvez modifier que les documents que vous avez téléchargés.";
}