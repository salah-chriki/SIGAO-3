/**
 * Standalone Document Upload Service
 * 
 * This service provides functionality for uploading documents to existing DAOs
 * using the C# backend's /documents/upload endpoint. It handles FormData preparation,
 * authentication, error handling, and integrates with the existing document category mapping.
 */

import type { Document, DocumentCategory } from '@/lib/types';
import { createAuthHeaders } from '@/lib/auth-utils';
import { getApiBaseUrl } from '@/lib/api-config';
import { mapCategoryToBackend } from '@/lib/document-category-mapping';

/**
 * Request interface matching the C# UploadDocumentRequest DTO
 */
export interface StandaloneUploadRequest {
  file: File;
  name: string;
  category: DocumentCategory;
  daoId: string;
  description?: string;
}

/**
 * Response interface matching the C# API response
 */
export interface StandaloneUploadResponse {
  success: boolean;
  document: Document;
  message: string;
}

/**
 * Error response interface matching C# API error format
 */
export interface StandaloneUploadError {
  error: {
    code: string;
    message: string;
    details?: any;
  };
}

/**
 * Result interface for batch uploads
 */
export interface BatchUploadResult {
  successful: StandaloneUploadResponse[];
  failed: { request: StandaloneUploadRequest; error: Error }[];
}

/**
 * Progress callback for upload operations
 */
export type UploadProgressCallback = (completed: number, total: number, currentFile: string) => void;

/**
 * Upload a single document to an existing DAO
 * 
 * @param request - The upload request containing file and metadata
 * @returns Promise resolving to upload response
 * @throws Error with user-friendly message on failure
 */
export async function uploadDocumentToDao(request: StandaloneUploadRequest): Promise<StandaloneUploadResponse> {
  const { file, name, category, daoId, description } = request;
  
  // Validate inputs
  if (!file || !name || !category || !daoId) {
    throw new Error('Tous les champs requis doivent être fournis');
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
  formData.append('Name', name);
  formData.append('Category', mapCategoryToBackend(category));
  formData.append('DaoId', daoId);
  
  if (description) {
    formData.append('Description', description);
  }
  
  try {
    const response = await fetch(`${apiBaseUrl}/documents/upload`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        ...authHeaders
        // Note: Don't set Content-Type for FormData - browser sets it automatically with boundary
      },
      body: formData,
    });
    
    if (!response.ok) {
      // Handle C# API error responses
      let errorMessage = `Échec du téléversement (${response.status})`;
      
      try {
        const errorData: StandaloneUploadError = await response.json();
        if (errorData.error?.message) {
          // Map specific error codes to user-friendly messages
          switch (errorData.error.code) {
            case 'INVALID_USER_TOKEN':
              errorMessage = 'Votre session a expiré. Veuillez vous reconnecter.';
              break;
            case 'VALIDATION_ERROR':
              errorMessage = errorData.error.message;
              break;
            case 'PROCESSING_ERROR':
              errorMessage = 'Erreur lors du traitement du fichier. Veuillez réessayer.';
              break;
            case 'OPERATION_ERROR':
              errorMessage = 'Erreur lors de l\'opération. Veuillez réessayer.';
              break;
            case 'SERVER_ERROR':
              errorMessage = 'Erreur serveur. Veuillez contacter le support.';
              break;
            default:
              errorMessage = errorData.error.message;
          }
        }
      } catch {
        // Use default error message if JSON parsing fails
      }
      
      throw new Error(errorMessage);
    }
    
    const result: StandaloneUploadResponse = await response.json();
    return result;
    
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Erreur réseau lors du téléversement');
  }
}

/**
 * Upload multiple documents to an existing DAO with progress tracking
 * 
 * @param requests - Array of upload requests
 * @param onProgress - Optional progress callback
 * @returns Promise resolving to batch upload result
 */
export async function uploadMultipleDocumentsToDao(
  requests: StandaloneUploadRequest[],
  onProgress?: UploadProgressCallback
): Promise<BatchUploadResult> {
  const successful: StandaloneUploadResponse[] = [];
  const failed: { request: StandaloneUploadRequest; error: Error }[] = [];
  
  if (requests.length === 0) {
    return { successful, failed };
  }
  
  for (let i = 0; i < requests.length; i++) {
    const request = requests[i];
    
    try {
      // Update progress
      onProgress?.(i, requests.length, request.name);
      
      const response = await uploadDocumentToDao(request);
      successful.push(response);
      
    } catch (error) {
      failed.push({ 
        request, 
        error: error instanceof Error ? error : new Error('Erreur inconnue') 
      });
    }
  }
  
  // Final progress update
  onProgress?.(requests.length, requests.length, '');
  
  return { successful, failed };
}

/**
 * Determines if standalone upload should be used for a given daoId
 * 
 * @param daoId - DAO ID to check
 * @returns True if standalone upload should be used
 */
export function shouldUseStandaloneUpload(daoId?: string | null): boolean {
  return Boolean(daoId && daoId.trim() !== '');
}

/**
 * Validate a file for standalone upload
 * 
 * @param file - File to validate
 * @returns Array of validation error messages (empty if valid)
 */
export function validateFileForStandaloneUpload(file: File): string[] {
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

/**
 * Utility function to create a standalone upload request
 * 
 * @param file - File to upload
 * @param options - Upload options
 * @returns Standalone upload request
 */
export function createStandaloneUploadRequest(
  file: File,
  options: {
    name?: string;
    category?: DocumentCategory;
    daoId: string;
    description?: string;
  }
): StandaloneUploadRequest {
  return {
    file,
    name: options.name || file.name,
    category: options.category || 'Autre',
    daoId: options.daoId,
    description: options.description,
  };
}

/**
 * Error codes that can be returned by the C# API
 */
export const STANDALONE_UPLOAD_ERROR_CODES = {
  INVALID_USER_TOKEN: 'INVALID_USER_TOKEN',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  PROCESSING_ERROR: 'PROCESSING_ERROR',
  OPERATION_ERROR: 'OPERATION_ERROR',
  SERVER_ERROR: 'SERVER_ERROR',
} as const;

export type StandaloneUploadErrorCode = typeof STANDALONE_UPLOAD_ERROR_CODES[keyof typeof STANDALONE_UPLOAD_ERROR_CODES];