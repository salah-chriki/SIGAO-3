/**
 * Standalone document upload implementation for adding documents to existing DAOs
 * This module provides a comprehensive API client for uploading documents to your backend
 * that matches the C# backend API contract.
 */

import { getApiBaseUrl } from './api-config';
import { createAuthHeaders } from './auth-utils';
import type { Document, DocumentCategory } from './types';
import { mapCategoryToBackend } from './document-category-mapping'; // Import the mapping function

/**
 * Request interface matching the backend UploadDocumentRequest DTO
 */
export interface StandaloneUploadRequest {
  file: File;
  name: string;
  category: DocumentCategory;
  daoId: string;
  description?: string;
}

/**
 * Response interface matching the backend upload response
 */
export interface UploadDocumentResponse {
  success: boolean;
  document: Document; // Now includes uploadedBy and uploadedByUser fields
  message: string;
}

/**
 * Error response interface matching the backend error structure
 */
export interface UploadErrorResponse {
  error: {
    code: string;
    message: string;
    details?: any;
  };
}

/**
 * Progress callback type for upload tracking
 */
export type UploadProgressCallback = (completed: number, total: number, currentFile: string) => void;

/**
 * Result interface for batch upload operations
 */
export interface BatchUploadResult {
  successful: UploadDocumentResponse[];
  failed: Array<{
    request: StandaloneUploadRequest;
    error: Error;
  }>;
}

/**
 * Response interface for document list/search operations
 */
export interface DocumentListResponse {
  documents: Document[]; // Now includes uploadedBy and uploadedByUser fields
  totalCount: number;
  page?: number;
  pageSize?: number;
}

/**
 * Upload a single document to an existing DAO
 * @param request - The upload request containing file and metadata
 * @param onProgress - Optional progress callback
 * @returns Promise resolving to the upload response
 */
export async function uploadDocumentToDao(
  request: StandaloneUploadRequest,
  onProgress?: (loaded: number, total: number) => void
): Promise<UploadDocumentResponse> {
  const apiBaseUrl = getApiBaseUrl();
  const authHeaders = createAuthHeaders();

  // Create FormData matching the backend expectation (PascalCase field names)
  const formData = new FormData();
  formData.append('File', request.file);
  formData.append('Name', request.name);
  
  // Convert frontend category to backend enum value
  const backendCategory = mapCategoryToBackend(request.category);
  formData.append('Category', backendCategory);
  
  formData.append('DaoId', request.daoId);
  
  // Only append description if it exists
  if (request.description) {
    formData.append('Description', request.description);
  }

  // Log FormData contents for debugging
  console.log('FormData contents being sent to backend:', {
    File: request.file.name,
    Name: request.name,
    Category: backendCategory, // Log the backend category value
    DaoId: request.daoId,
    Description: request.description || 'Not provided'
  });

  // Create XMLHttpRequest for progress tracking
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    
    // Setup progress tracking
    if (onProgress) {
      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) {
          onProgress(event.loaded, event.total);
        }
      });
    }

    // Setup response handlers
    xhr.addEventListener('load', async () => {
      try {
        if (xhr.status >= 200 && xhr.status < 300) {
          const response: UploadDocumentResponse = JSON.parse(xhr.responseText);
          resolve(response);
        } else {
          // Try to parse error response for better error details
          let errorMessage = `Upload failed with status ${xhr.status}: ${xhr.statusText}`;
          try {
            const errorResponse: UploadErrorResponse = JSON.parse(xhr.responseText);
            errorMessage = errorResponse.error.message || errorMessage;
            console.error('Backend error response:', errorResponse);
          } catch (parseError) {
            // If we can't parse the error response, use the raw response text
            if (xhr.responseText) {
              errorMessage = xhr.responseText;
              console.error('Raw backend error response:', xhr.responseText);
            }
          }
          reject(new Error(errorMessage));
        }
      } catch (error) {
        console.error('Error parsing response:', error);
        reject(new Error(`Failed to parse response: ${xhr.responseText}`));
      }
    });

    xhr.addEventListener('error', () => {
      console.error('Network error occurred during upload');
      reject(new Error('Network error occurred during upload'));
    });

    xhr.addEventListener('timeout', () => {
      console.error('Upload timeout');
      reject(new Error('Upload timeout'));
    });

    // Configure and send request to Next.js API proxy
    xhr.open('POST', `${apiBaseUrl}/documents/upload`);
    
    // Add authentication headers (but not content-type for FormData)
    Object.entries(authHeaders).forEach(([key, value]) => {
      if (key.toLowerCase() !== 'content-type') {
        xhr.setRequestHeader(key, value);
      }
    });
    
    // Set timeout (30 seconds)
    xhr.timeout = 30000;
    
    // Log the request being sent
    console.log('Sending upload request to:', `${apiBaseUrl}/documents/upload`);
    
    xhr.send(formData);
  });
}

/**
 * Upload multiple documents to a DAO with progress tracking
 * @param requests - Array of upload requests
 * @param onProgress - Optional progress callback
 * @returns Promise resolving to batch upload results
 */
export async function uploadMultipleDocumentsToDao(
  requests: StandaloneUploadRequest[],
  onProgress?: UploadProgressCallback
): Promise<BatchUploadResult> {
  const successful: UploadDocumentResponse[] = [];
  const failed: Array<{ request: StandaloneUploadRequest; error: Error }> = [];

  for (let i = 0; i < requests.length; i++) {
    const request = requests[i];
    
    try {
      // Update progress
      onProgress?.(i, requests.length, request.name);
      
      const result = await uploadDocumentToDao(request);
      successful.push(result);
      
    } catch (error) {
      console.error('Failed to upload document:', request.name, error);
      failed.push({
        request,
        error: error instanceof Error ? error : new Error('Unknown error occurred')
      });
    }
  }

  // Final progress update
  onProgress?.(requests.length, requests.length, '');

  return { successful, failed };
}

/**
 * Validate upload request before sending
 * @param request - The upload request to validate
 * @returns Array of validation errors (empty if valid)
 */
export function validateUploadRequest(request: StandaloneUploadRequest): string[] {
  const errors: string[] = [];

  if (!request.file) {
    errors.push('File is required');
  } else {
    // File size validation (10MB limit)
    const maxSizeBytes = 10 * 1024 * 1024;
    if (request.file.size > maxSizeBytes) {
      errors.push('File size cannot exceed 10MB');
    }

    // File type validation
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ];
    
    if (!allowedTypes.includes(request.file.type)) {
      errors.push('File type not allowed. Only PDF, DOC, DOCX, XLS, and XLSX files are permitted.');
    }
  }

  if (!request.name || request.name.trim().length === 0) {
    errors.push('Document name is required');
  } else if (request.name.trim().length > 255) {
    errors.push('Document name cannot exceed 255 characters');
  }

  if (!request.category) {
    errors.push('Document category is required');
  }

  if (!request.daoId || request.daoId.trim().length === 0) {
    errors.push('DAO ID is required');
  }

  if (request.description && request.description.length > 500) {
    errors.push('Description cannot exceed 500 characters');
  }

  return errors;
}