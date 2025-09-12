/**
 * Document API wrapper with permission error handling
 * 
 * This module provides wrapper functions for document-related API calls
 * that automatically handle ownership permission errors.
 */

import { fetchFromApi } from '@/lib/api';
import { fetchWithPermissionHandling } from './permission-interceptor';
import type { Document } from '@/models/project';

/**
 * Context for document operations to provide better error messages
 */
interface DocumentOperationContext {
  documentId?: string;
  documentName?: string;
  operation?: 'edit' | 'delete' | 'upload' | 'replace' | 'view';
}

/**
 * Wrapper for document deletion with permission handling
 */
export async function deleteDocumentWithPermissionHandling(
  projectId: string,
  documentId: string,
  documentName?: string
): Promise<void> {
  return fetchWithPermissionHandling(
    () => fetchFromApi(`projects/${projectId}/documents/${documentId}`, {
      method: 'DELETE'
    }),
    {
      documentId,
      documentName,
      operation: 'delete'
    }
  );
}

/**
 * Wrapper for document update with permission handling
 */
export async function updateDocumentWithPermissionHandling(
  projectId: string,
  documentId: string,
  updateData: Partial<Document>,
  documentName?: string
): Promise<Document> {
  return fetchWithPermissionHandling(
    () => fetchFromApi(`projects/${projectId}/documents/${documentId}`, {
      method: 'PUT',
      body: JSON.stringify(updateData)
    }),
    {
      documentId,
      documentName,
      operation: 'edit'
    }
  );
}

/**
 * Wrapper for document replacement with permission handling
 */
export async function replaceDocumentWithPermissionHandling(
  projectId: string,
  documentId: string,
  file: File,
  documentName?: string
): Promise<Document> {
  return fetchWithPermissionHandling(
    async () => {
      const formData = new FormData();
      formData.append('file', file);
      
      const response = await fetch(`/api/projects/${projectId}/documents/${documentId}/replace`, {
        method: 'POST',
        body: formData
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Unknown error' }));
        const error = new Error(`Document replacement failed: ${response.status}`);
        (error as any).response = { status: response.status, data: errorData };
        throw error;
      }
      
      return response.json();
    },
    {
      documentId,
      documentName: documentName || file.name,
      operation: 'replace'
    }
  );
}

/**
 * Wrapper for bulk document operations with permission handling
 */
export async function bulkDeleteDocumentsWithPermissionHandling(
  projectId: string,
  documents: { id: string; name?: string }[]
): Promise<{
  successful: string[];
  failed: Array<{
    documentId: string;
    documentName?: string;
    error: any;
  }>;
}> {
  const results = {
    successful: [] as string[],
    failed: [] as Array<{
      documentId: string;
      documentName?: string;
      error: any;
    }>
  };

  // Process documents sequentially to provide better error handling
  for (const doc of documents) {
    try {
      await deleteDocumentWithPermissionHandling(projectId, doc.id, doc.name);
      results.successful.push(doc.id);
    } catch (error) {
      results.failed.push({
        documentId: doc.id,
        documentName: doc.name,
        error
      });
    }
  }

  return results;
}

/**
 * Wrapper for document upload with permission handling
 */
export async function uploadDocumentWithPermissionHandling(
  projectId: string,
  file: File,
  category?: string,
  description?: string
): Promise<Document> {
  return fetchWithPermissionHandling(
    async () => {
      const formData = new FormData();
      formData.append('file', file);
      if (category) formData.append('category', category);
      if (description) formData.append('description', description);
      
      const response = await fetch(`/api/projects/${projectId}/documents`, {
        method: 'POST',
        body: formData
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Unknown error' }));
        const error = new Error(`Document upload failed: ${response.status}`);
        (error as any).response = { status: response.status, data: errorData };
        throw error;
      }
      
      return response.json();
    },
    {
      documentName: file.name,
      operation: 'upload'
    }
  );
}

/**
 * Generic wrapper for any document-related API call with permission handling
 */
export async function callDocumentApiWithPermissionHandling<T>(
  apiCall: () => Promise<T>,
  context: DocumentOperationContext
): Promise<T> {
  return fetchWithPermissionHandling(apiCall, context);
}

/**
 * Utility to extract document context from various sources
 */
export function createDocumentContext(
  document?: Document | { id?: string; name?: string },
  operation?: DocumentOperationContext['operation']
): DocumentOperationContext {
  return {
    documentId: document?.id,
    documentName: document?.name,
    operation
  };
}