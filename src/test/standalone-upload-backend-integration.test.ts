/**
 * Tests for the standalone document upload backend integration
 * Testing the integration with the C# backend API endpoint
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Document, DocumentCategory } from '@/lib/types';
import {
  uploadDocumentToDao,
  uploadMultipleDocumentsToDao,
  validateUploadRequest,
  validateMultipleUploadRequests,
  fetchDocumentsForDao,
  type StandaloneUploadRequest,
  type UploadDocumentResponse,
  type BatchUploadResult
} from '@/lib/standalone-document-upload-api';

// Mock dependencies
vi.mock('@/lib/api-config', () => ({
  getApiBaseUrl: () => 'http://localhost:5010/api'
}));

vi.mock('@/lib/auth-utils', () => ({
  createAuthHeaders: () => ({ 'Authorization': 'Bearer test-token' })
}));

// Mock global fetch
const mockFetch = vi.fn();
global.fetch = mockFetch;

// Mock File object for testing
class MockFile implements Partial<File> {
  public readonly lastModified: number = Date.now();
  public readonly webkitRelativePath: string = '';
  
  constructor(
    private bits: BlobPart[],
    public name: string,
    private options: FilePropertyBag & { type?: string } = {}
  ) {}
  
  get size() { return this.options.type === 'large' ? 15 * 1024 * 1024 : 1024; }
  get type() { return this.options.type || 'application/pdf'; }
  
  arrayBuffer(): Promise<ArrayBuffer> { throw new Error('Not implemented'); }
  slice(): Blob { throw new Error('Not implemented'); }
  stream(): ReadableStream<Uint8Array> { throw new Error('Not implemented'); }
  text(): Promise<string> { throw new Error('Not implemented'); }
}

describe('Standalone Document Upload Backend Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('uploadDocumentToDao', () => {
    it('should successfully upload a document', async () => {
      const mockResponse: UploadDocumentResponse = {
        success: true,
        document: {
          id: 'doc-123',
          name: 'test-document.pdf',
          url: 'http://localhost:5010/api/documents/doc-123/download',
          size: 1024,
          category: 'Contrat' as DocumentCategory,
          description: 'Test document'
        },
        message: 'Document uploaded successfully'
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      const request: StandaloneUploadRequest = {
        file: new MockFile(['test content'], 'test-document.pdf') as unknown as File,
        name: 'test-document.pdf',
        category: 'Contrat',
        daoId: 'dao-123',
        description: 'Test document'
      };

      const result = await uploadDocumentToDao(request);

      expect(result).toEqual(mockResponse);
      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:5010/api/documents/upload',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Authorization': 'Bearer test-token' }
        })
      );
    });

    it('should handle server error responses', async () => {
      const errorResponse = {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'File is required and cannot be empty'
        }
      };

      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: () => Promise.resolve(errorResponse)
      });

      const request: StandaloneUploadRequest = {
        file: new MockFile([], 'empty-file.pdf') as unknown as File,
        name: 'empty-file.pdf',
        category: 'Contrat',
        daoId: 'dao-123'
      };

      await expect(uploadDocumentToDao(request)).rejects.toThrow(
        'File is required and cannot be empty'
      );
    });

    it('should handle network errors', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      const request: StandaloneUploadRequest = {
        file: new MockFile(['test'], 'test.pdf') as unknown as File,
        name: 'test.pdf',
        category: 'Contrat',
        daoId: 'dao-123'
      };

      await expect(uploadDocumentToDao(request)).rejects.toThrow('Network error');
    });

    it('should construct FormData correctly', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ success: true, document: {}, message: 'Success' })
      });

      const file = new MockFile(['test content'], 'test.pdf') as unknown as File;
      const request: StandaloneUploadRequest = {
        file,
        name: 'Custom Name',
        category: 'Plans Techniques',
        daoId: 'dao-123',
        description: 'Custom description'
      };

      await uploadDocumentToDao(request);

      const callArgs = mockFetch.mock.calls[0];
      const formData = callArgs[1].body as FormData;

      // Note: In real environment, we would need to check FormData contents
      // This is a basic test to ensure the function doesn't throw
      expect(mockFetch).toHaveBeenCalled();
    });
  });

  describe('uploadMultipleDocumentsToDao', () => {
    it('should upload multiple documents successfully', async () => {
      const mockResponse1: UploadDocumentResponse = {
        success: true,
        document: { id: 'doc-1', name: 'file1.pdf', url: 'url1', category: 'Contrat' },
        message: 'Success'
      };

      const mockResponse2: UploadDocumentResponse = {
        success: true,
        document: { id: 'doc-2', name: 'file2.pdf', url: 'url2', category: 'Cahier des Clauses Techniques Particulières (CCTP)' as DocumentCategory },
        message: 'Success'
      };

      mockFetch
        .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(mockResponse1) })
        .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(mockResponse2) });

      const requests: StandaloneUploadRequest[] = [
        {
          file: new MockFile(['content1'], 'file1.pdf') as unknown as File,
          name: 'file1.pdf',
          category: 'Contrat',
          daoId: 'dao-123'
        },
        {
          file: new MockFile(['content2'], 'file2.pdf') as unknown as File,
          name: 'file2.pdf',
          category: 'Cahier des Clauses Techniques Particulières (CCTP)',
          daoId: 'dao-123'
        }
      ];

      const progressCallback = vi.fn();
      const result = await uploadMultipleDocumentsToDao(requests, progressCallback);

      expect(result.successful).toHaveLength(2);
      expect(result.failed).toHaveLength(0);
      expect(progressCallback).toHaveBeenCalledTimes(3); // Called for each file + final call
    });

    it('should handle mixed success and failure', async () => {
      const mockSuccess: UploadDocumentResponse = {
        success: true,
        document: { id: 'doc-1', name: 'file1.pdf', url: 'url1', category: 'Contrat' },
        message: 'Success'
      };

      mockFetch
        .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(mockSuccess) })
        .mockResolvedValueOnce({ 
          ok: false, 
          status: 400,
          json: () => Promise.resolve({ error: { code: 'ERROR', message: 'Upload failed' } })
        });

      const requests: StandaloneUploadRequest[] = [
        {
          file: new MockFile(['content1'], 'file1.pdf') as unknown as File,
          name: 'file1.pdf',
          category: 'Contrat',
          daoId: 'dao-123'
        },
        {
          file: new MockFile(['content2'], 'file2.pdf') as unknown as File,
          name: 'file2.pdf',
          category: 'Contrat',
          daoId: 'dao-123'
        }
      ];

      const result = await uploadMultipleDocumentsToDao(requests);

      expect(result.successful).toHaveLength(1);
      expect(result.failed).toHaveLength(1);
      expect(result.failed[0].error.message).toBe('Upload failed');
    });
  });

  describe('validateUploadRequest', () => {
    it('should validate required fields', () => {
      const validRequest: StandaloneUploadRequest = {
        file: new MockFile(['content'], 'test.pdf') as unknown as File,
        name: 'Test Document',
        category: 'Contrat',
        daoId: 'dao-123'
      };

      const errors = validateUploadRequest(validRequest);
      expect(errors).toHaveLength(0);
    });

    it('should catch missing file', () => {
      const invalidRequest = {
        file: null as any,
        name: 'Test Document',
        category: 'Contrat' as DocumentCategory,
        daoId: 'dao-123'
      };

      const errors = validateUploadRequest(invalidRequest);
      expect(errors).toContain('File is required');
    });

    it('should catch file size violations', () => {
      const largeFileRequest: StandaloneUploadRequest = {
        file: new MockFile(['content'], 'large.pdf', { type: 'large' }) as unknown as File,
        name: 'Large File',
        category: 'Contrat',
        daoId: 'dao-123'
      };

      const errors = validateUploadRequest(largeFileRequest);
      expect(errors).toContain('File size cannot exceed 10MB');
    });

    it('should catch invalid file types', () => {
      const invalidFileRequest: StandaloneUploadRequest = {
        file: new MockFile(['content'], 'image.jpg', { type: 'image/jpeg' }) as unknown as File,
        name: 'Image File',
        category: 'Contrat',
        daoId: 'dao-123'
      };

      const errors = validateUploadRequest(invalidFileRequest);
      expect(errors).toContain('File type not allowed. Only PDF, DOC, DOCX, XLS, and XLSX files are permitted.');
    });

    it('should validate name length', () => {
      const longNameRequest: StandaloneUploadRequest = {
        file: new MockFile(['content'], 'test.pdf') as unknown as File,
        name: 'A'.repeat(256), // Exceeds 255 character limit
        category: 'Contrat',
        daoId: 'dao-123'
      };

      const errors = validateUploadRequest(longNameRequest);
      expect(errors).toContain('Document name cannot exceed 255 characters');
    });

    it('should validate description length', () => {
      const longDescriptionRequest: StandaloneUploadRequest = {
        file: new MockFile(['content'], 'test.pdf') as unknown as File,
        name: 'Test Document',
        category: 'Contrat',
        daoId: 'dao-123',
        description: 'A'.repeat(501) // Exceeds 500 character limit
      };

      const errors = validateUploadRequest(longDescriptionRequest);
      expect(errors).toContain('Description cannot exceed 500 characters');
    });
  });

  describe('validateMultipleUploadRequests', () => {
    it('should validate multiple requests', () => {
      const requests: StandaloneUploadRequest[] = [
        {
          file: new MockFile(['content'], 'valid.pdf') as unknown as File,
          name: 'Valid Document',
          category: 'Contrat',
          daoId: 'dao-123'
        },
        {
          file: null as any,
          name: 'Invalid Document',
          category: 'Contrat',
          daoId: 'dao-123'
        }
      ];

      const results = validateMultipleUploadRequests(requests);
      
      expect(Object.keys(results)).toHaveLength(1);
      expect(results[1]).toContain('File is required');
    });
  });

  describe('fetchDocumentsForDao', () => {
    it('should fetch documents successfully', async () => {
      const mockDocuments: Document[] = [
        {
          id: 'doc-1',
          name: 'document1.pdf',
          url: 'url1',
          category: 'Contrat',
          size: 1024
        },
        {
          id: 'doc-2',
          name: 'document2.pdf',
          url: 'url2',
          category: 'Cahier des Clauses Techniques Particulières (CCTP)',
          size: 2048
        }
      ];

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockDocuments)
      });

      const result = await fetchDocumentsForDao('dao-123');

      expect(result).toEqual(mockDocuments);
      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:5010/api/documents/dao/dao-123',
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'Authorization': 'Bearer test-token'
          })
        })
      );
    });

    it('should handle fetch errors', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: 'Not Found'
      });

      await expect(fetchDocumentsForDao('dao-123')).rejects.toThrow(
        'Failed to fetch documents: 404 Not Found'
      );
    });
  });
});