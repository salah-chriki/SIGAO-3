/**
 * Document File Replacement API Service
 * 
 * This service provides functionality for replacing document files while keeping metadata
 * using the C# backend's /documents/{documentId}/replace-file endpoint.
 */

import type { Document } from '@/lib/types';
import { createAuthHeaders } from '@/lib/auth-utils';
import { getApiBaseUrl } from '@/lib/api-config';

/**
 * Request interface matching the C# ReplaceDocumentFileRequest DTO
 */
export interface ReplaceDocumentFileRequest {
  file: File;
}

/**
 * Response interface matching the C# API response
 */
export interface ReplaceDocumentFileResponse {
  success: boolean;
  document: Document; // Now includes uploadedBy and uploadedByUser fields
  message: string;
}

/**
 * Error response interface matching C# API error format
 */
export interface ReplaceDocumentFileError {
  error: {
    code: string;
    message: string;
    details?: any;
  };
}

/**
 * Replace a document file while keeping existing metadata
 * 
 * @param documentId - The ID of the document to replace
 * @param file - The new file to replace with
 * @returns Promise resolving to replacement response
 * @throws Error with user-friendly message on failure
 */
export async function replaceDocumentFile(
  documentId: string,
  file: File
): Promise<ReplaceDocumentFileResponse> {
  // Validate inputs
  if (!documentId || !documentId.trim()) {
    throw new Error('L\'ID du document est requis');
  }
  
  if (!file) {
    throw new Error('Le fichier de remplacement est requis');
  }
  
  if (file.size === 0) {
    throw new Error('Le fichier ne peut pas être vide');
  }
  
  // Get API configuration
  const apiBaseUrl = getApiBaseUrl();
  const authHeaders = createAuthHeaders();
  
  // Prepare FormData matching C# DTO structure
  const formData = new FormData();
  formData.append('File', file);
  
  try {
    const response = await fetch(`${apiBaseUrl}/documents/${documentId}/replace-file`, {
      method: 'PUT',
      credentials: 'include',
      headers: {
        ...authHeaders
        // Note: Don't set Content-Type for FormData - browser sets it automatically with boundary
      },
      body: formData,
    });
    
    if (!response.ok) {
      // Handle C# API error responses
      let errorMessage = `Échec du remplacement du fichier (${response.status})`;
      
      try {
        const errorData: ReplaceDocumentFileError = await response.json();
        if (errorData.error?.message) {
          // Map specific error codes to user-friendly messages
          switch (errorData.error.code) {
            case 'INVALID_USER_TOKEN':
              errorMessage = 'Votre session a expiré. Veuillez vous reconnecter pour continuer.';
              break;
            case 'DOCUMENT_NOT_FOUND':
              errorMessage = 'Le document est introuvable. Il a peut-être été supprimé.';
              break;
            case 'VALIDATION_ERROR':
              errorMessage = errorData.error.message;
              break;
            case 'OPERATION_ERROR':
              errorMessage = 'Impossible de remplacer le document. Veuillez réessayer.';
              break;
            case 'SERVER_ERROR':
              errorMessage = 'Une erreur est survenue sur le serveur. Veuillez réessayer dans quelques instants.';
              break;
            default:
              errorMessage = errorData.error.message || 'Une erreur inattendue est survenue lors du remplacement du document.';
          }
        }
      } catch {
        // Handle specific HTTP status codes when JSON parsing fails
        if (response.status === 401) {
          errorMessage = 'Votre session a expiré. Veuillez vous reconnecter pour continuer.';
        } else if (response.status === 403) {
          errorMessage = 'Vous n\'avez pas l\'autorisation de remplacer ce document.';
        } else if (response.status === 404) {
          errorMessage = 'Le document est introuvable. Il a peut-être été supprimé.';
        } else {
          errorMessage = 'Une erreur est survenue lors du remplacement du document. Veuillez réessayer.';
        }
      }
      
      throw new Error(errorMessage);
    }
    
    const result: ReplaceDocumentFileResponse = await response.json();
    return result;
    
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Erreur réseau lors du remplacement du fichier');
  }
}

/**
 * Validate a file for replacement
 * 
 * @param file - File to validate
 * @returns Array of validation error messages (empty if valid)
 */
export function validateFileForReplacement(file: File): string[] {
  const errors: string[] = [];
  
  const MAX_SIZE_MB = 10;
  const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;
  
  const ACCEPTED_MIME_TYPES = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ];
  
  if (file.size === 0) {
    errors.push('Le fichier ne peut pas être vide');
  }
  
  if (file.size > MAX_SIZE_BYTES) {
    errors.push(`Le fichier ne peut pas dépasser ${MAX_SIZE_MB}MB`);
  }
  
  if (!ACCEPTED_MIME_TYPES.includes(file.type)) {
    errors.push('Type de fichier non supporté. Utilisez PDF, DOC, DOCX, XLS ou XLSX');
  }
  
  return errors;
}